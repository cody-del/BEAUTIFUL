"""Build static interior pages with the approved homepage's shared components.

Run: python3 homepage/build_pages.py
Check committed output: python3 homepage/build_pages.py --check
No client-side rendering or third-party Python packages are required.
"""
from pathlib import Path
import argparse
from html import escape, unescape
import json
import re
from routes import DIST as _DIST, distinct_title, page_file, pages, route_of

ROOT = Path(__file__).resolve().parent
DIST = ROOT / 'dist'
HOME = (DIST / 'index.html').read_text()
LIVE = 'https://www.beautifulblindsandshades.com'


def between(start, end):
    first = HOME.index(start)
    return HOME[first:HOME.index(end, first)]


def shared_paths(html):
    html = html.replace('src="assets/', 'src="/assets/')
    html = html.replace('href="./"', 'href="/"')
    html = html.replace('href="#consultation"', 'href="/contact"')
    return re.sub(r'href="#(products|meet-david|service-area|reviews)"', r'href="/#\1"', html)


def localize_service_links(html):
    # Only anchors change; production canonicals and schema keep their host.
    return re.sub(r'(<a\b[^>]*?\s)href="https://www\.beautifulblindsandshades\.com(/(?:services/window-treatments|about-beautiful-blinds-and-shades)/?(?:[?#][^"]*)?)"', r'\1href="\2"', html)


CATEGORIES = {
    'blinds': {
        'title': 'Custom Blinds Fort Wayne | Window Blinds | Beautiful Blinds & Shades',
        'description': 'Fort Wayne custom blind experts. Wood, faux wood, aluminum & vertical blinds. Precise measurement & pro installation. Free consultation. Call Beautiful Blinds!',
        'name': 'Custom Blinds', 'topic': 'Custom window blinds', 'image': 'blinds-natural-v2.jpg'},
    'shades': {
        'title': 'Custom Shades Fort Wayne | Window Shades | Beautiful Blinds & Shades',
        'description': 'Custom window shades for Fort Wayne homes. Roller shades, cellular shades, Roman shades & more. Free consultation. Professional installation. Call today!',
        'name': 'Custom Shades', 'topic': 'Custom window shades', 'image': 'roller-shades-fort-wayne-indiana.jpg'},
    'plantation-shutters': {
        'title': 'Plantation Shutters Fort Wayne | Custom Shutters | Beautiful Blinds',
        'description': 'Quality plantation shutters in Fort Wayne & Allen County. Custom wood, poly & composite options. Timeless style, lasting value. Free in-home consultation today!',
        'name': 'Custom Plantation Shutters', 'topic': 'Interior plantation shutters', 'image': 'wood-plantation-shutters-fort-wayne-indiana.jpg'},
}


SERVICES = {
    'window-treatments': {
        'title': 'Window Treatments Fort Wayne | Custom Blinds & Shades | Beautiful Blinds',
        'description': 'Custom blinds, shades & shutters for Fort Wayne homes. Roller shades, plantation shutters, cellular shades & more. Free consultation. Professional installation.',
        'name': 'Window Treatment Service', 'topic': 'Window treatment consultation, measuring and installation', 'image': 'roller-shades-fort-wayne-indiana.jpg'},
    'outdoor-shades': {
        'title': 'Outdoor Shades Fort Wayne | Patio & Deck Shades | Beautiful Blinds',
        'description': 'Custom outdoor shades for Fort Wayne patios, porches, and decks. Compare solar fabrics, manual and motorized options. Free in-home consultation.',
        'name': 'Outdoor Shades', 'topic': 'Outdoor shade installation', 'image': 'outdoor-natural-v2.jpg'},
    'blind-shade-repair': {
        'title': 'Blind & Shade Repair Fort Wayne | Beautiful Blinds',
        'description': 'Blind and shade repair in Fort Wayne. Ask about broken cords, stuck shades, tilt controls, and motorized treatments. Call to discuss your repair.',
        'name': 'Blind & Shade Repair', 'topic': 'Blind and shade repair', 'image': 'blinds-venetian-original.jpg'},
    'blind-and-shade-cleaning': {
        'title': 'Professional Blind Cleaning Fort Wayne | Beautiful Blinds & Shades',
        'description': 'Professional blind and shade cleaning in Fort Wayne. Discuss dust, grease, fabric care, and the right cleaning method for your window treatments.',
        'name': 'Blind & Shade Cleaning', 'topic': 'Blind and shade cleaning', 'image': 'cellular-shades-fort-wayne-indiana.jpg'},
}


def render_category(slug, service=False):
    page = (SERVICES if service else CATEGORIES)[slug]
    url = LIVE + ('/services/' if service else '/products/') + slug
    head = between('<head>', '</head>') + '</head>'
    head = re.sub(r'<title>.*?</title>', '<title>' + escape(page['title']) + '</title>', head)
    head = re.sub(r'<meta name="description"[^>]+>', '<meta name="description" content="' + escape(page['description'], quote=True) + '">', head)
    head = head.replace('rel="canonical" href="' + LIVE + '/"', 'rel="canonical" href="' + url + '"')
    head = head.replace('href="assets/', 'href="/assets/').replace('/assets/shades-natural-v2.jpg', '/assets/' + page['image'])
    head = re.sub(r'href="styles.css[^\"]*"', 'href="/styles.css?v=20261106-leads"', head)
    head = re.sub(r'src="script.js[^\"]*"', 'src="/script.js?v=20261106-leads"', head)
    schema = {
        '@context': 'https://schema.org', '@graph': [
            {'@type': 'WebPage' if service else 'CollectionPage', '@id': url + '#page',
             'url': url, 'name': page['name'] + ' in Fort Wayne, Indiana',
             'about': ({'@type': 'Service', 'name': page['topic'], 'provider': {'@id': LIVE + '/#business'}, 'areaServed': {'@type': 'Place', 'name': 'Fort Wayne, Indiana'}} if service else {'@type': 'Thing', 'name': page['topic']}),
             'publisher': {'@id': LIVE + '/#business'},
             'breadcrumb': {'@id': url + '#breadcrumb'}},
            {'@type': 'BreadcrumbList', '@id': url + '#breadcrumb',
             'itemListElement': [
                 {'@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': LIVE + '/'},
                 {'@type': 'ListItem', 'position': 2, 'name': page['name'], 'item': url}]}
        ]}
    head = head.replace('</head>', '<link rel="stylesheet" href="/category.css?v=20260928-cleanup">\n<script type="application/ld+json">' + json.dumps(schema) + '</script>\n</head>')
    if not service or slug in ('outdoor-shades', 'window-treatments'):
        head = head.replace('</head>', '<link rel="stylesheet" href="/product.css?v=20260928-products">\n</head>')
    if service:
        head = head.replace('</head>', '<link rel="stylesheet" href="/service.css?v=20260929-treatment-service">\n</head>')
    header = shared_paths(between('  <header class="header">', '  <main'))
    reviews = between('    <section class="testimonials"', '    <section class="section intro"')
    footer = shared_paths(HOME[HOME.index('  <footer class="footer">'):])
    if service and slug in ('blind-shade-repair', 'blind-and-shade-cleaning'):
        # Service enquiries should not imply that repair or cleaning work is free.
        header = header.replace('Get a Free Consultation', 'Contact David').replace('Free Consultation', 'Contact David')
        footer = footer.replace('Free Consultation', 'Contact David')
    product_class = 'product-page ' if not service or slug in ('outdoor-shades', 'window-treatments') else ''
    content = (ROOT / 'pages' / (slug + '.html')).read_text()
    # Google/Facebook hero badges belong on the homepage only.
    content = content.replace('{{reviews}}', reviews)
    return '<!doctype html>\n<html lang="en">\n' + head + '\n<body class="category-page ' + product_class + slug + '-page">\n  <a class="skip" href="#main">Skip to content</a>\n' + header + '<main id="main">\n' + content + '\n</main>\n' + footer


def render_contact():
    head = between('<head>', '</head>') + '</head>'
    head = re.sub(r'<title>.*?</title>', '<title>Contact Us | Beautiful Blinds &amp; Shades | Fort Wayne IN</title>', head)
    head = re.sub(r'<meta name="description"[^>]+>', '<meta name="description" content="Get your free consultation! Call Beautiful Blinds &amp; Shades in Fort Wayne at (260) 222-6467. Serving Allen County with custom blinds, shades &amp; shutters">', head)
    head = head.replace('rel="canonical" href="' + LIVE + '/"', 'rel="canonical" href="' + LIVE + '/contact"')
    head = re.sub(r'  <link rel="preload"[^>]+>\n', '', head)
    head = head.replace('href="assets/', 'href="/assets/').replace('href="styles.css', 'href="/styles.css').replace('src="script.js', 'src="/script.js')
    schema = {'@context': 'https://schema.org', '@type': 'ContactPage', '@id': LIVE + '/contact#page',
              'url': LIVE + '/contact', 'name': 'Contact Beautiful Blinds & Shades',
              'about': {'@id': LIVE + '/#business'}}
    head = head.replace('</head>', '<link rel="stylesheet" href="/contact.css?v=20260926-contact">\n<script type="application/ld+json">' + json.dumps(schema) + '</script>\n</head>')
    header = shared_paths(between('  <header class="header">', '  <main'))
    footer = shared_paths(HOME[HOME.index('  <footer class="footer">'):])
    form = between('<form class="consultation-form"', '</form>') + '</form>'
    form = form.replace('<h3 id="form-title">Request your free consultation</h3>', '<h2 id="form-title">Tell us about your windows</h2>')
    form = form.replace('Leave your details and we\'ll be in touch to find a time that works for you.', 'Choose a treatment or tell us what you need help with.')
    extra = '''<div class="form-field contact-full-field"><label for="treatment">I’m interested in <span>(optional)</span></label><select id="treatment" name="treatment"><option value="">Choose an option</option><option>Blinds</option><option>Shades</option><option>Plantation shutters</option><option>Outdoor shades</option><option>Cleaning or repair</option><option>Help choosing</option></select></div>
            <div class="form-field contact-full-field"><label for="project">About your project <span>(optional)</span></label><textarea id="project" name="project" rows="3" maxlength="2000" placeholder="Your city, the rooms you have in mind, or a question for David"></textarea></div>'''
    # The optional fields go above the text-message consent and the button.
    form = form.replace('            <fieldset class="sms-consent"', extra + '\n            <fieldset class="sms-consent"')
    # The thank-you card that script.js shows in place of the form once GHL confirms the lead.
    form += between('<div class="consultation-success"', '</div>') + '</div>'
    header = header.replace('href="/contact"', 'href="#request"')
    footer = footer.replace('href="/contact"', 'href="#request"')
    content = (ROOT / 'pages' / 'contact.html').read_text().replace('{{form}}', form)
    return '<!doctype html>\n<html lang="en">\n' + head + '\n<body class="contact-page">\n<a class="skip" href="#main">Skip to content</a>\n' + header + '<main id="main">\n' + content + '\n</main>\n' + footer



ABOUT = {
    'title': 'About Beautiful Blinds & Shades | Fort Wayne Window Treatments',
    'description': 'Family-owned window treatment experts serving Fort Wayne & Allen County. Custom blinds, shades & shutters with local installation. Free consultation today!',
    'h1': 'About Beautiful Blinds & Shades', 'route': '/about-beautiful-blinds-and-shades'}


def render_about():
    url = LIVE + ABOUT['route']
    head = between('<head>', '</head>') + '</head>'
    head = re.sub(r'<title>.*?</title>', '<title>' + escape(ABOUT['title']) + '</title>', head)
    head = re.sub(r'<meta name="description"[^>]+>', '<meta name="description" content="' + escape(ABOUT['description'], quote=True) + '">', head)
    head = head.replace('rel="canonical" href="' + LIVE + '/"', 'rel="canonical" href="' + url + '"')
    head = head.replace('href="assets/', 'href="/assets/').replace('/assets/shades-natural-v2.jpg', '/assets/video-owner-frame-v2.jpg')
    head = re.sub(r'href="styles.css[^\"]*"', 'href="/styles.css?v=20261106-leads"', head)
    head = re.sub(r'src="script.js[^\"]*"', 'src="/script.js?v=20261106-leads"', head)
    schema = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'AboutPage', '@id': url + '#page', 'url': url, 'name': ABOUT['h1'],
         'about': {'@id': LIVE + '/#business'}, 'breadcrumb': {'@id': url + '#breadcrumb'}},
        {'@type': 'BreadcrumbList', '@id': url + '#breadcrumb', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': LIVE + '/'},
            {'@type': 'ListItem', 'position': 2, 'name': 'About', 'item': url}]}]}
    head = head.replace('</head>', '<link rel="stylesheet" href="/category.css?v=20260928-cleanup">\n<link rel="stylesheet" href="/product.css?v=20260928-products">\n<link rel="stylesheet" href="/service.css?v=20260929-treatment-service">\n<script type="application/ld+json">' + json.dumps(schema) + '</script>\n</head>')
    header = shared_paths(between('  <header class="header">', '  <main'))
    reviews = between('    <section class="testimonials"', '    <section class="section intro"')
    footer = shared_paths(HOME[HOME.index('  <footer class="footer">'):])
    content = (ROOT / 'pages' / 'about.html').read_text().replace('{{reviews}}', reviews)
    return '<!doctype html>\n<html lang="en">\n' + head + '\n<body class="category-page product-page about-page">\n  <a class="skip" href="#main">Skip to content</a>\n' + header + '<main id="main">\n' + content + '\n</main>\n' + footer


LEGAL = {
    'privacy-policy': {'title': 'Privacy Policy | Beautiful Blinds & Shades',
                       'description': 'How Beautiful Blinds & Shades collects, uses and protects the information you share through our website, including text-message consent.'},
    'terms-of-service': {'title': 'Terms of Service | Beautiful Blinds & Shades',
                         'description': 'Terms for using the Beautiful Blinds & Shades website, consultation requests and text messages.'},
}


def render_legal(slug):
    # The wording is the live site's, copied into pages/legal/ by fetch_legal_pages.py.
    meta = LEGAL[slug]
    url = LIVE + '/' + slug
    head = between('<head>', '</head>') + '</head>'
    head = re.sub(r'<title>.*?</title>', '<title>' + escape(meta['title']) + '</title>', head)
    head = re.sub(r'<meta name="description"[^>]+>', '<meta name="description" content="' + escape(meta['description'], quote=True) + '">', head)
    head = head.replace('rel="canonical" href="' + LIVE + '/"', 'rel="canonical" href="' + url + '"')
    head = re.sub(r'  <link rel="preload"[^>]+>\n', '', head)
    head = re.sub(r'<script type="application/ld\+json">.*?</script>\n?', '', head, flags=re.S)
    head = re.sub(r'<link rel="stylesheet" href="/blog.css[^>]*>\s*|<script src="/guides.js[^>]*></script>\s*', '', head)
    head = head.replace('href="assets/', 'href="/assets/').replace('href="styles.css', 'href="/styles.css').replace('src="script.js', 'src="/script.js')
    header = shared_paths(between('  <header class="header">', '  <main'))
    footer = shared_paths(HOME[HOME.index('  <footer class="footer">'):])
    content = (ROOT / 'pages' / 'legal' / (slug + '.html')).read_text()
    return '<!doctype html>\n<html lang="en">\n' + head + '\n<body class="legal-page">\n<a class="skip" href="#main">Skip to content</a>\n' + header + '<main id="main">\n<section class="section legal-policy"><div class="container legal-policy-body">\n' + content + '</div></section>\n</main>\n' + footer


def render_not_found():
    head = between('<head>', '</head>') + '</head>'
    head = re.sub(r'<title>.*?</title>', '<title>Page not found | Beautiful Blinds &amp; Shades</title>', head)
    # Keep the error page out of search even after launch removes the preview noindex.
    head = re.sub(r'\s*<meta name="(?:description|robots)"[^>]+>', '', head)
    head = head.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  <meta name="robots" content="noindex">', 1)
    head = re.sub(r'\s*<link rel="(?:canonical|preload)"[^>]+>', '', head)
    head = re.sub(r'<script type="application/ld\+json">.*?</script>\n?', '', head, flags=re.S)
    head = re.sub(r'<link rel="stylesheet" href="/blog.css[^>]*>\s*|<script src="/guides.js[^>]*></script>\s*', '', head)
    head = head.replace('href="assets/', 'href="/assets/').replace('href="styles.css', 'href="/styles.css').replace('src="script.js', 'src="/script.js')
    head = head.replace('</head>', '<link rel="stylesheet" href="/category.css?v=20260928-cleanup">\n</head>')
    header = shared_paths(between('  <header class="header">', '  <main'))
    footer = shared_paths(HOME[HOME.index('  <footer class="footer">'):])
    content = (ROOT / 'pages' / '404.html').read_text()
    return '<!doctype html>\n<html lang="en">\n' + head + '\n<body class="category-page not-found-page">\n<a class="skip" href="#main">Skip to content</a>\n' + header + '<main id="main">\n' + content + '\n</main>\n' + footer


LIVE_METADATA = json.loads((ROOT / 'live-metadata.json').read_text())


def apply_live_metadata(route, html):
    """Use the live site's current title and description (fetch_live_metadata.py).

    The live site's 2026-10-24 SEO pass postdates this rebuild's page drafts;
    launching with the older wording would undo it.
    """
    meta = LIVE_METADATA.get(route, {})
    if 'title' in meta:
        html = re.sub(r'<title>.*?</title>', lambda m: '<title>' + escape(meta['title'], quote=False) + '</title>', html, count=1)
        html = re.sub(r'<meta property="og:title" content="[^"]*">', lambda m: '<meta property="og:title" content="' + escape(meta['title'], quote=True) + '">', html, count=1)
    if 'description' in meta:
        html = re.sub(r'<meta name="description" content="[^"]*">', lambda m: '<meta name="description" content="' + escape(meta['description'], quote=True) + '">', html, count=1)
        html = re.sub(r'<meta property="og:description" content="[^"]*">', lambda m: '<meta property="og:description" content="' + escape(meta['description'], quote=True) + '">', html, count=1)
    return html


def apply_distinct_title(html):
    """Keep the H1 and make the <title> differ from it (routes.distinct_title).

    Runs after apply_live_metadata, so a carried-over live title that equals
    the H1 can't bring the duplicate back.
    """
    h1 = re.search(r'<h1\b[^>]*>(.*?)</h1>', html, re.S)
    current = re.search(r'<title>(.*?)</title>', html, re.S)
    if not h1 or not current:
        return html
    old = unescape(current[1])
    title = distinct_title(old, unescape(re.sub(r'<[^>]+>', ' ', h1[1])))
    if title == old:
        return html
    html = html.replace(current[0], '<title>' + escape(title, quote=False) + '</title>', 1)
    return html.replace('<meta property="og:title" content="' + escape(old, quote=True) + '">', '<meta property="og:title" content="' + escape(title, quote=True) + '">', 1)


def _places():
    from build_locations import BASELINE, CITY_PAGES
    def city(label):
        town, state = label.split(', ')
        return {'@type': 'City', 'name': town, 'containedInPlace': {'@type': 'State', 'name': state}}
    towns = {BASELINE[key]['url'].removeprefix(LIVE): city(page['name']) for key, page in CITY_PAGES.items()}
    area = [{'@type': 'AdministrativeArea', 'name': 'Allen County', 'containedInPlace': {'@type': 'State', 'name': 'Indiana'}}] + [city(page['name']) for page in CITY_PAGES.values()]
    return towns, area


TOWN_BY_ROUTE, SERVICE_AREA = _places()
# Pages that describe a service the business sells, and the serviceType used
# when the live page names none.
SERVICE_PAGES = {
    '/products/blinds': 'Custom Blinds',
    '/custom-blinds-fort-wayne-indiana/': 'Custom Blinds',
    '/products/shades': 'Custom Shades',
    '/custom-shades-fort-wayne-indiana/': 'Custom Shades',
    '/products/plantation-shutters': 'Plantation Shutters',
    '/custom-interior-plantation-shutters-fort-wayne-indiana/': 'Plantation Shutters',
    '/services/': 'Window Treatments',
    '/beautiful-blinds-shades-service-areas/': 'Window Treatments',
    '/location/beautiful-blinds-and-shades-service-area': 'Window Treatments',
}


def add_service_schema(route, html):
    """Add a Service node naming what the page sells and where.

    The live site describes each service, product and town page with Service
    or OfferCatalog markup (fixed on 2026-10-24); the rebuild's own WebPage and
    BreadcrumbList markup stays as it is, and this links the two through the
    business @id. No Product, Offer price or inLanguage, which were the live
    site's Semrush errors.
    """
    kind = next((value for prefix, value in SERVICE_PAGES.items() if route == prefix or (prefix.endswith('/') and route.startswith(prefix))), None)
    if not kind:
        return html
    live = LIVE_METADATA.get(route, {}).get('service', {})
    h1 = ' '.join(re.sub(r'<[^>]+>', ' ', re.search(r'<h1\b[^>]*>(.*?)</h1>', html, re.S)[1]).split())
    town = TOWN_BY_ROUTE.get(route)
    url = LIVE + route
    node = {'@context': 'https://schema.org', '@type': 'Service', '@id': url + '#service',
            'name': live.get('name') or (f"Window treatments in {town['name']}, {town['containedInPlace']['name']}" if town else unescape(h1)),
            'serviceType': live.get('serviceType') or kind,
            'description': unescape(re.search(r'<meta name="description" content="([^"]*)"', html)[1]),
            'url': url, 'provider': {'@id': LIVE + '/#business'},
            'areaServed': town or SERVICE_AREA}
    if live.get('catalog'):
        node['hasOfferCatalog'] = {'@type': 'OfferCatalog', 'name': live['catalog']['name'], 'itemListElement': [
            {'@type': 'Offer', 'itemOffered': {'@type': 'Service', **item}} for item in live['catalog']['items']]}
    return html.replace('</head>', '<script type="application/ld+json">' + json.dumps(node, ensure_ascii=False) + '</script>\n</head>', 1)


# Every page that shows a question-and-answer section also describes it to search engines
# and AI tools as FAQ markup. This finds the block again, so a rebuild replaces it (the home
# page is rebuilt from its own output).
FAQ_SCHEMA_BLOCK = re.compile(r'<script type="application/ld\+json">\{"@context": "https://schema\.org", "@type": "FAQPage".*?</script>\n', re.S)


def add_faq_schema(route, html):
    """Add FAQPage markup that repeats the page's visible questions and answers word for word.

    The questions are read from the finished page's own FAQ section, so the
    markup cannot say anything the page does not show. Pages without that
    section (blog posts, About, Contact, legal pages) get no FAQ markup.
    """
    html = FAQ_SCHEMA_BLOCK.sub('', html)
    section = re.search(r'<section class="section faq\b.*?</section>', html, re.S)
    if not section:
        return html
    pairs = re.findall(r'<details(?: open)?><summary>(.*?)</summary>(.*?)</details>', section[0], re.S)
    if not pairs or len(pairs) != section[0].count('<details'):
        raise SystemExit(f'{route}: the FAQ section has questions the FAQ markup cannot read')
    text = lambda value: unescape(' '.join(re.sub(r'<[^>]+>', ' ', value).split()))
    node = {'@context': 'https://schema.org', '@type': 'FAQPage', '@id': LIVE + route + '#faq', 'mainEntity': [
        {'@type': 'Question', 'name': text(question), 'acceptedAnswer': {'@type': 'Answer', 'text': text(answer)}}
        for question, answer in pairs]}
    return html.replace('</head>', '<script type="application/ld+json">' + json.dumps(node, ensure_ascii=False).replace('</', '<\\/') + '</script>\n</head>', 1)


LIVE_ARTICLES = ROOT / 'pages' / 'live-articles'


def add_live_article(route, html):
    """Add the live site's long-form text for this page (fetch_live_articles.py) as one section.

    It goes before the page's FAQ (or its closing call to action), so the
    rebuild's own sections stay first and the page keeps the depth the live
    page ranks on today.
    """
    source = LIVE_ARTICLES / (route.strip('/').replace('/', '__') + '.html')
    if not source.exists():
        return html
    section = ('<section class="section live-article" aria-label="A closer look"><div class="container live-article-body">'
               '<p class="eyebrow">A closer look</p>\n' + source.read_text() + '</div></section>\n')
    for marker in ('<section class="section faq', '<section class="section detail-related', '<section class="section category-final'):
        if marker in html:
            return html.replace(marker, section + marker, 1)
    raise SystemExit(f'{route}: no place for the live article')


def render_sitemap():
    # Each page's own canonical is its sitemap URL; it must match the route Netlify serves it at.
    urls = []
    for file in pages():
        canonical = re.search(r'<link rel="canonical" href="([^"]+)"', file.read_text())[1]
        if canonical.removeprefix(LIVE) != route_of(file):
            raise SystemExit(f'{file.relative_to(_DIST)} is served at {route_of(file)} but its canonical is {canonical}')
        urls.append(canonical)
    urls.sort(key=lambda u: (u != LIVE + '/', u))
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(f'  <url><loc>{escape(u)}</loc></url>\n' for u in urls) + '</urlset>\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    from build_blogs import homepage_with_guides, blog_outputs
    from build_subproducts import outputs as subproduct_outputs, localize
    from build_locations import outputs as location_outputs, localize as localize_locations
    updated_home = localize_service_links(localize_locations(localize(homepage_with_guides(HOME))))
    updated_home = apply_distinct_title(apply_live_metadata('/', updated_home))
    updated_home = add_faq_schema('/', updated_home)
    if args.check and updated_home != HOME:
        raise SystemExit('Homepage guides or metadata are stale. Run python3 homepage/build_pages.py')
    if not args.check:
        HOME = updated_home
        (DIST / 'index.html').write_text(HOME)
    for output, rendered in [(page_file('/products/' + slug), render_category(slug)) for slug in CATEGORIES] + [(page_file('/services/' + slug), render_category(slug, service=True)) for slug in SERVICES] + [(page_file('/contact'), render_contact()), (page_file(ABOUT['route']), render_about())] + [(page_file('/' + slug), render_legal(slug)) for slug in LEGAL] + list(blog_outputs(HOME)) + list(subproduct_outputs(HOME, shared_paths)) + list(location_outputs(HOME, shared_paths)) + [(DIST / '404.html', render_not_found())]:
        rendered = localize_service_links(localize_locations(localize(rendered)))
        rendered = add_live_article(route_of(output), add_service_schema(route_of(output), apply_distinct_title(apply_live_metadata(route_of(output), rendered))))
        rendered = add_faq_schema(route_of(output), rendered)
        if args.check:
            if not output.exists() or output.read_text() != rendered:
                raise SystemExit(f'{output} is stale. Run python3 homepage/build_pages.py')
            print('Generated page is current:', output.relative_to(DIST))
        else:
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_text(rendered)
            print('Built', output)
    sitemap = render_sitemap()
    if args.check:
        if not (DIST / 'sitemap.xml').exists() or (DIST / 'sitemap.xml').read_text() != sitemap:
            raise SystemExit('sitemap.xml is stale. Run python3 homepage/build_pages.py')
        print('Sitemap is current:', sitemap.count('<url>'), 'URLs')
    else:
        (DIST / 'sitemap.xml').write_text(sitemap)
        print('Built', DIST / 'sitemap.xml', sitemap.count('<url>'), 'URLs')
