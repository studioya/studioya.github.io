#!/usr/bin/env python3
"""Website 2.0: the Digital Tools section, /tools/, where Yarden's scripts run in the browser.

It works on the repo itself, after site2_deploy.py: the page shell (head, styles, header, footer, scripts) is taken
from the repo's own Documents page, so the tools pages always wear the site's current skin, and the Digital Tools
link is added to the main nav of every English page that does not have it yet. Running it twice changes nothing.

TOOLS below is the list. A tool with a `page` gets "Open the tool"; one without is shown as being built.

The muddler's page, /tools/muddler/, and the weaving encoder's, /tools/weaving-encoder/, are written here too. Its bench (bench.css, bench.js, bench-worker.js, slicers.js) is kept by
hand in tools/muddler/; its engine, muddle-engine.js, is the U1 viewer's own, copied unchanged with --engine.
The weaving encoder's bench (weave-engine.js, weave.js, weave.css) is kept by hand in tools/weaving-encoder/; it borrows the muddler's bench.css.
The dovetail encoder's page, /tools/dovetail-encoder/, is written here too; its bench (dove-engine.js, dove-text.js, dove.js, dove-worker.js,
dove.css, and lib/ with Manifold and opentype.js, fonts/ with its fonts) is kept by hand in tools/dovetail-encoder/.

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
         takes='A message', gives='Two halves to print', work=('/work/creative-research/', 'The project'), page=True),
    dict(slug='weaving-encoder', title='Handmade Encoder: weave', img='3f6ac3f4b589a886bd51a7735359b091.jpg', whole=True,
         alt='Render of a weave in pine, the word HANDMADE woven into the pattern',
         line='Weaves a message into warp and weft, then lets every crossing drift slightly off true, to mimic the handmade.',
         takes='A message', gives='A woven pattern', work=('/work/creative-research/', 'The project'), page=True),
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


# the weaving encoder's fonts: free Google Fonts, loaded only when chosen. Each with its regular and its heaviest weight.
WEAVE_FONTS = (('Hebrew and Latin', (('Rubik', '400,700'), ('Heebo', '400,800'), ('Secular One', '400'), ('Suez One', '400'),
                                     ('Frank Ruhl Libre', '400,700'), ('Karantina', '400,700'), ('Amatic SC', '400,700'))),
               ('Latin only', (('Anton', '400'), ('Archivo Black', '400'), ('Abril Fatface', '400'), ('Roboto Slab', '400,700'),
                               ('Space Mono', '400,700'), ('Pacifico', '400'))))


def weaver():
    """the weaving encoder's bench: the woven square on the left, the message and the weave on the right"""
    f = lambda lab, inp, hint='': '<label class="field"><span><span>%s</span> <output id="%sOut" for="%s"></output></span>%s%s</label>' % (
        lab, inp[0], inp[0], '<input type="range" id="%s" min="%s" max="%s" step="%s" value="%s">' % inp, hint)
    # four blocks in a two-by-two grid on a desktop (Message beside Weave, Details beside Result); one column on phones
    panel = ('<div class="col c-msg"><span class="tape r">Message</span>'
             + '<div class="grid2 fonts"><div class="field"><label class="lab" for="w_font">Font</label><select id="w_font">%s</select></div>' % ''.join(
                 '<optgroup label="%s">%s</optgroup>' % (g, ''.join('<option value="%s" data-w="%s"%s>%s%s</option>' % (
                     n, w, ' selected' if n == 'Rubik' else '', n, ' (file)' if n == 'Rubik' else '') for n, w in fs)) for g, fs in WEAVE_FONTS)
             + '<div class="field"><label class="lab" for="w_weight">Weight</label><select id="w_weight"><option value="heavy">Bold</option>'
               '<option value="light">Regular</option></select></div></div>'
             + '<label class="field"><span>Words to weave in</span><input type="text" id="w_text" maxlength="24" value="HANDMADE" spellcheck="false" autocomplete="off"></label>'
             + f('Letter height', ('w_size', 10, 120, 1, 44))
             + f('Turned', ('w_angle', 0, 90, 1, 45))
             + '<label class="tick"><input type="checkbox" id="w_float" checked> <span>Letters float, not the ground</span></label></div>'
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
             + '<p class="msg" id="msg" role="status" hidden></p>'
             + '<table class="numbers" id="numbers" hidden><tbody></tbody></table>'
             + '<div class="saves"><button class="btn primary" type="button" id="bSave" disabled>Save STL</button>'
               '<button class="btn" type="button" id="bDraft" disabled>Save weaving draft</button><button class="btn" type="button" id="bReset">Reset</button></div>'
             + '<p class="private">%s</p></div>' % glue('The weave is made in your browser. Nothing is uploaded.'))
    stage = ('<div class="stage" id="stage"><canvas id="cv" tabindex="0" aria-label="The weave in 3D. Drag to turn it, right-drag to move it, scroll to zoom, double-click to reset."></canvas>'
             '<p class="readout busy" id="readout"><span class="dot"></span><span id="readText">WEAVING</span></p>'
             '<button class="hold" type="button" id="bPlain" title="Hold down to see the weave without the message" aria-label="Hold down to see the weave without the message">'
             '<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="butt" aria-hidden="true">'
             '<path d="M3 8h6M12 8h11M3 13h11M17 13h6M3 18h6M12 18h11"/><path d="M10.5 3v3.5M10.5 9.5v7M10.5 19.5V23M15.5 3v7.5M15.5 15.5V23"/></svg></button>'
             '<div class="shades" id="wColour" role="radiogroup" aria-label="Material">'
             + ''.join('<button type="button" role="radio" aria-checked="%s" data-c="%s" title="%s" aria-label="%s" style="--c:%s"></button>'
                       % ('true' if i == 0 else 'false', k, n, n, c) for i, (k, n, c) in enumerate(
                           (('pine', 'Pine', '#dbb57a'), ('oak', 'Oak', '#c79a5b'), ('clay', 'Clay', '#b4593a'), ('white', 'White', '#ece8e1'))))
             + '<label class="pick" role="radio" aria-checked="false" title="Your own colour"><input type="color" id="wPick" value="#6f9fc8" aria-label="Your own colour"></label></div></div>')
    return ('<div class="wrap"><section class="bench-head"><p class="crumbs"><a href="/tools/">Digital Tools</a></p><h1>Handmade Encoder: weave</h1><p>%s</p></section>'
            '<section class="bench"><div>%s</div><div class="panel">%s</div></section></div>') % (
        glue('Weaves a message into a plain weave: inside the letters the weft floats over the warp, so the words show in the cloth. Save it as an STL to mill or print, or as a weaving draft to weave by hand. Rebuilt from my Grasshopper file of 2022.'),
        stage, panel)


# the dovetail encoder's fonts: the same free Google Fonts as the weave's, kept on this site (tools/dovetail-encoder/fonts/,
# one file a weight) because the joint is cut from the letters' outlines. Each: its file name and its weights.
DOVE_FONTS = (('Hebrew and Latin', (('Rubik', 'rubik', '400,700'), ('Heebo', 'heebo', '400,800'), ('Secular One', 'secular-one', '400'),
                                    ('Suez One', 'suez-one', '400'), ('Frank Ruhl Libre', 'frank-ruhl-libre', '400,700'),
                                    ('Karantina', 'karantina', '400,700'), ('Amatic SC', 'amatic-sc', '400,700'))),
              ('Latin only', (('Anton', 'anton', '400'), ('Archivo Black', 'archivo-black', '400'), ('Abril Fatface', 'abril-fatface', '400'),
                              ('Roboto Slab', 'roboto-slab', '400,700'), ('Space Mono', 'space-mono', '400,700'), ('Pacifico', 'pacifico', '400'))))


def dovetailer():
    """the dovetail encoder's bench: the joint on the left, the message, the boards and the fit on the right"""
    f = lambda lab, inp, hint='', cls='': '<label class="field%s"><span><span>%s</span> <output id="%sOut" for="%s"></output></span>%s%s</label>' % (
        (' ' + cls) if cls else '', lab, inp[0], inp[0], '<input type="range" id="%s" min="%s" max="%s" step="%s" value="%s">' % inp, hint)
    panel = ('<div class="col c-msg"><span class="tape r">Joint</span>'
             + '<div class="field"><label class="lab" for="d_mode">Cut as</label><select id="d_mode"><option value="text" selected>Letters</option>'
               '<option value="tails">Tails</option></select></div>'
             + '<div class="grid2 fonts for-text"><div class="field"><label class="lab" for="d_font">Font</label><select id="d_font">%s</select></div>' % ''.join(
                 '<optgroup label="%s">%s</optgroup>' % (g, ''.join('<option value="%s" data-w="%s"%s>%s%s</option>' % (
                     k, w, ' selected' if k == 'rubik' else '', n, ' (file)' if k == 'rubik' else '') for n, k, w in fs)) for g, fs in DOVE_FONTS)
             + '<div class="field"><label class="lab" for="d_weight">Weight</label><select id="d_weight"><option value="heavy">Bold</option>'
               '<option value="light">Regular</option></select></div></div>'
             + '<label class="field for-text"><span>Words to cut in</span><input type="text" id="d_text" maxlength="40" value="HANDMADE" spellcheck="false" autocomplete="off"></label>'
             + f('Letter size', ('d_size', 2, 20, 0.1, 6.5), '', 'for-text')
             + f('Spacing between letters', ('d_track', 0, 8, 0.1, 1.4), '', 'for-text')
             + f('Stretched up', ('d_stretch', 0.5, 2.5, 0.05, 1.1), '', 'for-text')
             + f('Raised into the upright', ('d_lift', -3, 6, 0.1, 0.8), '<p class="hint">%s</p>' % glue('The letters hang from the upright: their tops must reach above the base.'), 'for-text')
             + f('Tails', ('d_tails', 1, 10, 1, 2), '', 'for-tails')
             + f('Width at the bottom', ('d_bottom', 0.1, 0.9, 0.01, 0.43), '', 'for-tails')
             + f('Width at the top', ('d_top', 0.1, 0.9, 0.01, 0.377), '', 'for-tails')
             + f('Left curve', ('d_curveL', -10, 10, 0.1, 6.8), '', 'for-tails')
             + f('Right curve', ('d_curveR', -10, 10, 0.1, -10), '', 'for-tails')
             + f('Blind from below', ('d_blind', 0, 10, 0.1, 0), '', 'for-tails')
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
             + '</div>'
             + '<div class="col c-res"><div class="rule"></div><span class="tape r">Result</span>'
             + '<p class="msg" id="msg" role="status" hidden></p>'
             + '<table class="numbers" id="numbers" hidden><tbody></tbody></table>'
             + '<div class="saves"><button class="btn primary" type="button" id="bSave" disabled>Save both halves</button>'
               '<button class="btn" type="button" id="bBase" disabled>Base only</button><button class="btn" type="button" id="bUp" disabled>Upright only</button>'
               '<button class="btn" type="button" id="bReset">Reset</button></div>'
             + '<p class="hint">%s</p>' % glue('Two STLs in a zip. The upright is laid on its face, so the letters print on the bed.')
             + '<p class="private">%s</p></div>' % glue('The joint is cut in your browser. Nothing is uploaded.'))
    stage = ('<div class="stage" id="stage"><canvas id="cv" tabindex="0" aria-label="The joint in 3D. Drag to turn it, right-drag to move it, scroll to zoom, double-click to reset."></canvas>'
             '<p class="readout busy" id="readout"><span class="dot"></span><span id="readText">CUTTING</span></p>'
             '<button class="hold" type="button" id="bApart" title="Hold down to slide the upright out of the base" aria-label="Hold down to slide the upright out of the base">'
             '<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="butt" aria-hidden="true">'
             '<path d="M3 21h11v-5"/><path d="M14 16V4"/><path d="M18 4v17"/><path d="M20 12.5h4.5M22.5 10.5l2 2-2 2"/></svg></button>'
             '<div class="shades" id="dColour" role="radiogroup" aria-label="Colours">'
             + ''.join('<button type="button" role="radio" aria-checked="%s" data-c="%s" title="%s" aria-label="%s" style="--c:%s;--d:%s"></button>'
                       % ('true' if i == 0 else 'false', k, n, n, c, d) for i, (k, n, c, d) in enumerate(
                           (('photo', 'White on red, as printed', '#ede8e1', '#cc3826'), ('render', 'Blue on green, as rendered', '#5c80bf', '#63b35c'),
                            ('wood', 'Pine on walnut', '#dbb57a', '#6b4a33'), ('clay', 'Clay on white', '#b4593a', '#ede8e1'))))
             + '</div></div>')
    return ('<div class="wrap"><section class="bench-head"><p class="crumbs"><a href="/tools/">Digital Tools</a></p><h1>Handmade Encoder: dovetail</h1><p>%s</p></section>'
            '<section class="bench"><div>%s</div><div class="panel">%s</div></section></div>') % (
        glue('Cuts a message into a corner joint: the letters hang from the upright board and pass through the end of the base, so the words show in the joint. Save the two halves as STLs to print and slide together. Rebuilt from my Grasshopper file, 004 digital dovetail.'),
        stage, panel)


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
    os.makedirs(os.path.join(REPO, 'tools', 'weaving-encoder'), exist_ok=True)
    open(os.path.join(REPO, 'tools', 'weaving-encoder', 'index.html'), 'w', encoding='utf-8').write(
        shell('Handmade Encoder: weave — Digital Tools — Yarden Amir', 'Weave a message of your own into a plain weave, in the browser, and save it as an STL or a weaving draft.',
              weaver(), '\n<link href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;700&amp;display=swap" rel="stylesheet">'
              '\n<link rel="stylesheet" href="/tools/muddler/bench.css?v=30">\n<link rel="stylesheet" href="weave.css?v=9">',
              '<script src="weave-engine.js?v=7"></script>\n<script src="weave.js?v=11"></script>\n'))
    os.makedirs(os.path.join(REPO, 'tools', 'dovetail-encoder'), exist_ok=True)
    open(os.path.join(REPO, 'tools', 'dovetail-encoder', 'index.html'), 'w', encoding='utf-8').write(
        shell('Handmade Encoder: dovetail — Digital Tools — Yarden Amir', 'Cut a message of your own into a dovetail joint, in the browser, and save the two halves as STLs to 3D print.',
              dovetailer(), '\n<link rel="stylesheet" href="/tools/muddler/bench.css?v=30">\n<link rel="stylesheet" href="dove.css?v=1">',
              '<script type="module" src="dove.js?v=1"></script>\n'))
    print('tools/index.html written; Digital Tools added to the nav of', n, 'pages')
