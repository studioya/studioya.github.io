#!/usr/bin/env python3
"""yardenamir.com rebuilt as a static site: reads the content saved from the Cargo site (site_content.json, site_media.json)
and writes the English pages (home, about, and the eight work areas) into a version folder, with the pictures at /img/site/.

Usage: site_build.py <folder with site_content.json, site_media.json, site_img1600/> <out folder>"""
import html, json, os, re, shutil, sys

SRC, OUT = sys.argv[1], sys.argv[2]
content = json.load(open(os.path.join(SRC, 'site_content.json')))
media = json.load(open(os.path.join(SRC, 'site_media.json')))['media']
IMG_DIR = os.path.join(SRC, 'site_img1600')
FILES = {f.split('.')[0]: f for f in os.listdir(IMG_DIR)}

WORK = [('craft', 'Craft research'), ('digital-ceramics', 'Digital ceramics'), ('digital-crafts', 'Other digital crafts'),
        ('critical-design', 'Critical design'), ('designing-spaces', 'Designing spaces'), ('furniture', 'Furniture'),
        ('woodworking', 'Fine woodworking'), ('mixed-materials', 'Mixed materials')]
# each portfolio's own opening line
PORTFOLIOS = [('lasers-ceramics', 'Lasers × Ceramics', 'Glazing clay with a laser, using nothing but the clay itself, then carrying the method into wall pieces, tableware, and a retail series.'),
              ('parametric-objects', 'Parametric Objects', 'Grasshopper and Python scripts that encode pattern, randomness, and meaning into made things, shown step by step.'),
              ('aumbry-2.0', 'Aumbry 2.0', 'A late-medieval food cupboard, redesigned for digital fabrication: each hand-made feature of the original answered by its machine-age counterpart.')]
ROLE = ['Designer', 'Making &amp; Fabrication Instructor', 'Craft Researcher']
PROFILE = ('I design and make handmade objects in a digital way, working in a hybrid space of traditional, industrial, '
           'and modern technologies. I observe and research workshop culture, and instruct others in both old and new practices.')
EMAIL, INSTAGRAM = 'studio@yardenamir.com', 'https://www.instagram.com/yardenamirstudio/'

# spelling slips in the Cargo copy; nothing else in the wording changes
TYPOS = [('comissioned', 'commissioned'), ('dameters', 'diameters'), ('curatiorial', 'curatorial'), ('exhibitng', 'exhibiting'),
         ('exhibting', 'exhibiting'), ('paramterically', 'parametrically'), ('coordiation', 'coordination'), ('desigined', 'designed'),
         ('were effected by', 'were affected by'), ('on not solely', 'and not solely'), ('seeks protest', 'seeks to protest'),
         ('bar mitza ', 'bar mitzvah '), ('to affect change', 'to effect change'), ('Hansen_10</i>', '<i>Hansen_10</i>')]
CREDIT_RE = re.compile(r"\s*(Photos?): ((?:[A-Z][\w’']+)(?: [A-Z][\w’']+){0,2}?)(?:\.(?=\s*$)|(?=\s*$)|(?=\s+[A-Z][a-z]+ [a-z]))\s*")


def fix(p):
    for a, b in TYPOS:
        p = p.replace(a, b)
    p = p.replace('href="craft"', 'href="/craft/"').replace('<i> ', ' <i>').replace(' </i>', '</i> ')
    return re.sub(r'\s+', ' ', p).strip()


def glue(h):
    """no orphans in the build: the last two words of a block share a no-break space (no-orphans.js does it again on the page)"""
    m = re.search(r'(\S+)\s+((?:<[^>]+>)*[^\s<>]+(?:<[^>]+>)*)\s*$', h)
    if not m:
        return h
    out = h[:m.start()] + m.group(1) + '&nbsp;' + m.group(2)
    # a short word before the last ("a carpenter.") still leaves one unit alone on a narrow phone: take the word before it too
    if len(re.sub(r'<[^>]+>', '', m.group(1))) <= 3:
        k = re.search(r'(\S+)\s+(\S+&nbsp;\S+)$', out)
        if k:
            out = out[:k.start()] + k.group(1) + '&nbsp;' + k.group(2)
    return out


def projects(name):
    """a page's blocks as: lead paragraphs, then projects (pictures, a title if the copy opens with one, text, credit)"""
    page = content[name]
    lead = [fix(b['h']) for b in page['intro'] if b['t'] == 'p']
    out, cur = [], None
    for b in page['main']:
        if b['t'] == 'g':
            credit = b['credit'] if re.match(r'(?i)photos?:', b['credit']) else ''
            cur = {'items': b['items'], 'credit': credit, 'title': '', 'text': []}
            out.append(cur)
            if b['credit'] and not credit:
                cur['text'].append(fix(b['credit']))
            continue
        p = fix(b['h'])
        if cur is None:
            lead.append(p); continue
        m = CREDIT_RE.search(p)
        if m:
            cur['credit'] = cur['credit'] or '%s: %s' % (m.group(1), m.group(2))
            p = (p[:m.start()] + ' ' + p[m.end():]).strip()
        if not cur['text'] and not cur['title']:
            t = re.match(r'<i>([^<]+)</i>\s*(\([^)]*\))?\s*:?\s*', p)
            c = re.match(r'([^:<]{3,42}):\s+', p)
            if t:
                cur['title'], cur['year'] = t.group(1).strip(), (t.group(2) or '')
                p = p[t.end():]
            elif c:
                cur['title'], cur['year'] = c.group(1).strip(), ''
                p = p[c.end():]
            if cur['title'] and p:
                p = p[0].upper() + p[1:]
        if p:
            cur['text'].append(p)
    # a furniture intro was split mid-sentence on Cargo
    joined = []
    for p in lead:
        if joined and not re.search(r'[.!?:)]$', re.sub(r'<[^>]+>', '', joined[-1])):
            joined[-1] += ' ' + p
        else:
            joined.append(p)
    return joined, out


def aspect(h):
    m = media[h]
    return m['w'] / m['h']


def rows(items, W=1200, gap=8, T=330, cap=640):
    """split a gallery into justified rows, as close to T pixels tall as the pictures allow"""
    a = [aspect(h) for h in items]
    n = len(a)
    best = [(0, 0)] + [None] * n
    for j in range(1, n + 1):
        for k in range(1, min(5, j) + 1):
            i = j - k
            hgt = (W - gap * (k - 1)) / sum(a[i:j])
            cost = best[i][0] + (min(hgt, cap) - T) ** 2 + (hgt > cap) * 20000 if best[i] is not None else None
            if cost is not None and (best[j] is None or cost < best[j][0]):
                best[j] = (cost, i)
    cuts, j = [], n
    while j:
        i = best[j][1]; cuts.append((i, j)); j = i
    out = []
    for i, j in reversed(cuts):
        hgt = (W - gap * (j - i - 1)) / sum(a[i:j])
        out.append((items[i:j], None if hgt <= cap else round(cap * sum(a[i:j]) + gap * (j - i - 1))))
    return out


def img(h, alt, eager=False):
    m = media[h]
    return '<img src="/img/site/%s" width="%d" height="%d" alt="%s"%s>' % (
        FILES[h], m['w'], m['h'], html.escape(alt, quote=True), '' if eager else ' loading="lazy" decoding="async"')


def gallery(items, alt, credit='', every=False, credits=None):   # every: the credit on each photo; credits: {photo: credit} for single photos
    out = ['<div class="gallery">']
    first = True
    for r, maxw in rows(items):
        out.append('<div class="row"%s>' % (' style="max-width:%dpx"' % maxw if maxw else ''))
        for h in r:
            a = aspect(h)
            c = (credits or {}).get(h) or (credit if (first or every) else '')
            cr = ('<figcaption class="credit">%s</figcaption>' % html.escape(c)) if c else ''
            out.append('<figure style="flex:%.4f 1 0;--a:%.4f">%s%s</figure>' % (a, a, img(h, alt), cr))
            first = False
        out.append('</div>')
    out.append('</div>')
    return '\n'.join(out)


MARK = open(os.path.join(SRC, 'mark.svg')).read().replace('width="47.88" height="47.88"', 'width="34" height="34"').replace(
    'style="display: block; color: #262422"', 'style="display:block"')
HAND = ("url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='4' preserveAspectRatio='none'%3E"
        "%3Cpath d='M0 2.1 C60 1.4 110 2.7 170 2 S290 1.3 330 2.3 S380 2.6 400 1.9' fill='none' stroke='%23262422' "
        "stroke-opacity='.5' stroke-width='1.1' stroke-linecap='round'/%3E%3C/svg%3E\")")
GRAIN = ("url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E"
         "%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix "
         "values='0 0 0 0 .15 0 0 0 0 .14 0 0 0 0 .13 0 0 0 .07 0'/%3E%3C/filter%3E%3Crect width='220' height='220' "
         "filter='url(%23n)'/%3E%3C/svg%3E\")")
FONTS = ('https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,600&amp;'
         'family=IBM+Plex+Mono:wght@400;500;700&amp;display=swap')

# skeleton and skin in one sheet, the skin rules marked; colours are the design system's tokens
CSS = """
:root { --ground: #FFFFFF; --ink: #262422; --muted: #5F5A52; --on-ink: #FFFFFF;
  --serif: 'EB Garamond', Garamond, 'Times New Roman', serif; --mono: 'IBM Plex Mono', ui-monospace, Menlo, monospace; }
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; color: var(--ink); font: 400 18px/1.55 var(--serif); font-variant-numeric: oldstyle-nums;
  background-color: var(--ground); background-image: GRAIN; }
#app { min-height: 100vh; display: flex; flex-direction: column; }
main { flex: 1; }
.wrap { width: 100%; max-width: 1296px; margin: 0 auto; padding: 0 48px; }
a { color: var(--ink); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; }
a:focus-visible, button:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }
p, li, figcaption, h1, h2, h3 { text-wrap: pretty; }
h1, h2, h3 { text-wrap: balance; font-weight: 500; margin: 0; }
img { display: block; max-width: 100%; height: auto; }

/* header */
.top { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding-top: 28px; padding-bottom: 28px; }
.brand { display: flex; align-items: center; gap: 12px; text-decoration: none; font: 500 24px/1 var(--serif); letter-spacing: -0.005em; white-space: nowrap; }
.nav { display: flex; flex-wrap: wrap; gap: 4px 28px; font: 500 14px/1.2 var(--mono); }
.nav a { text-decoration: none; padding: 6px 0; }
.nav a:hover, .nav a[aria-current] { text-decoration: underline; }
.nav .lang { font-family: 'IBM Plex Sans Hebrew', var(--mono); }

/* type */
.display { font-size: 56px; line-height: 1.05; }
h1 { font-size: 40px; line-height: 1.1; }
h2 { font-size: 28px; line-height: 1.2; }
h3 { font-size: 21px; line-height: 1.3; font-weight: 600; }
.lead { font-size: 22px; line-height: 1.45; }
.small, .meta { font-size: 15px; line-height: 1.45; }
.caption { font: 400 13px/1.5 var(--mono); color: var(--muted); }
.roles { font: 500 14px/1.6 var(--mono); color: var(--muted); margin: 0 0 20px; }
.roles span { white-space: nowrap; }
.prose p { margin: 0 0 16px; max-width: 680px; }

/* skin: tape label */
.tape { display: inline-block; background: var(--ink); color: var(--on-ink); font: 700 13px/1 var(--mono); text-transform: uppercase;
  letter-spacing: .01em; padding: 6px 9px 5px; transform: rotate(-.6deg); margin-bottom: 18px; }
.tape.r { transform: rotate(.5deg); }
/* skin: hand-ruled line */
.ruled { height: 4px; background: HAND left center/100% 4px no-repeat; border: 0; margin: 0; }

/* buttons */
.btns { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 32px; }
.btn { display: inline-flex; align-items: center; min-height: 48px; padding: 0 20px; border: 1px solid var(--ink);
  font: 500 15px/1 var(--mono); text-decoration: none; white-space: nowrap; }
.btn.primary { background: var(--ink); color: var(--on-ink); }
@media (hover: hover) { .btn.primary:hover { background: repeating-linear-gradient(45deg, var(--ink) 0 2.4px, #4a4642 2.4px 4.8px); }
  .btn:not(.primary):hover { background: rgba(38,36,34,.06); } }

/* home */
.hero { display: grid; grid-template-columns: 6fr 5fr; gap: 64px; align-items: end; padding: 48px 0 96px; }
.hero .profile { margin: 24px 0 0; max-width: 600px; }
.hero figure { margin: 0; position: relative; }
.section { padding: 64px 0; }
.section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 24px; margin-bottom: 32px; flex-wrap: wrap; }
.cards { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(4, 1fr); gap: 40px 24px; }
.card a { display: block; text-decoration: none; }
.card .ph { aspect-ratio: 4 / 3; overflow: hidden; background: #ece7df; }
.card .ph img { width: 100%; height: 100%; object-fit: cover; transition: transform .3s; }
.card h3 { margin: 14px 0 4px; }
@media (hover: hover) { .card a:hover h3 { text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1px; } }
.plist { list-style: none; margin: 0; padding: 0; }
.plist li { display: grid; grid-template-columns: 4fr 6fr auto; gap: 24px; align-items: baseline; padding: 22px 0 20px;
  background: HAND left bottom/100% 4px no-repeat; }
.plist li:first-child { background: HAND left bottom/100% 4px no-repeat, HAND left top/100% 4px no-repeat; }
.plist .links { display: flex; gap: 20px; font: 500 14px/1 var(--mono); white-space: nowrap; }
.about-teaser { display: grid; grid-template-columns: 4fr 7fr; gap: 64px; align-items: start; }
.about-teaser figure { margin: 0; position: relative; }

/* work page */
.page-head { padding: 48px 0 48px; display: grid; grid-template-columns: 4fr 7fr; gap: 64px; }
.page-head h1 { margin: 0; }
.page-head .prose p:first-child { font-size: 22px; line-height: 1.45; }
.project { padding: 40px 0 56px; }
.project + .project { background: HAND left top/100% 4px no-repeat; }
.gallery { display: flex; flex-direction: column; gap: 8px; margin-bottom: 28px; }
.row { display: flex; gap: 8px; width: 100%; margin: 0 auto; }
.row figure { margin: 0; position: relative; min-width: 0; }
.row img { width: 100%; }
.ptext { display: grid; grid-template-columns: 4fr 7fr; gap: 64px; }
.ptext h3 { font-style: italic; }
.ptext h3 .yr { font-style: normal; font-weight: 400; }
/* skin: photo credit in the picture's corner */
.credit { position: absolute; left: 0; bottom: 0; background: rgba(255,255,255,.9); color: var(--ink); font: 400 12px/1 var(--mono); padding: 6px 8px 5px; }
html[dir=rtl] .credit { left: auto; right: 0; }   /* on Hebrew pages photo credits sit in the right corner (2 January 2027) */
.pager { display: flex; justify-content: space-between; gap: 24px; padding: 32px 0 8px; font: 500 14px/1.4 var(--mono); background: HAND left top/100% 4px no-repeat; }
.pager a { text-decoration: none; } .pager a span { text-decoration: underline; text-underline-offset: 3px; }

/* about */
.about { display: grid; grid-template-columns: 5fr 7fr; gap: 64px; padding: 48px 0 64px; align-items: start; }
.about figure { margin: 0; position: sticky; top: 24px; }
.about .prose p:first-child { font-size: 22px; line-height: 1.45; }

/* footer */
.foot { margin-top: 64px; padding: 40px 0 48px; background: HAND left top/100% 4px no-repeat; }
.foot-in { display: flex; justify-content: space-between; align-items: end; gap: 24px; flex-wrap: wrap; }
.foot .links { display: flex; flex-wrap: wrap; gap: 8px 28px; font: 500 14px/1.4 var(--mono); }

@media (max-width: 900px) {
  .wrap { padding: 0 20px; }
  .top { flex-direction: column; align-items: flex-start; gap: 16px; padding-top: 20px; padding-bottom: 20px; }
  .nav { gap: 4px 20px; }
  .display { font-size: min(40px, 10vw); }
  h1 { font-size: 34px; }
  .hero, .about-teaser, .page-head, .ptext, .about { grid-template-columns: 1fr; gap: 24px; }
  .hero { padding: 16px 0 48px; }
  .cards { grid-template-columns: 1fr 1fr; gap: 28px 12px; }
  .card h3 { font-size: 18px; }
  .plist li { grid-template-columns: 1fr; gap: 6px; }
  .row { flex-wrap: wrap; }
  .row figure { flex-basis: calc(var(--a) * 150px) !important; }
  .about figure { position: static; }
  .section { padding: 40px 0; }
  .project { padding: 28px 0 36px; }
}
""".replace('GRAIN', GRAIN).replace('HAND', HAND)


def shell(title, body, current='', desc=''):
    nav = [('/#work', 'Work', 'work'), ('/about-me/', 'About', 'about'), ('/cv/', 'CV', 'cv'), ('mailto:' + EMAIL, 'Contact', '')]
    navh = ''.join('<a href="%s"%s>%s</a>' % (u, ' aria-current="page"' if k and k == current else '', t) for u, t, k in nav)
    navh += '<a class="lang" href="/he/" lang="he" hreflang="he">עברית</a>'
    foot = ('<footer class="foot"><div class="wrap foot-in"><div><p class="h" style="font:500 21px/1.3 var(--serif);margin:0 0 6px">'
            'Get in touch</p><p class="small" style="margin:0"><a href="mailto:%s">%s</a></p></div>'
            '<nav class="links" aria-label="Elsewhere"><a href="%s">Instagram</a><a href="https://job.yardenamir.com/">Flyer</a>'
            '<a href="/cv/">CV</a><span class="caption">© 2026 Yarden&nbsp;Amir</span></nav></div></footer>') % (EMAIL, EMAIL, INSTAGRAM)
    orphans = open(os.path.join(SRC, 'no-orphans.js')).read()
    return ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            '<title>%s</title>\n<meta name="description" content="%s">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
            '<link href="%s" rel="stylesheet">\n<style>%s</style>\n</head>\n<body>\n<div id="app">\n'
            '<header class="wrap top"><a class="brand" href="/">%s<span>Yarden Amir</span></a><nav class="nav" aria-label="Main">%s</nav></header>\n'
            '<main>\n%s\n</main>\n%s\n</div>\n<script>%s</script>\n</body>\n</html>\n') % (
        html.escape(title), html.escape(desc, quote=True), FONTS, CSS, MARK, navh, body, foot, orphans)


def cover(name):
    gs = [b for b in content[name]['main'] if b['t'] == 'g']
    return gs[1 if name == 'craft' else 0]['items'][0]  # the craft page's first picture is already the home page's hero


def home():
    roles = ' '.join('<span>%s%s</span>' % (r, '&nbsp;·' if i < 2 else '') for i, r in enumerate(ROLE))
    about_pic = content['about-me']['main'][0]['items'][0]
    hero_pic = content['craft']['main'][[b['t'] for b in content['craft']['main']].index('g')]['items'][0]
    cards = []
    for slug, title in WORK:
        _, pr = projects(slug)
        cards.append('<li class="card"><a href="/%s/"><div class="ph">%s</div><h3>%s</h3><p class="caption" style="margin:0">%d projects</p></a></li>'
                     % (slug, img(cover(slug), title), title, len(pr)))
    plist = ''.join('<li><h3>%s</h3><p class="meta" style="margin:0;color:var(--muted)">%s</p><span class="links">'
                    '<a href="/%s/">Read online</a><a href="/pdf/%s.pdf" download>PDF</a></span></li>' % (t, glue(d), s, s)
                    for s, t, d in PORTFOLIOS)
    first = fix(content['about-me']['main'][1]['h'])
    body = ('<div class="wrap">'
            '<section class="hero"><div><p class="roles">%s</p><h1 class="display">%s</h1><p class="lead profile">%s</p>'
            '<div class="btns"><a class="btn primary" href="#work">See the work</a><a class="btn" href="/cv/">Read the CV</a></div></div>'
            '<figure>%s<figcaption class="credit">Photo: Niv Vaknin</figcaption></figure></section>'
            '<section class="section" id="work"><div class="section-head"><div><span class="tape">01 Work</span><h2>Eight areas of work</h2></div></div>'
            '<ul class="cards">%s</ul></section>'
            '<section class="section"><div class="section-head"><div><span class="tape r">02 Portfolios</span><h2>Three portfolios, to read or download</h2></div></div>'
            '<ul class="plist">%s</ul></section>'
            '<section class="section"><span class="tape">03 About</span><div class="about-teaser"><figure>%s'
            '<figcaption class="credit">Photo: Niv Vaknin</figcaption></figure><div class="prose"><h2 style="margin-bottom:20px">About me</h2><p class="lead">%s</p>'
            '<p><a href="/about-me/">More about me</a></p></div></div></section>'
            '</div>') % (roles, glue('Yarden Amir'), glue(PROFILE), img(hero_pic, 'Laser-glazed ceramic tiles from the M.Des thesis', True),
                          '\n'.join(cards), plist, img(about_pic, 'Yarden Amir in the workshop'), glue(first))
    return shell('Yarden Amir — designer, maker, and craft researcher', body, '', PROFILE)


def about():
    blocks = content['about-me']['main']
    pic = blocks[0]['items'][0]
    paras = ''.join('<p>%s</p>' % glue(fix(b['h'])) for b in blocks[1:] if b['t'] == 'p')
    body = ('<div class="wrap"><section class="about"><figure>%s<figcaption class="credit">Photo: Niv Vaknin</figcaption></figure>'
            '<div><span class="tape">About</span><h1 style="margin-bottom:28px">About me</h1><div class="prose">%s</div>'
            '<div class="btns"><a class="btn primary" href="/cv/">Read the CV</a><a class="btn" href="mailto:%s">Write to me</a></div></div></section></div>') % (
        img(pic, 'Yarden Amir', True), paras, EMAIL)
    return shell('About — Yarden Amir', body, 'about')


def work(i):
    slug, title = WORK[i]
    lead, pr = projects(slug)
    parts = []
    for p in pr:
        alt = re.sub(r'<[^>]+>', '', p['title']) or title
        head = ('<h3>%s%s</h3>' % (glue(html.escape(p['title'])) if not p.get('year') else html.escape(p['title']),
                                   ' <span class="yr">%s</span>' % p['year'] if p.get('year') else '')) if p['title'] else '<span></span>'
        txt = ''.join('<p>%s</p>' % glue(t) for t in p['text'])
        parts.append('<article class="project">%s<div class="ptext">%s<div class="prose">%s</div></div></article>'
                     % (gallery(p['items'], alt, p['credit']), head, txt))
    prev_, next_ = WORK[i - 1], WORK[(i + 1) % len(WORK)]
    pager = ('<nav class="pager" aria-label="Work areas"><a href="/%s/">← <span>%s</span></a><a href="/#work"><span>All work</span></a>'
             '<a href="/%s/"><span>%s</span> →</a></nav>') % (prev_[0], prev_[1], next_[0], next_[1])
    body = ('<div class="wrap"><section class="page-head"><div><span class="tape%s">%02d Work</span><h1>%s</h1></div><div class="prose">%s</div></section>'
            '%s%s</div>') % (' r' if i % 2 else '', i + 1, title, ''.join('<p>%s</p>' % glue(p) for p in lead), '\n'.join(parts), pager)
    return shell('%s — Yarden Amir' % title, body, 'work', re.sub(r'<[^>]+>', '', lead[0]) if lead else '')


if __name__ == '__main__':
    pages = {'index.html': home(), 'about-me/index.html': about()}
    for i, (slug, _) in enumerate(WORK):
        pages['%s/index.html' % slug] = work(i)
    used = set()
    for path, h in pages.items():
        os.makedirs(os.path.dirname(os.path.join(OUT, path)) or OUT, exist_ok=True)
        open(os.path.join(OUT, path), 'w').write(h)
        used |= set(re.findall(r'/img/site/([^"]+)"', h))
        print(path, len(h))
    os.makedirs(os.path.join(OUT, 'img', 'site'), exist_ok=True)
    for f in used:
        shutil.copy(os.path.join(IMG_DIR, f), os.path.join(OUT, 'img', 'site', f))
    print(len(used), 'pictures')
