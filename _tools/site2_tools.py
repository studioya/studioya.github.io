#!/usr/bin/env python3
"""Website 2.0: the Digital Tools section, /tools/, where Yarden's scripts run in the browser.

It works on the repo itself, after site2_deploy.py: the page shell (head, styles, header, footer, scripts) is taken
from the repo's own Documents page, so the tools pages always wear the site's current skin, and the Digital Tools
link is added to the main nav of every English page that does not have it yet. Running it twice changes nothing.

TOOLS below is the list. A tool with a `page` gets "Open the tool"; one without is shown as being built.

Usage: site2_tools.py <studioya.github.io checkout>"""
import html, os, re, sys

REPO = sys.argv[1]
NAV_AFTER = '<a href="/teaching/">Teaching</a>'            # the link goes after Teaching (also when Teaching is the current page)
NAV_AFTER_CUR = '<a href="/teaching/" aria-current="page">Teaching</a>'
LINK = '<a href="/tools/">Digital Tools</a>'
LINK_CUR = '<a href="/tools/" aria-current="page">Digital Tools</a>'
SKIP = {'he', '_tools', '.git', 'cv', 'lasers-ceramics', 'parametric-objects', 'aumbry-2.0', 'pdf', 'img'}   # Hebrew review site, and pages with their own header

TOOLS = [
    dict(slug='muddler', title='G-code muddler', img='crop/muddler-frame.jpg', alt='Line drawing of a nozzle printing the muddled bowl',
         line='Shifts the coordinates of a sliced print and jitters their order, layer by layer, until a simple bowl resembles a bird’s nest.',
         takes='Sliced G-code', gives='Muddled G-code', work=('/work/g-code-muddler/', 'The project'), page=False),
    dict(slug='dovetail-encoder', title='Handmade Encoder: dovetail', img='site/H1521430464244954648802353940438.jpg',
         alt='3D-printed dovetail joint in white and red, the word HANDMADE along its base',
         line='Encodes a message of your own into a dovetail joint, cut so that the two halves can be 3D printed and fitted together.',
         takes='A message', gives='Two halves to print', work=('/work/creative-research/', 'The project'), page=False),
    dict(slug='weaving-encoder', title='Handmade Encoder: weave', img='3f6ac3f4b589a886bd51a7735359b091.jpg', whole=True,
         alt='Render of a weave in pine, the word HANDMADE woven into the pattern',
         line='Weaves a message into warp and weft, then lets every crossing drift slightly off true, to mimic the handmade.',
         takes='A message', gives='A woven pattern', work=('/work/creative-research/', 'The project'), page=False),
]

# the only styles the section adds to the site's own: the "takes / gives" line of a tool, and its status
CSS = ('\n/* digital tools */\n'
       '.tools .io { margin: 8px 0 0; font: 500 13px/1.5 var(--mono); color: var(--muted); }\n'
       '.tools .io b { font-weight: 500; color: var(--ink); }\n'
       '.tools .links { flex-direction: column; align-items: flex-start; gap: 12px; }\n'
       '.tools .soon { color: var(--muted); }\n'
       '@media (max-width: 800px) { .tools .links { flex-direction: row; align-items: baseline; gap: 20px; } }\n')


def glue(s):
    """the site's no-orphans rule, as its build does it: the last three words of a line stay together"""
    w = s.split(' ')
    return html.escape(s, quote=False) if len(w) < 4 else html.escape(' '.join(w[:-3]), quote=False) + ' ' + '&nbsp;'.join(html.escape(x, quote=False) for x in w[-3:])


def index():
    rows = ''
    for t in TOOLS:
        go = '<a href="/tools/%s/">Open the tool</a>' % t['slug'] if t['page'] else '<span class="soon">Being built</span>'
        rows += ('<li%s><div class="ph"><img src="/img/%s" alt="%s" loading="lazy" decoding="async"></div><h3>%s</h3>'
                 '<div><p class="meta" style="margin:0;color:var(--muted)">%s</p><p class="io"><b>In</b> %s · <b>Out</b>&nbsp;%s</p></div>'
                 '<span class="links">%s<a href="%s">%s</a></span></li>') % (
            ' class="whole"' if t.get('whole') else '', t['img'], html.escape(t['alt']), html.escape(t['title']).replace('-', '&#8209;'), glue(t['line']),
            html.escape(t['takes']), html.escape(t['gives']).replace(' ', '&nbsp;'), go, t['work'][0], t['work'][1])
    return ('<div class="wrap"><section class="page-head"><div><span class="tape">Digital Tools</span><h1>Digital Tools</h1></div>'
            '<div class="prose"><p>%s</p></div></section>'
            '<section class="section" style="padding-top:16px"><span class="tape r">01 Tools</span><ul class="reads tools">%s</ul></section></div>') % (
        glue('Three of my Grasshopper scripts, rebuilt one at a time to run here, in the browser. Each gets its own bench.'), rows)


def shell(title, desc, body):
    h = open(os.path.join(REPO, 'documents', 'index.html'), encoding='utf-8').read()
    h = re.sub(r'<title>.*?</title>', lambda m: '<title>%s</title>' % html.escape(title), h, count=1)
    h = re.sub(r'<meta name="description" content="[^"]*">', lambda m: '<meta name="description" content="%s">' % html.escape(desc), h, count=1)
    h = re.sub(r'<main>[\s\S]*?</main>', lambda m: '<main>\n%s\n</main>' % body, h, count=1)
    h = h.replace('<a href="/documents/" aria-current="page">Documents</a>', '<a href="/documents/">Documents</a>')
    h = h.replace(LINK_CUR, LINK).replace(LINK, '')                      # then put the link back as the current page
    h = h.replace(NAV_AFTER, NAV_AFTER + LINK_CUR, 1)
    return h.replace('</style>', CSS + '</style>', 1)


def add_nav():
    n = 0
    for root, dirs, files in os.walk(REPO):
        dirs[:] = [d for d in dirs if not (root == REPO and d in SKIP) and d != '.git']
        if os.path.relpath(root, REPO).split(os.sep)[0] == 'tools': continue
        for f in files:
            if not f.endswith('.html'): continue
            p = os.path.join(root, f)
            h = open(p, encoding='utf-8').read()
            if '<nav class="nav"' not in h or 'href="/tools/"' in h: continue
            h2 = h.replace(NAV_AFTER, NAV_AFTER + LINK, 1) if NAV_AFTER in h else h.replace(NAV_AFTER_CUR, NAV_AFTER_CUR + LINK, 1)
            if h2 != h:
                open(p, 'w', encoding='utf-8').write(h2); n += 1
    return n


if __name__ == '__main__':
    n = add_nav()                                                        # first, so the shell below already carries the link
    os.makedirs(os.path.join(REPO, 'tools'), exist_ok=True)
    open(os.path.join(REPO, 'tools', 'index.html'), 'w', encoding='utf-8').write(
        shell('Digital Tools — Yarden Amir', 'Yarden Amir’s scripts, rebuilt to run in the browser: the G-code muddler and the two Handmade Encoders.', index()))
    print('tools/index.html written; Digital Tools added to the nav of', n, 'pages')
