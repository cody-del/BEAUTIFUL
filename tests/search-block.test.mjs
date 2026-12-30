import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import searchBlock, {BLOCKED_ROBOTS, PRODUCTION_HOST, config} from '../netlify/edge-functions/search-block.js';

const page = () => new Response('<html></html>', {status: 200, headers: {'Content-Type': 'text/html'}});
const context = (make = page) => ({next: async () => make()});
const dist = new URL('../homepage/dist/', import.meta.url);

test('the real domain is served untouched', async () => {
  const response = await searchBlock(new Request(`https://${PRODUCTION_HOST}/products/blinds`), context());
  assert.equal(response.headers.get('x-robots-tag'), null);
  assert.equal(await response.text(), '<html></html>');
  const robots = await searchBlock(new Request(`https://${PRODUCTION_HOST}/robots.txt`), context(() => new Response(readFileSync(new URL('robots.txt', dist)))));
  assert.match(await robots.text(), /Sitemap: https:\/\/www\.beautifulblindsandshades\.com\/sitemap\.xml/);
});

test('every other host is noindexed and disallowed', async () => {
  for (const host of ['beautifulblindshadescom.netlify.app', 'deploy-preview-4--beautifulblindshadescom.netlify.app', 'beautifulblindsandshades.com']) {
    const response = await searchBlock(new Request(`https://${host}/contact`), context(() => new Response('x', {status: 404})));
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow', host);
    assert.equal(response.status, 404, 'status is kept');
    const robots = await searchBlock(new Request(`https://${host}/robots.txt`), context(() => {throw Error('static robots.txt must not be served');}));
    assert.equal(await robots.text(), BLOCKED_ROBOTS);
  }
  assert.equal(config.path, '/*');
});

test('the committed site itself is indexable, apart from the 404 page', () => {
  const robots = readFileSync(new URL('robots.txt', dist), 'utf8');
  assert.doesNotMatch(robots, /Disallow: \/\s*$/m);
  assert.throws(() => readFileSync(new URL('_headers', dist)), /ENOENT/);
  for (const file of ['index.html', 'contact.html', 'products/blinds.html', 'privacy-policy.html']) {
    assert.doesNotMatch(readFileSync(new URL(file, dist), 'utf8'), /<meta name="robots"/, file);
  }
  assert.match(readFileSync(new URL('404.html', dist), 'utf8'), /<meta name="robots" content="noindex">/);
});

// Semrush flags a <title> that duplicates the H1. build_pages.py keeps the H1
// and makes the title distinct (routes.distinct_title), even when a carried-over
// live title equals the H1.
test('no generated page has a title that duplicates its H1', () => {
  const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();
  const files = readdirSync(dist, {recursive: true}).filter((file) => file.endsWith('.html'));
  assert.ok(files.length > 50, `found ${files.length} pages`);
  for (const file of files) {
    const html = readFileSync(new URL(file, dist), 'utf8');
    const title = html.match(/<title>([\s\S]*?)<\/title>/);
    const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/);
    if (!title || !h1) continue;
    assert.notEqual(plain(title[1]), plain(h1[1]), `${file}: <title> duplicates the H1`);
  }
});

// build_pages.add_faq_schema reads the questions from the page's own FAQ section, so the
// markup has to repeat the visible questions and answers word for word, on every page that
// shows that section and on no other page.
test('FAQ markup repeats the questions and answers the page shows', () => {
  const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
  const files = readdirSync(dist, { recursive: true }).filter((file) => file.endsWith('.html'));
  let marked = 0;
  for (const file of files) {
    const html = readFileSync(new URL(file, dist), 'utf8');
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => JSON.parse(match[1]));
    const faq = blocks.filter((block) => block['@type'] === 'FAQPage');
    const section = html.match(/<section class="section faq\b[\s\S]*?<\/section>/);
    if (!section) {
      assert.equal(faq.length, 0, `${file}: no FAQ section, so no FAQPage block`);
      continue;
    }
    assert.equal(faq.length, 1, `${file}: one FAQPage block`);
    const shown = [...section[0].matchAll(/<details(?: open)?><summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)];
    assert.ok(shown.length > 0, `${file}: has visible questions`);
    assert.equal(shown.length, section[0].split('<details').length - 1, `${file}: every visible question is read`);
    assert.deepEqual(faq[0].mainEntity.map((item) => [item.name, item.acceptedAnswer.text]), shown.map((match) => [plain(match[1]), plain(match[2])]), file);
    marked += 1;
  }
  assert.ok(marked >= 39, `pages with FAQ markup: ${marked}`);
  for (const file of ['index.html', 'services/blind-shade-repair.html', 'products/blinds.html', 'location/beautiful-blinds-and-shades-service-area.html']) {
    assert.match(readFileSync(new URL(file, dist), 'utf8'), /"@type": "FAQPage"/, file);
  }
});
