import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {AD_CLICK_KEYS} from '../netlify/lib/consultation.mjs';

const dist = new URL('../homepage/dist/', import.meta.url);
const read = path => readFileSync(new URL(path, dist), 'utf8');
const forms = {'index.html': read('index.html'), 'contact.html': read('contact.html')};

test('both consultation forms carry the spam trap, optional SMS consent, policy links and thank-you card', () => {
  for (const [page, html] of Object.entries(forms)) {
    const form = html.slice(html.indexOf('<form class="consultation-form"'), html.indexOf('</form>'));
    assert.match(form, /<input id="website" name="website" type="text" tabindex="-1" autocomplete="off">/, page);
    const box = form.match(/<input id="sms-opt-in"[^>]*>/)?.[0];
    assert.ok(box, `${page}: SMS checkbox`);
    // Carriers reject consent that is pre-ticked or required.
    assert.doesNotMatch(box, /checked|required/, page);
    assert.match(form, /<legend>Text messages \(optional\)<\/legend>/, page);
    for (const phrase of ['Beautiful Blinds &amp; Shades', 'Message frequency varies', 'Message &amp; data rates may apply', '<strong>STOP</strong>', '<strong>HELP</strong>', 'Consent is not a condition of purchase']) {
      assert.ok(form.includes(phrase), `${page}: ${phrase}`);
    }
    assert.match(form, /href="\/privacy-policy"/, page);
    assert.match(form, /href="\/terms-of-service"/, page);
    assert.match(html, /<div class="consultation-success" id="consultation-success" role="status" tabindex="-1" hidden>/, page);
    assert.match(html, /<p class="form-status" id="form-status" role="status" tabindex="-1" hidden>/, page);
  }
  // The Contact page's optional fields sit above the consent box.
  const contact = forms['contact.html'];
  assert.ok(contact.indexOf('id="project"') < contact.indexOf('class="sms-consent"'));
});

test('the policies the form links to are served, with the A2P no-sharing clause', () => {
  for (const page of ['privacy-policy.html', 'terms-of-service.html']) assert.ok(existsSync(new URL(page, dist)), page);
  assert.match(read('privacy-policy.html'), /Mobile information will not be shared with third parties or affiliates for marketing or promotional purposes/);
  assert.match(read('terms-of-service.html'), /<h2>SMS Terms<\/h2>/);
  assert.match(read('privacy-policy.html'), /<link rel="canonical" href="https:\/\/www\.beautifulblindsandshades\.com\/privacy-policy">/);
});

test('script.js posts to the function and reports one generate_lead, only after a confirmed lead', () => {
  const script = read('script.js');
  assert.ok(script.includes("fetch('/api/consultation'"));
  assert.equal(script.match(/'generate_lead'/g).length, 1);
  const handler = script.slice(script.indexOf("consultationForm?.addEventListener('submit'"));
  assert.ok(handler.indexOf("result.success !== true") < handler.indexOf('reportLead(result.contactId, payload.email)'));
  assert.doesNotMatch(script, /This preview does not send requests/);
});

// Runs the real readAdClick() from script.js for one page view.
function runReadAdClick(search, sessionStorage) {
  const script = read('script.js');
  const start = script.indexOf('const AD_CLICK_KEYS = ');
  return new Function('location', 'sessionStorage', `${script.slice(start, script.indexOf('\n}\n', start) + 3)}; return adClick;`)({search}, sessionStorage);
}

test('the ad values are kept for the visit, replaced by a newer ad link, and sent with the form', () => {
  const items = new Map();
  const session = {getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value)};
  const known = Object.fromEntries(AD_CLICK_KEYS.map(key => [key, `${key}-1`]));
  assert.deepEqual(runReadAdClick(`?${new URLSearchParams({...known, email: 'jane@example.com'})}`, session), known);
  assert.deepEqual(runReadAdClick('', session), known);
  assert.deepEqual(runReadAdClick('?wbraid=second', session), {wbraid: 'second'});
  assert.deepEqual(runReadAdClick('?page=2', session), {wbraid: 'second'});
  const blocked = {getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }};
  assert.deepEqual(runReadAdClick('?gclid=1', blocked), {gclid: '1'});
  assert.deepEqual(runReadAdClick('', blocked), {});
  assert.deepEqual(runReadAdClick('', {getItem: () => 'broken JSON'}), {});
  assert.ok(read('script.js').includes('payload.adClick = adClick;'));
});

// Runs the real reportLead() from script.js against a recording gtag.
function runReportLead(gtag, ...args) {
  const script = read('script.js');
  const start = script.indexOf("const ADS_ID = ");
  const source = script.slice(start, script.indexOf('\n}\n', start) + 3);
  new Function('window', 'location', 'args', `${source}; reportLead(...args);`)({gtag}, {pathname: '/contact'}, args);
}

test('a confirmed lead is one Google Ads conversion, matching the landing page, with the email alone', () => {
  const calls = [];
  runReportLead((...args) => calls.push(args), 'abc123', ' Jane@Example.com ');
  assert.deepEqual(calls, [
    ['event', 'generate_lead', {send_to: 'G-TBE6JC5ZYG', form_name: 'website_consultation_form', page_path: '/contact'}],
    ['config', 'AW-18483436683', {send_page_view: false}],
    ['event', 'conversion', {send_to: 'AW-18483436683/KcYjCIqetaIdEIu5y-1E', transaction_id: 'lead_abc123', user_data: {email: 'jane@example.com'}}],
  ]);
});

test('without a contact id there is no Ads conversion, and a missing or broken tag never throws', () => {
  const calls = [];
  runReportLead((...args) => calls.push(args), undefined, 'jane@example.com');
  assert.deepEqual(calls.map(call => call[1]), ['generate_lead']);
  assert.doesNotThrow(() => runReportLead(undefined, 'abc123', 'jane@example.com'));
  assert.doesNotThrow(() => runReportLead(() => { throw new Error('blocked'); }, 'abc123', 'jane@example.com'));
});

test('only this client\'s Google Ads account appears, and no page loads it up front', () => {
  assert.deepEqual([...new Set(read('script.js').match(/AW-\d+/g))], ['AW-18483436683']);
  for (const [page, html] of Object.entries(forms)) assert.doesNotMatch(html, /AW-\d+/, page);
});

test('GA4 loads on the production host only', () => {
  const head = forms['index.html'].slice(0, forms['index.html'].indexOf('</head>'));
  assert.match(head, /if \(location\.hostname === 'www\.beautifulblindsandshades\.com'\) \{[^<]*gtag\('config', 'G-TBE6JC5ZYG'\)/);
  assert.doesNotMatch(head, /<script async src="https:\/\/www\.googletagmanager\.com/);
});

test('GTM loads the live container on the production host only', () => {
  const head = read('index.html').slice(0, read('index.html').indexOf('</head>'));
  assert.match(head, /if \(location\.hostname === 'www\.beautifulblindsandshades\.com'\) \{\(function\(w,d,s,l,i\)[^<]*'GTM-KHJ3F2F5'\);\}<\/script>/);
  for (const page of ['contact.html', 'products/blinds.html', 'blog-post/motorized-blinds-and-shades-in-fort-wayne.html']) assert.ok(read(page).includes("'GTM-KHJ3F2F5'"), page);
});

test('ClickCease loads on the production host only, with its no-JavaScript pixel on every page', () => {
  const home = read('index.html');
  const head = home.slice(0, home.indexOf('</head>'));
  assert.match(head, /if \(location\.hostname === 'www\.beautifulblindsandshades\.com'\) \{var cc = document\.createElement\('script'\);[^<]*cc\.className = 'ct_clicktrue';[^<]*'https:\/\/ob\.belvionetta\.com\/i\/0e13a86f5e1ddc25e31480c0ba4dc8d3\.js'/);
  assert.doesNotMatch(head, /<script[^>]+src="https:\/\/ob\.belvionetta\.com/);
  for (const page of ['index.html', 'contact.html', 'products/blinds.html', 'services/blind-shade-repair.html', 'blog-post/motorized-blinds-and-shades-in-fort-wayne.html', 'privacy-policy.html']) {
    const html = read(page);
    assert.ok(html.includes("cc.className = 'ct_clicktrue'"), `${page}: script`);
    assert.ok(html.includes('<noscript><iframe src="https://ob.belvionetta.com/ns/0e13a86f5e1ddc25e31480c0ba4dc8d3.html?ch="'), `${page}: noscript`);
  }
});
