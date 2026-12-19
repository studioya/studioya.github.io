#!/usr/bin/env python3
"""Website 2.0, Hebrew project pages from the review page's Hebrew fields.

site2_he.py turns the built English pages into Hebrew by looking up each English string. The project pages are
different: their Hebrew is written and checked card by card on the review page (he_title, he_text, he_materials, ...).
This step takes the Hebrew pages site2_he.py made and, on every project page, replaces the title, the caption under
it, the facts, and the text with the card's Hebrew. Pages made of several parts (Creative research, the Coral
candelabra) get each part from its own card. Elsewhere (the Work page's cards, the pagers), each link to a project
gets the project's Hebrew title. Projects archived on the review page leave the Work page.

Text in *asterisks* is a name Yarden gave a work, set in italics. Numbers and Latin runs are isolated with <bdi>.

Usage: site2_he_cards.py <Hebrew site folder> <review store folder (projects/*.json)>"""
import glob, html, json, os, re, sys
from bs4 import BeautifulSoup
HEB = re.compile('[\u0590-\u05ff]')

OUT, STORE = sys.argv[1], sys.argv[2]
cards = {}
for f in glob.glob(os.path.join(STORE, 'projects', '*.json')):
    d = json.load(open(f)); d = d.get('data', d)
    cards[os.path.basename(f)[:-5]] = d

FACTS = [('year', 'שנה'), ('materials', 'חומרים'), ('methods', 'שיטות'), ('client', 'לקוח'), ('collaborators', 'שותפים'),
         ('recognition', 'הכרה'), ('exhibited', 'תערוכה'), ('photography', 'צילום')]
CATS = {'research': 'מחקר', 'code': 'קוד', 'commissions': 'הזמנות', 'retail': 'מכירה', 'spaces': 'חללים',
        'statements': 'אמירות', 'experiments': 'ניסויים', 'teaching': 'הוראה'}
LTR = re.compile(r'([A-Za-z0-9][A-Za-z0-9.°×%/_\-‑]*(?: [A-Za-z0-9][A-Za-z0-9.°×%/_\-‑]*)*)')


def rich(text):
    """plain Hebrew text to HTML: *name* in italics, Latin and number runs isolated so they don't flip"""
    t = html.escape(text, quote=False)
    t = re.sub(r'\*([^*\n]+)\*', r'<em>\1</em>', t)
    parts = re.split(r'(<[^>]+>)', t)
    for i in range(0, len(parts), 2):
        parts[i] = LTR.sub(r'<bdi dir="ltr">\1</bdi>', parts[i])
    return ''.join(parts)


def title_html(d):
    t = (d.get('he_title') or d.get('title') or '').strip()
    named = d.get('named') if d.get('he_named') is None else d.get('he_named')   # the Hebrew card's own choice, else the English one
    return '<em>%s</em>' % html.escape(t) if named else html.escape(t)


def caption(d):
    """the line under the title: (year; materials), as the English page has it"""
    bits = [b for b in [(d.get('year') or '').strip(), (d.get('he_materials') or '').strip()] if b]
    t = '(%s)' % '; '.join(bits) if bits else ''
    m = re.search(r' (\S+) (\S+)$', t)   # no orphan: the last two words stay on one line, not even broken at a maqaf
    if m: t = t[:m.start()] + ' ' + (m.group(1) + '\u00a0' + m.group(2)).replace('\u05be', '\u05be\u2060')
    return t


def facts(d, category=True):
    rows = []
    for k, label in FACTS:
        v = ((d.get(k) if k == 'year' else d.get('he_' + k)) or '').strip()
        if v:
            rows.append('<dt>%s</dt><dd>%s</dd>' % (label, rich(v)))
    cats = d.get('categories') or ([d['category']] if d.get('category') else [])
    if category and cats:
        rows.append('<dt>קטגוריה</dt><dd>%s</dd>' % ', '.join(CATS.get(c, c) for c in cats))
    return ''.join(rows)


def paras(text):
    return ''.join('<p>%s</p>' % rich(p.strip()) for p in re.split(r'\n\s*\n', text or '') if p.strip())


def set_html(tag, markup):
    tag.clear()
    for node in list(BeautifulSoup(markup, 'html.parser').contents):   # a copy: appending moves each node out of the parsed list
        tag.append(node)


MERGED = {'creative-research', 'coral-candelabra'}   # pages of several parts: the top carries only the category, each part its own facts


def fill_block(scope, d, text, category=True, heading=None, top=False):
    """title, caption, facts, and text of one project (or one part) inside scope; top: the opening of a page of parts"""
    h = scope.find(heading or 'h1', class_='ptitle')
    if h:
        cap = '' if top else caption(d)
        set_html(h, ('<b>%s</b>' % title_html(d) if h.name == 'h1' else title_html(d)) + (' <span>%s</span>' % html.escape(cap) if cap else ''))
    dl = scope.find('dl', class_='facts')
    if dl:
        set_html(dl, facts({'categories': d.get('categories'), 'category': d.get('category')} if top else d, category))
    prose = scope.find('div', class_='prose')
    if prose and text is not None:
        set_html(prose, paras(text))


done = 0
for path in glob.glob(os.path.join(OUT, 'work', '*', 'index.html')):
    slug = os.path.basename(os.path.dirname(path))
    soup = BeautifulSoup(open(path, encoding='utf-8').read(), 'html.parser')
    d = cards.get(slug)
    if d and d.get('he_text'):
        parts = soup.find_all('section', class_='part')
        if slug == 'coral-candelabra':   # one card holds the page's opening and both parts, a paragraph each
            p = [x for x in re.split(r'\n\s*\n', d['he_text']) if x.strip()]
            top = soup.find('div', class_='two')
            if top: fill_block(soup, d, p[0] if p else '', top=True)
            for sec, txt in zip(parts, p[1:]):
                pd = dict(d); pd['he_title'] = {'coral-candelabra': 'גרסה ראשונה, ב־PLA', 'clay-candelabra': 'גרסה שנייה, בחימר'}.get(sec.get('id'), '')
                pd['named'] = False
                pd['he_materials'] = {'coral-candelabra': 'PLA', 'clay-candelabra': 'חימר'}.get(sec.get('id'), '')
                pd['he_methods'] = {'coral-candelabra': 'הדפסת תלת־ממד', 'clay-candelabra': 'הדפסת תלת־ממד (3D Potterbot 10 XL), ו־G‑code שהופק ב־Python'}.get(sec.get('id'), '')
                if sec.get('id') == 'coral-candelabra': pd['he_exhibited'] = ''; pd['year'] = ''
                else: pd['he_recognition'] = ''
                fill_block(sec, pd, txt, category=False, heading='h2')
        else:
            fill_block(soup, d, d['he_text'], top=slug in MERGED)
            for sec in parts:   # a part with its own card (Creative research's studies)
                pd = cards.get(sec.get('id'))
                if pd and pd.get('he_text'):
                    fill_block(sec, pd, pd['he_text'], category=False, heading='h2')
        if soup.title:
            soup.title.string = '%s — ירדן עמיר' % (d.get('he_title') or d.get('title'))
        desc = soup.find('meta', attrs={'name': 'description'})   # what search results and link previews show: the opening of the Hebrew text
        if desc is not None and d.get('he_text'):
            plain = re.sub(r'\s+', ' ', re.sub(r'\*', '', d['he_text'])).strip()
            desc['content'] = plain if len(plain) <= 200 else plain[:200].rsplit(' ', 1)[0] + '…'
        # a photo's alt text still in English (the old site's title): the Hebrew title of its part, or of the page
        for img in soup.find_all('img', alt=True):
            if not img['alt'] or HEB.search(img['alt']): continue
            sec = img.find_parent('section', class_='part'); pd = cards.get(sec.get('id')) if sec else None
            t = ((pd or {}).get('he_title') or d.get('he_title') or '').replace('*', '').strip()
            if t: img['alt'] = t
        done += 1
    open(path, 'w', encoding='utf-8').write(str(soup))

# the pager's arrows point the Hebrew way: the previous project is on the right
for path in glob.glob(os.path.join(OUT, '**', 'index.html'), recursive=True):
    h = open(path, encoding='utf-8').read()
    h2 = re.sub(r'(<nav class="pager"[\s\S]*?</nav>)', lambda m: m.group(1).replace('← <span>', '→ <span>').replace('</span> →', '</span> ←'), h)
    if h2 != h: open(path, 'w', encoding='utf-8').write(h2)

# every link to a project, anywhere: the project's Hebrew title (cards on the Work page, pagers, links in texts)
for path in glob.glob(os.path.join(OUT, '**', 'index.html'), recursive=True):
    soup = BeautifulSoup(open(path, encoding='utf-8').read(), 'html.parser')
    changed = False
    for a in soup.find_all('a', href=re.compile(r'^/he/work/[^/?#]+/$')):
        slug = a['href'].split('/')[3]
        d = cards.get(slug)
        if not d or 'whatis' in (a.get('class') or []):   # the homepage's "What is this?" keeps its own words
            continue
        if d.get('archived') and a.find_parent('li') and a.find_parent('ul', class_='cards'):
            a.find_parent('li').decompose(); changed = True; continue
        im = a.find('img')
        if im is not None and im.get('alt') and not HEB.search(im['alt']) and d.get('he_title'):
            im['alt'] = d['he_title'].replace('*', '').strip(); changed = True
        t = a.find(['h3', 'span'])
        if t and d.get('he_title') and not t.find('img'):
            set_html(t, title_html(d)); changed = True
        cap = a.find('p', class_='cap') or a.find('p', class_='line')
        if cap and caption(d) and slug not in MERGED:
            cap.string = caption(d); changed = True
    if changed:
        open(path, 'w', encoding='utf-8').write(str(soup))
print(done, 'project pages in Hebrew from the review page')
