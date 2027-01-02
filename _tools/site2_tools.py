#!/usr/bin/env python3
"""Website 2.0: the Digital Tools section, /tools/, where Yarden's scripts run in the browser.

It works on the repo itself, after site2_deploy.py: the page shell (head, styles, header, footer, scripts) is taken
from the repo's own Research page, so the tools pages always wear the site's current skin, and the Digital Tools
link is added to the main nav of every English page that does not have it yet. Running it twice changes nothing.

TOOLS below is the list. A tool with a `page` gets "Open the tool"; one without is shown as being built.

The muddler's page, /tools/muddler/, and the weaving encoder's, /tools/weaving-encoder/, are written here too. Its bench (bench.css, bench.js, bench-worker.js, slicers.js) is kept by
hand in tools/muddler/; its engine, muddle-engine.js, is the U1 viewer's own, copied unchanged with --engine.
The weaving encoder's bench (weave-engine.js, weave.js, weave.css) is kept by hand in tools/weaving-encoder/; it borrows the muddler's bench.css.
The dovetail encoder's page, /tools/dovetail-encoder/, is written here too; its bench (dove-engine.js, dove-text.js, dove.js, dove-worker.js,
dove.css, and lib/ with Manifold and opentype.js, fonts/ with Rubik, the file's font) is kept by hand in tools/dovetail-encoder/.
The Instagram image button and the credit note that every tool page shares are kept by hand in tools/share.js and tools/share.css.
The feedback link and form, on the tools page and every tool page, are kept by hand in tools/feedback.js and tools/feedback.css.

Usage: site2_tools.py <studioya.github.io checkout> [--engine <the U1 viewer's index.html>]"""
import html, os, re, sys

REPO = sys.argv[1]
NAV_AFTER = '<a href="/research/">Research and Documents</a>'            # the link goes after Research (also when Research is the current page)
NAV_AFTER_CUR = '<a href="/research/" aria-current="page">Research and Documents</a>'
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
         takes='A message', gives='Two halves to print', work=('/work/creative-research/', 'The project'), page=True),
    dict(slug='weaving-encoder', title='Handmade Encoder: weave', img='3f6ac3f4b589a886bd51a7735359b091.jpg', whole=True,
         alt='Render of a weave in pine, the word HANDMADE woven into the pattern',
         line='Weaves a message into warp and weft, then lets every crossing drift slightly off true, to mimic the handmade.',
         takes='A message', gives='A woven pattern', work=('/work/creative-research/', 'The project'), page=True),
    dict(slug='laser-calibration', title='Laser calibration', img='laser-calibration.jpg', alt='Line drawing of a laser test coupon: a grid of squares, each cut at its own power and speed',
         line='Makes test coupons for a laser cutter: a grid of powers and speeds for a material, a kerf and fit comb, and a scan offset test, with every setting already in the file.',
         takes='A material', gives='RDWorks, Ruida, LightBurn, Illustrator, SVG, or DXF', work=('https://github.com/studioya/ruida_tools', 'The code'), page=True),
]

# the only styles the section adds to the site's own: the tools as cards, each a picture of the tool itself under its name
CSS = ('\n/* digital tools */\n'
       '.kit { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 64px 40px; }\n'
       '.kit li { display: flex; flex-direction: column; align-items: flex-start; }\n'
       '.kit .shot { position: relative; display: block; width: 100%; aspect-ratio: 16 / 10; overflow: hidden; border: 1px solid var(--ink); background: #fff; }\n'
       '.kit .shot img { width: 100%; height: 100%; object-fit: cover; object-position: left top; transition: transform .3s; }\n'
       '@media (hover: hover) { .kit .shot:hover img { transform: scale(1.015); } .kit h2 a:hover { text-decoration: underline; } }\n'
       '.kit .shot .credit { left: auto; right: 0; }\n'
       '.kit h2 { margin: 22px 0 8px; font-size: 32px; line-height: 1.1; }\n'
       '.kit h2 a { text-decoration: none; text-underline-offset: 4px; }\n'
       '.kit .line { margin: 0 0 22px; max-width: 560px; }\n'
       '.kit .go { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 24px; margin-top: auto; font: 500 14px/1 var(--mono); }\n'
       '.kit .go .btn { font-size: 15px; }\n'
       '.kit .soon { color: var(--muted); }\n'
       '@media (max-width: 900px) { .kit { grid-template-columns: minmax(0, 1fr); gap: 48px; } .kit h2 { font-size: 28px; margin-top: 16px; } }\n')

# the feedback link and form (tools/feedback.js), on the tools page and on every tool page: add these two to a new tool's shell() call,
# FEEDBACK_JS right after share.js's script tag and before the tool's own
FEEDBACK_CSS = '\n<link rel="stylesheet" href="/tools/feedback.css?v=4">'
FEEDBACK_JS = '<script src="/tools/feedback.js?v=5"></script>\n'   # after share.js and before the tool's own script: it reads what the tool gives share.js


def glue(s):
    """the site's no-orphans rule, as its build does it: the last three words of a line stay together"""
    w = s.split(' ')
    return html.escape(s, quote=False) if len(w) < 4 else html.escape(' '.join(w[:-3]), quote=False) + ' ' + '&nbsp;'.join(html.escape(x, quote=False) for x in w[-3:])


# Each tool's picture on the tools page is the tool itself, interface and all: tools/thumbs/<slug>.jpg (1600 × 1000, its bench
# at a 1440px-wide window, in clay; the weave in two tones, white warp and clay weft, and the dovetail pulled apart so its letter pins and slots show,
# so each message reads). A tool without one keeps the photo in TOOLS.
THUMB_ALT = {
    'muddler': 'The G-code muddler: the muddled bowl in clay beside its settings',
    'weaving-encoder': 'The weaving encoder: HANDMADE floated in clay weft over a white warp, beside its settings',
    'dovetail-encoder': 'The dovetail encoder: a birch joint pulled apart, the HANDMADE pins under the upright and their slots in the base, beside its settings',
    'laser-calibration': 'The laser calibration tool: a cutting coupon of power and speed squares, beside its settings',
}


def index():
    cards = ''
    for t in TOOLS:
        if os.path.exists(os.path.join(REPO, 'tools', 'thumbs', t['slug'] + '.jpg')):
            t = dict(t, img='/tools/thumbs/%s.jpg' % t['slug'], alt=THUMB_ALT.get(t['slug'], t['alt']))
        url = '/tools/%s/' % t['slug'] if t['page'] else t['work'][0]
        img = t['img'] if t['img'].startswith('/') else '/img/' + t['img']
        go = ('<a class="btn primary" href="%s">Open the tool</a>' % url) if t['page'] else '<span class="soon">Being built</span>'
        cards += ('<li><a class="shot" href="%s" tabindex="-1" aria-hidden="true"><img src="%s" alt="%s" loading="lazy" decoding="async">'
                  '<span class="credit">%s</span></a>'
                  '<h2><a href="%s">%s</a></h2><p class="line">%s</p>'
                  '<p class="go">%s<a href="%s">%s</a></p></li>') % (
            url, img, html.escape(t['alt']), 'yardenamir.com' + url if t['page'] else 'Being built',
            url, html.escape(t['title']).replace('-', '&#8209;'), glue(t['line']),
            go, t['work'][0], t['work'][1])
    return ('<div class="wrap"><section class="page-head"><div><span class="tape">Digital Tools</span><h1>Digital Tools</h1></div>'
            '<div class="prose"><p>%s</p></div></section>'
            '<section class="section" style="padding-top:16px"><span class="tape r">01 Tools</span><ul class="kit">%s</ul></section></div>') % (
        glue('My scripts, rebuilt one at a time to run here, in the browser. Each gets its own bench.'), cards)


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


def weaver():
    """the weaving encoder's bench: the woven square on the left, the message and the weave on the right"""
    f = lambda lab, inp, hint='': '<label class="field"><span><span>%s</span> <output id="%sOut" for="%s"></output></span>%s%s</label>' % (
        lab, inp[0], inp[0], '<input type="range" id="%s" min="%s" max="%s" step="%s" value="%s">' % inp, hint)
    # four blocks in a two-by-two grid on a desktop (Message beside Weave, Details beside Result); one column on phones
    lat = (('Archivo Black', '400'), ('Rubik Mono One', '400'), ('Bungee', '400'), ('Tiny5', '400'), ('Kode Mono', '400,700'))
    heb = (('Noto Sans Hebrew', '400,900'), ('Heebo', '400,900'), ('Miriam Libre', '400,700'), ('Suez One', '400'), ('Fredoka', '400,700'))
    opt = lambda fs: ''.join('<option value="%s" data-w="%s">%s</option>' % (n, w, n) for n, w in fs)
    panel = ('<div class="col c-msg"><span class="tape r">Message</span>'
             + '<div class="field"><span class="lab" id="w_modeLab">Weave in</span><div class="modes" id="w_modes" role="radiogroup" aria-labelledby="w_modeLab">'
               '<button type="button" role="radio" aria-checked="true" data-m="words" title="Words" aria-label="Words">TXT</button>'
               '<button type="button" role="radio" aria-checked="false" data-m="picture" title="A picture: SVG, PNG, or JPG" aria-label="A picture: SVG, PNG, or JPG">'
               '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="butt" stroke-linejoin="miter" aria-hidden="true">'
               '<path d="M3 5h18v14H3z"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="16" cy="9" r="1.8"/></svg></button></div>'
               '<input type="hidden" id="w_mode" value="words"></div>'
             + '<div class="msgboxes"><div id="w_wordsBox">'
             + '<div class="field"><label class="lab" for="w_font">Font</label><select id="w_font">'
               '<optgroup label="Latin">' + opt(lat) + '</optgroup><optgroup label="Hebrew">' + opt(heb) + '</optgroup>'
               '<optgroup label="From the Grasshopper file"><option value="Rubik" data-w="400,700">Rubik</option></optgroup>'
               '<optgroup label="Yours" id="w_fontsOwn" hidden></optgroup><option value="__upload" data-w="400">Upload a font…</option></select>'
               '<input type="file" id="w_fontFile" class="vh" accept=".ttf,.otf,.woff,.woff2" tabindex="-1" aria-label="Upload a font file"></div>'
             + '<label class="field"><span>Words to weave in</span><input type="text" id="w_text" maxlength="24" value="HANDMADE" spellcheck="false" autocomplete="off"></label>'
             + '<div class="grid2 sliders">' + f('Height', ('w_size', 10, 120, 1, 44)) + f('Spacing', ('w_track', -8, 20, 0.5, 0)) + '</div></div>'
             + '<div id="w_picBox" hidden>'
             + '<div class="field"><span class="lab">Picture</span><div class="picrow"><canvas id="w_thumb" width="128" height="128" aria-label="The picture as the weave reads it"></canvas>'
               '<div><div class="picbtns"><label class="btn small file">Choose a file<input type="file" id="w_picFile" class="vh" accept=".svg,.png,.jpg,.jpeg,.webp,image/svg+xml,image/png,image/jpeg,image/webp"></label>'
               '<button class="btn small invert" type="button" id="w_inv" aria-pressed="false" title="Swap black and white" aria-label="Swap black and white">'
               '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="M10 2.5a7.5 7.5 0 0 1 0 15z" fill="currentColor" stroke="none"/></svg>Invert</button></div>'
               '<p class="picname" id="w_picName">SVG, PNG, or JPG</p></div></div>'
               '<p class="hint">%s</p></div>' % glue('Dark parts weave in. Colours are turned to black and white at the cut-off, and the square shows how the weave reads it.')
             + '<div class="grid2 sliders">' + f('Size', ('w_psize', 20, 600, 5, 160), '<p class="hint">%s</p>' % glue('Filled shapes work best: a line thinner than one strand falls between the crossings and disappears.'))
             + f('Cut-off', ('w_cut', 5, 95, 1, 50), '<p class="hint">%s</p>' % glue('How dark a part must be to weave in. It starts where your picture splits best into two tones.')) + '</div></div></div>'
             + f('Turned', ('w_angle', 0, 90, 1, 45)) + '</div>'
             + '<div class="col c-weave"><div class="rule"></div><span class="tape">Weave</span>'
             + f('Size', ('w_L', 100, 600, 10, 320))
             + f('Strand width', ('w_D', 2, 12, 0.5, 4))
             + f('Gap between strands', ('w_gap', 0.5, 6, 0.1, 1.5))
             + f('Strand flatness', ('w_flat', 1, 6, 0.1, 3))
             + f('Over and under', ('w_wave', 0.2, 3, 0.1, 1))
             + '</div>'
             + '<div class="col c-det"><div class="rule"></div><span class="tape">Details</span>'
             + f('Bend', ('w_bump', 0, 10, 0.1, 5.2))
             + f('Randomness', ('w_drift', 0, 1, 0.05, 0), '<p class="hint">%s</p>' % glue('From weave_random.gh: each crossing shifts off true, by up to this much.'))
             + '<div class="field" id="w_seedField" hidden><label class="lab" for="w_seed">Seed</label><div class="row"><input type="number" id="w_seed" min="1" max="99999" step="1" value="2">'
               '<button class="btn small" type="button" id="w_seedNew">New</button></div></div></div>'
             + '<div class="col c-res"><div class="rule"></div><span class="tape r">Result</span>'
             + '<table class="numbers" id="numbers" hidden><tbody></tbody></table>'
             + '<div class="saves"><button class="btn primary" type="button" id="bSave" disabled>Save STL</button>'
               '<button class="btn" type="button" id="bDraft" disabled>Save weaving draft</button><button class="btn" type="button" id="bReset">Reset</button></div>'
             + '<p class="private">%s</p></div>' % glue('The weave is made in your browser. Nothing is uploaded.'))
    stage = ('<div class="stage" id="stage"><canvas id="cv" tabindex="0" aria-label="The weave in 3D. Drag to turn it, right-drag to move it, scroll to zoom, double-click to reset."></canvas>'
             '<p class="readout busy" id="readout"><span class="dot"></span><span id="readText">WEAVING</span></p>'
             '<p class="msg warn" id="msg" role="status" hidden></p>'
             '<button class="hold" type="button" id="bPlain" title="Hold down to see the weave without the message" aria-label="Hold down to see the weave without the message">'
             '<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="butt" aria-hidden="true">'
             '<path d="M3 8h6M12 8h11M3 13h11M17 13h6M3 18h6M12 18h11"/><path d="M10.5 3v3.5M10.5 9.5v7M10.5 19.5V23M15.5 3v7.5M15.5 15.5V23"/></svg></button>'
             '<div class="towhich" id="wWhich" role="radiogroup" aria-label="Colour for">'
             + ''.join('<button type="button" role="radio" aria-checked="%s" data-t="%s"><i aria-hidden="true"></i>%s</button>' % ('true' if k == 'both' else 'false', k, n)
                       for k, n in (('both', 'Both'), ('warp', 'Warp'), ('weft', 'Weft')))
             + '</div>'
             '<div class="shades" id="wColour" role="radiogroup" aria-label="Material">'
             + ''.join('<button type="button" role="radio" aria-checked="%s" data-c="%s" title="%s" aria-label="%s" style="--c:%s"></button>'
                       % ('true' if i == 0 else 'false', k, n, n, c) for i, (k, n, c) in enumerate(
                           (('pine', 'Pine', '#dbb57a'), ('oak', 'Oak', '#c79a5b'), ('clay', 'Clay', '#b4593a'), ('white', 'White', '#ece8e1'))))
             + '<label class="pick" role="radio" aria-checked="false" title="Your own colour"><input type="color" id="wPick" value="#6f9fc8" aria-label="Your own colour"></label></div></div>')
    return ('<div class="wrap"><section class="bench-head"><p class="crumbs"><a href="/tools/">Digital Tools</a></p><h1>Handmade Encoder: weave</h1><p>%s</p></section>'
            '<section class="bench"><div>%s</div><div class="panel">%s</div></section></div>') % (
        glue('Weaves words or a picture into a plain weave: inside them the weft floats over the warp, so the message shows in the cloth. Save it as an STL to mill or print, or as a weaving draft to weave by hand. Rebuilt from my Grasshopper file of 2022.'),
        stage, panel)


def dovetailer():
    """the dovetail encoder's bench: the joint on the left, the message, the boards and the fit on the right"""
    # each slider has a box beside its name for typing an exact value
    unit = {'d_stretch': '\u00d7', 'd_angle': '\u00b0'}
    f = lambda lab, inp, hint='', cls='': ('<div class="field%s"><span><label for="%s">%s</label> <span class="num">'
        '<input type="number" id="%sN" min="%s" max="%s" step="any" value="%s" inputmode="decimal" aria-label="%s, exact value">%s</span></span>%s%s</div>') % (
        (' ' + cls) if cls else '', inp[0], lab, inp[0], inp[1], inp[2], inp[4], lab, unit.get(inp[0], 'mm'),
        '<input type="range" id="%s" min="%s" max="%s" step="%s" value="%s">' % inp, hint)
    # the same fonts as the weaving encoder: Rubik from the file, ten Google Fonts, and one the visitor uploads
    lat = (('Archivo Black', '400'), ('Rubik Mono One', '400'), ('Bungee', '400'), ('Tiny5', '400'), ('Kode Mono', '400,700'))
    heb = (('Noto Sans Hebrew', '400,900'), ('Heebo', '400,900'), ('Miriam Libre', '400,700'), ('Suez One', '400'), ('Fredoka', '400,700'))
    opt = lambda fs: ''.join('<option value="%s" data-w="%s">%s</option>' % (n, w, n) for n, w in fs)
    panel = ('<div class="col c-msg"><span class="tape r">Message</span>'
             + '<div class="grid2 fonts"><div class="field"><label class="lab" for="d_font">Font</label><select id="d_font">'
               '<optgroup label="From the Grasshopper file"><option value="Rubik" data-w="400,700" selected>Rubik</option></optgroup>'
               '<optgroup label="Latin">' + opt(lat) + '</optgroup><optgroup label="Hebrew">' + opt(heb) + '</optgroup>'
               '<optgroup label="Yours" id="d_fontsOwn" hidden></optgroup><option value="__upload" data-w="400">Upload a font…</option></select>'
               '<input type="file" id="d_fontFile" class="vh" accept=".ttf,.otf,.woff,.woff2" tabindex="-1" aria-label="Upload a font file"></div>'
             + '<div class="field"><label class="lab" for="d_weight">Weight</label><select id="d_weight"><option value="heavy">Bold</option>'
               '<option value="light">Regular</option></select></div></div>'
             + '<label class="field"><span>Words to cut in</span><input type="text" id="d_text" maxlength="40" value="HANDMADE" spellcheck="false" autocomplete="off"></label>'
             + '<div class="grid2 sliders">' + f('Size', ('d_size', 2, 20, 0.1, 6.5)) + f('Spacing', ('d_track', -8, 20, 0.1, 1.4)) + '</div>'
             + f('Stretch', ('d_stretch', 0.5, 2.5, 0.05, 1.1), '')
             + f('Rise', ('d_lift', -3, 6, 0.1, 0.8), '<p class="hint">%s</p>' % glue('The letters hang from the upright: their tops must reach above the base.'))
             + '</div>'
             + '<div class="col c-boards"><div class="rule"></div><span class="tape">Boards</span>'
             + f('Length', ('d_L', 40, 300, 0.1, 108.7), '<p class="hint">%s</p>' % glue('As in the file: each board this long, the upright standing on the base\u2019s middle.'))
             + f('Width along the joint', ('d_W', 20, 300, 0.1, 63.7))
             + f('Base thickness', ('d_T1', 4, 40, 0.05, 11.25))
             + f('Upright thickness', ('d_T2', 4, 40, 0.05, 11.25))
             + f('Angle between the boards', ('d_angle', 45, 135, 1, 90))
             + '</div>'
             + '<div class="col c-det"><div class="rule"></div><span class="tape">Fit</span>'
             + f('Clearance', ('d_clear', 0, 0.5, 0.05, 0.1), '<p class="hint">%s</p>' % glue('The holes in the base are this much larger all round, so a print slides together. The file had none.'))
             + '<div class="grid2 fonts"><div class="field"><label class="lab" for="d_nozzle">Nozzle</label><select id="d_nozzle">'
               + ''.join('<option value="%s"%s>%smm</option>' % (n, ' selected' if n == '0.4' else '', n) for n in ('0.2', '0.4', '0.6', '0.8')) + '</select></div>'
               '<div class="field"><label class="lab" for="d_layer">Layer height</label><select id="d_layer"></select>'
               + '<p class="hint">%s</p>' % glue('The joint is drawn as it will print: layer lines on the sides, and the last layer\u2019s lines on top. The printer makes these itself, so the STLs stay smooth.') + '</div></div>'
             + '</div>'
             + '<div class="col c-res"><div class="rule"></div><span class="tape r">Result</span>'
             + '<table class="numbers" id="numbers" hidden><tbody></tbody></table>'
             + '<div class="saves field" id="dSaves"><button class="btn primary" type="button" id="bSave" disabled>Export parts</button>'
               '<button class="btn" type="button" id="bReset">Reset</button>'
             + '<p class="hint">%s</p>' % glue('Two STLs in a zip, each lying as it prints best. The base stands on its far end, so the letter holes open upward with nothing to bridge. The upright lies on its back, so the letters print as their own outlines.') + '</div>'
             + '<p class="private" id="dPrivate">%s</p></div>' % glue('The joint is cut in your browser. Nothing is uploaded.'))
    stage = ('<div class="stage" id="stage"><canvas id="cv" tabindex="0" aria-label="The joint in 3D. Drag to turn it, right-drag to move it, scroll to zoom, double-click to reset."></canvas>'
             '<p class="readout busy" id="readout"><span class="dot"></span><span id="readText">CUTTING</span></p>'
             '<p class="msg warn" id="msg" role="status" hidden></p>'
             '<button class="hold" type="button" id="bApart" title="Hold down to slide the upright out of the base" aria-label="Hold down to slide the upright out of the base">'
             '<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="butt" aria-hidden="true">'
             '<path d="M3 21h11v-5"/><path d="M14 16V4"/><path d="M18 4v17"/><path d="M20 12.5h4.5M22.5 10.5l2 2-2 2"/></svg></button>'
             '<div class="shades" id="dColour" role="radiogroup" aria-label="Colours">'
             + ''.join('<button type="button" role="radio" aria-checked="%s" data-c="%s" title="%s" aria-label="%s" style="--c:%s"></button>'
                       % ('true' if i == 0 else 'false', k, n, n, c) for i, (k, n, c) in enumerate(
                           (('birch', 'Birch', '#f1e9dc'), ('oak', 'Oak', '#c79a5b'), ('white', 'White', '#ffffff'), ('terracotta', 'Terracotta', '#b4593a'))))
             + '<label class="pick" role="radio" aria-checked="false" title="Your own colour"><input type="color" id="dPick" value="#6f9fc8" aria-label="Your own colour"></label>'
             + '</div></div>')
    return ('<div class="wrap"><section class="bench-head"><p class="crumbs"><a href="/tools/">Digital Tools</a></p><h1>Handmade Encoder: dovetail</h1><p>%s</p></section>'
            '<section class="bench"><div>%s</div><div class="panel">%s</div></section></div>') % (
        glue('Cuts a message into a corner joint: the letters hang from the upright board and pass through the end of the base, so the words show in the joint. Save the two halves as STLs to print and slide together. Rebuilt from my Grasshopper file, 004 digital dovetail.'),
        stage, panel)

def laser():
    """the laser calibration bench: the coupon on the left, the test and its settings on the right"""
    n = lambda i, lab, v, mn, mx, st: ('<div class="field" id="%sF"><label class="lab" for="%s">%s</label><input type="number" id="%s" value="%s" min="%s" max="%s" step="%s"></div>'
                                       % (i, i, lab, i, v, mn, mx, st))
    axis = lambda k, lab, unit: ('<div class="axis" id="%sBox"><p class="lab">%s</p><div class="grid3">%s%s%s</div>'
                                 '<div class="field exact"><input type="text" id="%sList" inputmode="decimal" spellcheck="false" aria-label="Exact values, %s" title="Exact values, %s: type your own, separated by commas"></div></div>') % (
        k, lab, n(k + 'From', 'From, ' + unit, '', 0.1, 1000, 'any'), n(k + 'To', 'To, ' + unit, '', 0.1, 1000, 'any'), n(k + 'Steps', 'Steps', 5, 2, 12, 1), k, unit, unit)
    trio = lambda k, lab: '<p class="lab">%s</p><div class="grid3">%s%s%s</div>' % (lab, n(k + 'Speed', 'Speed, mm/s', '', 0.1, 1000, 'any'),
                                                                                  n(k + 'Min', 'Min, %', '', 0, 100, 'any'), n(k + 'Max', 'Max, %', '', 0, 100, 'any'))
    panel = ('<div class="col"><span class="tape r">Test</span>'
             + '<div class="field" id="matField"><label class="lab" for="lMat">Material</label><select id="lMat"></select></div>'
             + '<div class="grid2 pick"><div class="field" id="thickField"><label class="lab" for="lThick" id="thickLab">Thickness</label><select id="lThick"></select></div>'
               '<div class="field" id="purposeField"><label class="lab" for="lPurpose">The test is for</label><select id="lPurpose"></select></div></div>'
             + '<div class="rule"></div><p class="lab sug">Suggested, yours to change</p>'
             + '<div id="gridBox">' + axis('pw', 'Power, one row each', '%') + axis('sp', 'Speed, one column each', 'mm/s')
             + '<label class="tick" id="constTick"><input type="checkbox" id="lConst"> <span>Min power = max power</span></label>'
             + '</div>'
             + '<div id="kerfBox" hidden><div id="kcTrio">' + trio('kc', 'The cut, from your cutting test') + '</div></div>'
             + '<div id="scanBox" hidden><div class="field"><label class="lab" for="scList">Speeds, mm/s, one row each</label><input type="text" id="scList" inputmode="decimal" spellcheck="false"></div>'
             + n('scPower', 'Power, %', 20, 1, 100, 'any') + '</div>'
             + '</div><div class="col"><span class="tape">Details</span>'
             + '<div id="labelBox">' + trio('lb', 'Labels, a light score, run first') + '</div>'
             + '<div id="frameBox"><label class="tick"><input type="checkbox" id="lFrame" checked> <span>Frame: cut the coupon free, last</span></label>'
             + '<div id="frameSet">' + trio('fr', '') + '</div></div>'
             + '<div class="field" id="titleBox"><label class="lab" for="lTitle">Title on the coupon</label><input type="text" id="lTitle" maxlength="60" spellcheck="false"></div>'
             + '<div class="field" id="subBox"><label class="lab" for="lSub">Notes</label><input type="text" id="lSub" maxlength="60" spellcheck="false" value=""></div>'
             + '<button class="btn small" type="button" id="bReset">Back to suggested</button>'
             + '</div><div class="col save"><div class="rule"></div><div class="savehead"><span class="tape r" data-tip="The files are made in your browser. Nothing is uploaded.">Save</span><p class="lab est">%s</p></div>' % glue('The default values are estimates. Try them on scrap first.')
             + '<p class="msg" id="msg" role="status" hidden></p>'
             + '<div class="saves"><button class="btn primary" type="button" id="sRld">RDWorks .rld</button><button class="btn primary" type="button" id="sRd">Ruida .rd</button>'
               '<button class="btn primary" type="button" id="sLb">LightBurn</button></div>'
               '<div class="row more" id="moreRow"><button class="btn" type="button" id="sSvg">SVG</button><button class="btn" type="button" id="sDxf">DXF</button><button class="btn" type="button" id="sAi">Illustrator</button>'
               '<button class="btn" type="button" id="sCsv">Settings</button></div>'
             + '<details class="ruida"><summary>Ruida options</summary>'
               '<div class="field" id="tplField"><label class="lab" for="lTpl">RDWorks machine file</label><select id="lTpl"><option value="lab">150W, 1300 × 900mm bed</option>'
               '<option value="own">My own RDWorks files…</option></select></div>'
               '<div id="ownTpl" hidden data-tip="%s"><div class="grid2"><div class="field"><label class="lab" for="fEmpty">Empty project</label><input type="file" id="fEmpty" accept=".rld"></div>'
               '<div class="field"><label class="lab" for="fRect">One rectangle</label><input type="file" id="fRect" accept=".rld"></div></div></div>'
               '<label class="tick" id="flipTick"><input type="checkbox" id="lFlip"> <span>Flip the .rld top to bottom</span></label></details>' % glue('Save two files from your RDWorks: an empty project, and one rectangle on the default layer. They set your bed and layer colours.')
             + '<p class="private" id="private" hidden></p></div>')
    stage = ('<div class="stage" id="stage"><div class="sheet" id="sheet" aria-label="The test coupon, each layer in its own colour"></div>'
             '<p class="readout" id="readout"><span class="dot"></span><span id="readText">READY</span></p>'
             '</div>'
             '<div class="under" id="under"></div>')
    return ('<div class="wrap"><section class="bench-head"><p class="crumbs"><a href="/tools/">Digital Tools</a></p><h1>Laser calibration</h1><p>%s</p></section>'
            '<section class="bench laser"><div>%s</div><div class="panel">%s</div></section></div>') % (
        glue('Test coupons for a CO2 laser. Choose the material, its thickness, and what the test is for: cutting, etching, or fitting two pieces together. The tool suggests the powers and speeds, and each square is its own layer with its setting already in the file, for RDWorks, a Ruida controller, LightBurn, Illustrator with a Universal laser, or anything that reads SVG or DXF.'),
        stage, panel)



def frame():
    """the Research page, whose frame the tools pages wear; stops the run if it has become a redirect or its menu link was renamed"""
    h = open(os.path.join(REPO, 'research', 'index.html'), encoding='utf-8').read()
    if '<main>' not in h or (NAV_AFTER not in h and NAV_AFTER_CUR not in h):
        sys.exit('site2_tools.py: research/index.html has no <main>, or no "Research and Documents" link in its menu. Nothing was written.')
    return h


def shell(path, title, desc, body, head='', script=''):
    """the Research page's frame around a tools page; path is the page's own address, such as /tools/muddler/"""
    h = frame()
    h = re.sub(r'<title>.*?</title>', lambda m: '<title>%s</title>' % html.escape(title), h, count=1)
    h = re.sub(r'<meta name="description" content="[^"]*">', lambda m: '<meta name="description" content="%s">' % html.escape(desc), h, count=1)
    h = h.replace(NAV_AFTER_CUR, NAV_AFTER)                            # the Research page marks itself as the current one
    h = h.replace(LINK_CUR, LINK).replace(LINK, '')                      # then put the link back as the current page
    h = h.replace(NAV_AFTER, NAV_AFTER + LINK_CUR, 1)
    he = '/he' + path if os.path.exists(os.path.join(REPO, 'he', path.strip('/'), 'index.html')) else '/he/tools/'
    h = re.sub(r'(<a class="lang" href=")[^"]*"', lambda m: m.group(1) + he + '"', h)   # the language button opens this page in Hebrew, not Research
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
    frame()                                                              # checked before anything is written
    n = add_nav()                                                        # first, so the shell below already carries the link
    os.makedirs(os.path.join(REPO, 'tools'), exist_ok=True)
    open(os.path.join(REPO, 'tools', 'index.html'), 'w', encoding='utf-8').write(
        shell('/tools/', 'Digital Tools — Yarden Amir', 'Yarden Amir’s scripts, rebuilt to run in the browser: the G-code muddler, the two Handmade Encoders, and laser calibration coupons.', index(),
              FEEDBACK_CSS, FEEDBACK_JS))
    if '--engine' in sys.argv:                                           # the muddler's engine, as the U1 viewer has it now
        v = open(sys.argv[sys.argv.index('--engine') + 1], encoding='utf-8').read()
        src = re.search(r'<script type="text/plain" id="muddle-src">\n([\s\S]*?)\n</script>', v).group(1)
        open(os.path.join(REPO, 'tools', 'muddler', 'muddle-engine.js'), 'w', encoding='utf-8').write(
            '/* The G-code muddler\'s engine, copied unchanged from the U1 viewer (index.html, the #muddle-src block).\n'
            '   Do not edit it here: copy it again with _tools/site2_tools.py <repo> --engine <the viewer\'s index.html>. */\n' + src + '\n')
    os.makedirs(os.path.join(REPO, 'tools', 'muddler'), exist_ok=True)
    open(os.path.join(REPO, 'tools', 'muddler', 'index.html'), 'w', encoding='utf-8').write(
        shell('/tools/muddler/', 'G-code muddler — Digital Tools — Yarden Amir', 'Muddle a sliced 3D print in the browser: shift its coordinates and jitter their order, then save the G-code.',
              muddler(), '\n<link rel="stylesheet" href="bench.css?v=32">\n<link rel="stylesheet" href="/tools/share.css?v=3">' + FEEDBACK_CSS,
              '<script src="/tools/share.js?v=3"></script>\n' + FEEDBACK_JS + '<script src="bench.js?v=33"></script>\n'))
    os.makedirs(os.path.join(REPO, 'tools', 'weaving-encoder'), exist_ok=True)
    open(os.path.join(REPO, 'tools', 'weaving-encoder', 'index.html'), 'w', encoding='utf-8').write(
        shell('/tools/weaving-encoder/', 'Handmade Encoder: weave — Digital Tools — Yarden Amir', 'Weave a message of your own into a plain weave, in the browser, and save it as an STL or a weaving draft.',
              weaver(), '\n<link href="https://fonts.googleapis.com/css2?family=Archivo+Black&amp;display=swap" rel="stylesheet">'
              '\n<link rel="stylesheet" href="/tools/muddler/bench.css?v=32">\n<link rel="stylesheet" href="weave.css?v=18">\n<link rel="stylesheet" href="/tools/share.css?v=3">' + FEEDBACK_CSS,
              '<script src="weave-engine.js?v=9"></script>\n<script src="/tools/share.js?v=3"></script>\n' + FEEDBACK_JS + '<script src="weave.js?v=24"></script>\n'))
    os.makedirs(os.path.join(REPO, 'tools', 'dovetail-encoder'), exist_ok=True)
    open(os.path.join(REPO, 'tools', 'dovetail-encoder', 'index.html'), 'w', encoding='utf-8').write(
        shell('/tools/dovetail-encoder/', 'Handmade Encoder: dovetail — Digital Tools — Yarden Amir', 'Cut a message of your own into a dovetail joint, in the browser, and save the two halves as STLs to 3D print.',
              dovetailer(), '\n<link rel="stylesheet" href="/tools/muddler/bench.css?v=32">\n<link rel="stylesheet" href="dove.css?v=11">\n<link rel="stylesheet" href="/tools/share.css?v=3">' + FEEDBACK_CSS,
              '<script src="/tools/share.js?v=3"></script>\n' + FEEDBACK_JS + '<script type="module" src="dove.js?v=19"></script>\n'))
    os.makedirs(os.path.join(REPO, 'tools', 'laser-calibration'), exist_ok=True)
    open(os.path.join(REPO, 'tools', 'laser-calibration', 'index.html'), 'w', encoding='utf-8').write(
        shell('/tools/laser-calibration/', 'Laser calibration — Digital Tools — Yarden Amir', 'Make laser cutter test coupons in the browser: power and speed grids per material, kerf and fit, scan offset, as RDWorks, Ruida, LightBurn, SVG, or DXF.',
              laser(), '\n<link rel="stylesheet" href="/tools/muddler/bench.css?v=32">\n<link rel="stylesheet" href="/tools/share.css?v=3">\n<link rel="stylesheet" href="laser.css?v=5">' + FEEDBACK_CSS,
              '<script src="laser-engine.js?v=7"></script>\n<script src="/tools/share.js?v=3"></script>\n' + FEEDBACK_JS + '<script src="laser.js?v=8"></script>\n'))
    print('tools/index.html written; Digital Tools added to the nav of', n, 'pages')
