#!/usr/bin/env python3
"""Website 2.0: the Digital Tools section, /tools/, where Yarden's scripts run in the browser.

It works on the repo itself, after site2_deploy.py: the page shell (head, styles, header, footer, scripts) is taken
from the repo's own Documents page, so the tools pages always wear the site's current skin, and the Digital Tools
link is added to the main nav of every English page that does not have it yet. Running it twice changes nothing.

TOOLS below is the list. A tool with a `page` gets "Open the tool"; one without is shown as being built.

The muddler's page, /tools/muddler/, is written here too. Its bench (bench.css, bench.js, bench-worker.js, slicers.js) is kept by
hand in tools/muddler/; its engine, muddle-engine.js, is the U1 viewer's own, copied unchanged with --engine.

Usage: site2_tools.py <studioya.github.io checkout> [--engine <the U1 viewer's index.html>]"""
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
         takes='Sliced G-code', gives='Muddled G-code', work=('/work/g-code-muddler/', 'The project'), page=True),
    dict(slug='dovetail-encoder', title='Handmade Encoder: dovetail', img='site/H1521430464244954648802353940438.jpg',
         alt='3D-printed dovetail joint in white and red, the word HANDMADE along its base',
         line='Encodes a message of your own into a dovetail joint, cut so that the two halves can be 3D printed and fitted together.',
         takes='A message', gives='Two halves to print', work=('/work/creative-research/', 'The project'), page=False),
    dict(slug='weaving-encoder', title='Handmade Encoder: weave', img='3f6ac3f4b589a886bd51a7735359b091.jpg', whole=True,
         alt='Render of a weave in pine, the word HANDMADE woven into the pattern',
         line='Weaves a message into warp and weft, then lets every crossing drift slightly off true, to mimic the handmade.',
         takes='A message', gives='A woven pattern', work=('/work/creative-research/', 'The project'), page=False),
    dict(slug='laser-calibration', title='Laser calibration', img='laser-calibration.jpg', alt='Line drawing of a laser test coupon: a grid of squares, each cut at its own power and speed',
         line='Makes test coupons for a laser cutter: a grid of powers and speeds for a material, a kerf and fit comb, and a scan offset test, with every setting already in the file.',
         takes='A material', gives='RDWorks, Ruida, LightBurn, SVG, or DXF', work=('https://github.com/studioya/ruida_tools', 'The code'), page=True),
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
        glue('My scripts, rebuilt one at a time to run here, in the browser. Each gets its own bench.'), rows)


def muddler():
    """the muddler's bench: the stage on the left, the viewer's Muddle controls on the right"""
    f = lambda lab, out, inp, hint='': '<label class="field"><span><span id="%sLab">%s</span> <output id="%sOut" for="%s"></output></span>%s%s</label>' % (
        inp[0], lab, inp[0], inp[0], '<input type="range" id="%s" min="%s" max="%s" step="%s" value="%s">' % inp, hint)
    VIEW = ('<div class="rule"></div><span class="tape view">View</span>'
            '<div class="preview">'
            '<div class="field"><label class="lab" for="pNozzle">Nozzle</label><select id="pNozzle" disabled><option value="as">As sliced</option>'
            '<option value="0.2">0.2mm</option><option value="0.4">0.4mm</option><option value="0.6">0.6mm</option><option value="0.8">0.8mm</option></select></div>'
            '<div class="field"><label class="lab" for="pLayer">Layer height</label><select id="pLayer" disabled></select></div></div>'
            '<p class="hint" id="pHint" hidden></p>')
    panel = ('<div class="col"><span class="tape r">Settings</span>'
             + '<label class="tick"><input type="checkbox" id="mProg"> <span>Progressive: the jitter changes evenly with height</span></label>'
             + f('Jitter: how messy', '', ('mJitter', 0, 1, 0.01, 0.3), '<p class="hint">0 is the clean print. 1% is the top of the homepage’s gauge.</p>')
             + '<div id="mPtsField" hidden><div id="mPts"></div></div>'
             + f('Shift at full jitter', '', ('mShift', 0, 10, 0.1, 3), '<p class="hint" id="mShiftHint"></p>')
             + f('Reach', '', ('mReach', 0, 5, 0.1, 1), '<p class="hint">How far along the path a move can swap places. 1 is the homepage’s.</p>')
             + VIEW + '</div><div class="col"><span class="tape">Details</span>'
             + '<div class="grid2"><div class="field"><label class="lab" for="mSeed">Seed</label><div class="row"><input type="number" id="mSeed" min="1" max="2147483646" step="1" value="7">'
               '<button class="btn small" type="button" id="mSeedNew">New</button></div></div>'
               '<div class="field"><label class="lab" for="mDir">Direction</label><select id="mDir"><option value="random">Uniform</option>'
               '<option value="diagonal">Diagonal</option></select></div></div>'
             + '<div class="field"><label class="lab" for="mExtrude">Plastic</label><select id="mExtrude"><option value="flow">Full bead along each new move</option>'
               '<option value="keep">Each move keeps its own plastic (thinner)</option></select></div>'
             + '<label class="tick"><input type="checkbox" id="mSkirt"> <span>Muddle the skirt or brim too</span></label>'
             + '<div class="rule"></div><span class="tape r">Result</span>'
             + '<p class="msg" id="msg" role="status" hidden></p>'
             + '<table class="numbers" id="numbers" hidden><thead><tr><th></th><th>Clean</th><th>Muddled</th></tr></thead><tbody></tbody></table>'
             + '<div class="row"><button class="btn primary needs-file" type="button" id="bSave" disabled>Save muddled G-code</button>'
               '<button class="btn" type="button" id="bReset">Reset settings</button></div>'
             + '<p class="private">%s</p></div>' % glue('The file is read and muddled in your browser. Nothing is uploaded.'))
    stage = ('<div class="stage" id="stage"><canvas id="cv" tabindex="0" aria-label="The print, drawn move by move. Drag to turn it, right-drag to move it, scroll to zoom, double-click to reset."></canvas>'
             '<p class="readout" id="readout"><span class="dot"></span><span id="readText">NO FILE</span></p>'
             '<div class="drop" id="drop"><p>%s</p><div class="btns"><button class="btn primary" type="button" id="bOpen">Open G-code</button>'
             '<button class="btn" type="button" id="bBowl">Try the bowl</button></div></div>'
             '<button class="hold needs-file" type="button" id="bClean" title="Hold down to see the clean print" aria-label="Hold down to see the clean print" hidden disabled>'
             '<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="butt" aria-hidden="true">'
             '<path d="M13 2.5a10.5 10.5 0 1 1-7.4 3"/><path d="M13 6.5a6.5 6.5 0 1 1-4.6 1.9"/><path d="M13 10.5a2.5 2.5 0 1 1-1.8 .7"/></svg></button>'
             '<button class="hold load" type="button" id="bOther" title="Load another file" aria-label="Load another file" hidden>'
             '<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="butt" aria-hidden="true">'
             '<path d="M13 17V4"/><path d="M7.5 9.5 13 4l5.5 5.5"/><path d="M4 15.5V22h18v-6.5"/></svg></button>'
             '<div class="shades" id="pColour" role="radiogroup" aria-label="Filament colour" hidden>'
             + ''.join('<button type="button" role="radio" aria-checked="%s" data-c="%s" title="%s" aria-label="%s" style="--c:%s"></button>'
                       % ('true' if i == 0 else 'false', k, n, n, c) for i, (k, n, c) in enumerate(
                           (('clay', 'Clay', '#b4593a'), ('grey', 'Grey', '#a0988c'), ('oak', 'Oak', '#c79a5b'), ('white', 'White', '#ece8e1')))) + '</div>'
             '<form class="arcs" id="arcs" hidden><h2 id="arcTitle">Convert arcs to muddle?</h2><p class="hint" id="arcWhy"></p>'
             '<label class="field"><span>Distance from the true curve <output id="arcTolOut" for="arcTol"></output></span>'
             '<input type="range" id="arcTol" min="0.002" max="0.1" step="0.002" value="0.006"></label>'
             '<label class="field"><span>Longest move <output id="arcLenOut" for="arcLen"></output></span>'
             '<input type="range" id="arcLen" min="0.2" max="5" step="0.05" value="5"></label>'
             '<p class="msg" id="arcStat" role="status"></p>'
             '<p class="hint">%s</p>'
             '<div class="row"><button class="btn primary" type="submit" id="arcGo">Convert and muddle</button>'
             '<button class="btn" type="button" id="arcCancel">Cancel</button></div></form>'
             '<input type="file" id="fOpen" accept=".gcode,.gco,.g,text/plain" hidden></div>'
             '<div class="under">'
             '<input type="range" id="lay" class="needs-file" min="1" max="1" step="1" value="1" aria-label="Layers shown" disabled><output id="layOut" for="lay"></output></div>'
             ) % (glue('Drop a sliced G-code file here.'), glue('Shorter moves make a messier muddle at the same jitter, and it uses more plastic. Your file stays as it is.'))
    return ('<div class="wrap"><section class="bench-head"><p class="crumbs"><a href="/tools/">Digital Tools</a></p><h1>G&#8209;code muddler</h1><p>%s</p></section>'
            '<section class="bench"><div>%s</div><div class="panel">%s</div></section></div>') % (
        glue('Shifts the coordinates of a sliced print and jitters their order, layer by layer. Takes G\u2011code from Orca, Bambu Studio, PrusaSlicer, Cura, and most other slicers; the muddled file prints on the same machine. The comprehensive tool I built also takes progressive moves with several points.'),
        stage, panel)


def laser():
    """the laser calibration bench: the coupon on the left, the test and its settings on the right"""
    n = lambda i, lab, v, mn, mx, st: ('<div class="field"><label class="lab" for="%s">%s</label><input type="number" id="%s" value="%s" min="%s" max="%s" step="%s"></div>'
                                       % (i, lab, i, v, mn, mx, st))
    axis = lambda k, lab, unit: ('<div class="axis" id="%sBox"><p class="lab">%s</p><div class="grid3">%s%s%s</div>'
                                 '<div class="field exact"><input type="text" id="%sList" inputmode="decimal" spellcheck="false" aria-label="Exact values, %s" title="Exact values, %s: type your own, separated by commas"></div></div>') % (
        k, lab, n(k + 'From', 'From, ' + unit, '', 0.1, 1000, 'any'), n(k + 'To', 'To, ' + unit, '', 0.1, 1000, 'any'), n(k + 'Steps', 'Steps', 5, 2, 12, 1), k, unit, unit)
    trio = lambda k, lab: '<p class="lab">%s</p><div class="grid3">%s%s%s</div>' % (lab, n(k + 'Speed', 'Speed, mm/s', '', 0.1, 1000, 'any'),
                                                                                  n(k + 'Min', 'Min, %', '', 0, 100, 'any'), n(k + 'Max', 'Max, %', '', 0, 100, 'any'))
    groups = []
    for t in ['Cut', 'Score and fold', 'Engrave', 'Fit and machine']:
        groups.append('<optgroup label="%s">%s</optgroup>' % (t, ''.join('<option value="%s">%s</option>' % (k, html.escape(nm)) for k, g, nm in LASER_TESTS if g == t)))
    panel = ('<div class="col"><span class="tape r">Test</span>'
             + '<div class="field"><label class="lab" for="lTest">Material and test</label><select id="lTest">%s</select></div>' % ''.join(groups)
             + '<div id="gridBox">' + axis('pw', 'Power, one row each', '%') + axis('sp', 'Speed, one column each', 'mm/s')
             + '<label class="tick"><input type="checkbox" id="lConst"> <span>Min power = max, so corners cut fully</span></label>'
             + '<p class="hint" id="cellHint"></p></div>'
             + '<div id="kerfBox" hidden>' + n('kT', 'Sheet thickness, mm', 3, 1, 20, 'any') + trio('kc', 'Cut setting, from your grid') + '</div>'
             + '<div id="scanBox" hidden><div class="field"><label class="lab" for="scList">Speeds, mm/s, one row each</label><input type="text" id="scList" inputmode="decimal" spellcheck="false"></div>'
             + n('scPower', 'Power, %', 20, 1, 100, 'any') + '</div>'
             + '<div id="orientBox" hidden><p class="hint">%s</p></div>' % glue('A 70 × 34mm card with TOP F and an arrow to the right, at very low power. Run it once on scrap: if the F reads backwards or upside down, the machine mirrors this file.')
             + '</div><div class="col"><span class="tape">Details</span>'
             + '<div id="labelBox">' + trio('lb', 'Labels, a light score, run first') + '</div>'
             + '<div id="frameBox"><label class="tick"><input type="checkbox" id="lFrame" checked> <span>Frame: cut the coupon free, last</span></label>'
             + '<div id="frameSet">' + trio('fr', '') + '</div></div>'
             + '<div class="field" id="titleBox"><label class="lab" for="lTitle">Title on the coupon</label><input type="text" id="lTitle" maxlength="60" spellcheck="false"></div>'
             + '<div class="field" id="subBox"><label class="lab" for="lSub">Second line</label><input type="text" id="lSub" maxlength="60" spellcheck="false" value="RUIDA 150W  BEZALEL"></div>'
             + '<button class="btn small" type="button" id="bReset">Reset this test</button>'
             + '</div><div class="col save"><div class="rule"></div><span class="tape r">Save</span>'
             + '<p class="msg" id="msg" role="status" hidden></p>'
             + '<div class="saves"><button class="btn primary" type="button" id="sRld">RDWorks .rld</button><button class="btn primary" type="button" id="sRd">Ruida .rd</button>'
               '<button class="btn primary" type="button" id="sLb">LightBurn</button></div>'
               '<div class="row more" id="moreRow"><button class="btn" type="button" id="sSvg">SVG</button><button class="btn" type="button" id="sDxf">DXF</button>'
               '<button class="btn" type="button" id="sCsv">Settings .csv</button></div>'
             + '<p class="hint" id="rdNote"></p><p class="hint">%s</p>' % glue('The RDWorks and Ruida files match RDWorks’ own bytes, but the Ruida jobs have not run on a machine yet, and one generated project cut mirrored top to bottom. Run the orientation check on scrap first.')
             + '<details class="ruida"><summary>Ruida options</summary>'
               '<div class="field"><label class="lab" for="lTpl">RDWorks machine file</label><select id="lTpl"><option value="lab">Bezalel’s 150W, 1300 × 900mm bed</option>'
               '<option value="own">My own RDWorks files…</option></select></div>'
               '<div id="ownTpl" hidden><p class="hint">%s</p><div class="grid2"><div class="field"><label class="lab" for="fEmpty">Empty project</label><input type="file" id="fEmpty" accept=".rld"></div>'
               '<div class="field"><label class="lab" for="fRect">One rectangle</label><input type="file" id="fRect" accept=".rld"></div></div></div>'
               '<label class="tick"><input type="checkbox" id="lFlip"> <span>Flip the .rld top to bottom</span></label></details>' % glue('Save two files from your RDWorks: an empty project, and one rectangle on the default layer. They set your bed and layer colours.')
             + '<p class="private" id="private">%s</p></div>' % glue('The files are made in your browser. Nothing is uploaded.'))
    stage = ('<div class="stage" id="stage"><div class="sheet" id="sheet" aria-label="The test coupon, each layer in its own colour"></div>'
             '<p class="readout" id="readout"><span class="dot"></span><span id="readText">READY</span></p>'
             '</div>'
             '<div class="under" id="under"></div>')
    return ('<div class="wrap"><section class="bench-head"><p class="crumbs"><a href="/tools/">Digital Tools</a></p><h1>Laser calibration</h1><p>%s</p></section>'
            '<section class="bench laser"><div>%s</div><div class="panel">%s</div></section></div>') % (
        glue('Test coupons for a CO2 laser: a grid of powers and speeds for one material, a kerf and fit comb, and a scan offset test. Each square is its own layer with its setting already in the file, for RDWorks, a Ruida controller, LightBurn, or anything that reads SVG or DXF.'),
        stage, panel)


LASER_TESTS = [('cut-thin', 'Cut', 'Paper, textile, veneer, up to 1mm'), ('cut-paper', 'Cut', 'Paper and card, 120–250gsm'),
               ('cut-cardboard', 'Cut', 'Cardboard, greyboard, 1–4mm'), ('cut-wood-thin', 'Cut', 'Plywood, MDF, solid wood, 3–5mm'),
               ('cut-wood-thick', 'Cut', 'Plywood 6–8mm, solid wood 6–10mm'), ('cut-acrylic-thin', 'Cut', 'Cast acrylic, 3–5mm'),
               ('cut-acrylic-thick', 'Cut', 'Cast acrylic, 6–8mm'), ('score-paper', 'Score and fold', 'Paper and card, 120–250gsm'),
               ('engrave-wood', 'Engrave', 'Wood, plywood, acrylic, cardboard'), ('engrave-thin', 'Engrave', 'Paper, textile, veneer'),
               ('engrave-paper', 'Engrave', 'Paper and card, 120–250gsm'), ('kerf', 'Fit and machine', 'Kerf and fit comb'),
               ('scan', 'Fit and machine', 'Scan offset (bidirectional engraving)'), ('orient', 'Fit and machine', 'Orientation check')]


def shell(title, desc, body, head='', script=''):
    h = open(os.path.join(REPO, 'documents', 'index.html'), encoding='utf-8').read()
    h = re.sub(r'<title>.*?</title>', lambda m: '<title>%s</title>' % html.escape(title), h, count=1)
    h = re.sub(r'<meta name="description" content="[^"]*">', lambda m: '<meta name="description" content="%s">' % html.escape(desc), h, count=1)
    h = h.replace('<a href="/documents/" aria-current="page">Documents</a>', '<a href="/documents/">Documents</a>')
    h = h.replace(LINK_CUR, LINK).replace(LINK, '')                      # then put the link back as the current page
    h = h.replace(NAV_AFTER, NAV_AFTER + LINK_CUR, 1)
    h = re.sub(r'<main>[\s\S]*?</main>', lambda m: '<main>\n%s\n</main>' % body, h, count=1)
    h = h.replace('</style>', CSS + '</style>' + head, 1)
    return h.replace('</body>', script + '</body>', 1)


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
    if '--engine' in sys.argv:                                           # the muddler's engine, as the U1 viewer has it now
        v = open(sys.argv[sys.argv.index('--engine') + 1], encoding='utf-8').read()
        src = re.search(r'<script type="text/plain" id="muddle-src">\n([\s\S]*?)\n</script>', v).group(1)
        open(os.path.join(REPO, 'tools', 'muddler', 'muddle-engine.js'), 'w', encoding='utf-8').write(
            '/* The G-code muddler\'s engine, copied unchanged from the U1 viewer (index.html, the #muddle-src block).\n'
            '   Do not edit it here: copy it again with _tools/site2_tools.py <repo> --engine <the viewer\'s index.html>. */\n' + src + '\n')
    os.makedirs(os.path.join(REPO, 'tools', 'muddler'), exist_ok=True)
    open(os.path.join(REPO, 'tools', 'muddler', 'index.html'), 'w', encoding='utf-8').write(
        shell('G-code muddler — Digital Tools — Yarden Amir', 'Muddle a sliced 3D print in the browser: shift its coordinates and jitter their order, then save the G-code.',
              muddler(), '\n<link rel="stylesheet" href="bench.css?v=30">', '<script src="bench.js?v=30"></script>\n'))
    os.makedirs(os.path.join(REPO, 'tools', 'laser-calibration'), exist_ok=True)
    open(os.path.join(REPO, 'tools', 'laser-calibration', 'index.html'), 'w', encoding='utf-8').write(
        shell('Laser calibration — Digital Tools — Yarden Amir', 'Make laser cutter test coupons in the browser: power and speed grids per material, kerf and fit, scan offset, as RDWorks, Ruida, LightBurn, SVG, or DXF.',
              laser(), '\n<link rel="stylesheet" href="/tools/muddler/bench.css?v=30">\n<link rel="stylesheet" href="/tools/share.css?v=1">\n<link rel="stylesheet" href="laser.css?v=1">',
              '<script src="laser-engine.js?v=1"></script>\n<script src="/tools/share.js?v=1"></script>\n<script src="laser.js?v=1"></script>\n'))
    print('tools/index.html written; Digital Tools added to the nav of', n, 'pages')
