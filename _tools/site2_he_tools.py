#!/usr/bin/env python3
"""Website 2.0: the Hebrew page of a Digital Tools tool, at /he/tools/<tool>/.

Only the page's head is Hebrew: the crumb, the title, and the description under it (and the browser title and the
page description). The tool itself stays in English, in the same left-to-right layout as /tools/<tool>/, and runs from
that folder's own files, so whatever the Digital Tools session changes in the tool reaches the Hebrew page too.
The site's frame (nav, footer, fonts, the phone preview) comes from site2_he.py, as on every Hebrew page.

The section's own page, /he/tools/, is the English one in Hebrew, every string of it from he_strings.py.

Usage: site2_he_tools.py <repo folder>     (run after the Hebrew site is in <repo>/he; writes <repo>/he/tools/...)"""
import html, os, re, subprocess, sys, tempfile

REPO = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
B = lambda t: '<bdi dir="ltr" style="white-space: nowrap">%s</bdi>' % t   # a Latin run kept whole inside Hebrew

# Hebrew for each tool's head, through yarden-hebrew-humanizer (December 2026)
TOOLS = {
    'muddler': dict(
        title='מבלבל G‑code — כלים דיגיטליים — ירדן עמיר',
        desc='בלבלו בדפדפן הדפסת תלת־ממד אחרי סלייסינג: הזיזו את הקואורדינטות שלה, ערבבו מעט את הסדר שלהן, ושמרו את ה־G‑code.',
        h1='מבלבל ' + B('G‑code'),
        lead=('מזיז את הקואורדינטות של הדפסה אחרי סלייסינג ומערבב מעט את הסדר שלהן, שכבה אחרי שכבה. מקבל '
              + B('G‑code') + ' מ־' + B('Orca') + ', ' + B('Bambu Studio') + ', ' + B('PrusaSlicer') + ', ' + B('Cura')
              + ', ומרוב הסלייסרים האחרים; הקובץ המבולבל מודפס באותה מדפסת. הכלי המלא שבניתי מקבל גם תנועות מדורגות עם כמה&nbsp;נקודות.')),
}

for tool, he in TOOLS.items():
    src = os.path.join(REPO, 'tools', tool, 'index.html')
    if not os.path.exists(src):
        continue
    english = open(src, encoding='utf-8').read()
    with tempfile.TemporaryDirectory() as tmp:   # the Hebrew frame: nav, footer, fonts, right-to-left, phone preview
        subprocess.run([sys.executable, os.path.join(HERE, 'site2_he.py'), REPO, REPO, tmp, 'tools/' + tool], check=True, stdout=subprocess.DEVNULL)
        page = open(os.path.join(tmp, 'tools', tool, 'index.html'), encoding='utf-8').read()
    # the main part: a Hebrew head, then the English tool exactly as on the English page
    em = re.search(r'<main[^>]*>([\s\S]*)</main>', english).group(1)
    head = re.search(r'<section class="bench-head">[\s\S]*?</section>', em)
    tool_html = em[head.end():]
    wrap_open = em[:head.start()]                      # the wrapper the head opens inside (<div class="wrap">)
    hebrew_head = ('<section class="bench-head"><p class="crumbs"><a href="/he/tools/">כלים דיגיטליים</a></p><h1>%s</h1><p>%s</p></section>'
                   % (he['h1'], he['lead']))
    main = wrap_open + hebrew_head + '<div class="en-tool" dir="ltr" lang="en">' + tool_html
    # the tool's own closing tags stay where they were: close the English wrapper just before the wrapper div closes
    main = re.sub(r'</div>\s*$', '</div></div>', main) if main.rstrip().endswith('</div>') else main + '</div>'
    page = re.sub(r'(<main[^>]*>)[\s\S]*(</main>)', lambda m: m.group(1) + main + m.group(2), page, count=1)
    page = re.sub(r'<title>[^<]*</title>', '<title>%s</title>' % html.escape(he['title'], quote=False), page, count=1)
    for attr in ('name="description"', 'property="og:description"'):
        page = re.sub(r'(<meta[^>]*%s[^>]*content=")[^"]*(")' % re.escape(attr), lambda m: m.group(1) + html.escape(he['desc']) + m.group(2), page)
        page = re.sub(r'(<meta[^>]*content=")[^"]*("[^>]*%s)' % re.escape(attr), lambda m: m.group(1) + html.escape(he['desc']) + m.group(2), page)
    page = re.sub(r'(<meta[^>]*property="og:title"[^>]*content=")[^"]*(")', lambda m: m.group(1) + html.escape(he['title']) + m.group(2), page)
    # the tool's files are the English page's: its style sheet and script by their full path, and its worker (which the
    # script names relative to the page) from the same folder
    page = re.sub(r'(href|src)="(?!/|https?:|#|mailto:)([^"]+\.(?:css|js)(?:\?[^"]*)?)"', r'\1="/tools/%s/\2"' % tool, page)
    shim = ("<script>(function () { var W = window.Worker; if (!W) return;   /* the worker lives with the English page's files */\n"
            "  window.Worker = function (u, o) { return new W(new URL(u, location.origin + '/tools/%s/'), o); }; window.Worker.prototype = W.prototype; })();</script>\n" % tool)
    page = re.sub(r'(<script[^>]*src="/tools/%s/bench\.js)' % tool, lambda m: shim + m.group(1), page, count=1)
    # inside the tool, the English page's fonts and direction
    page = page.replace('</head>', '<style>.en-tool { direction: ltr; text-align: left; --serif: \'EB Garamond\', Garamond, \'Times New Roman\', serif;'
                        ' --mono: \'IBM Plex Mono\', ui-monospace, Menlo, monospace; font-family: var(--serif); font-size: 18px; }</style>\n</head>', 1)
    out = os.path.join(REPO, 'he', 'tools', tool)
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(page)
    print('he/tools/%s/' % tool)

# the section's page: all of it in Hebrew, through the site's dictionary
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run([sys.executable, os.path.join(HERE, 'site2_he.py'), REPO, REPO, tmp, 'tools'], check=True, stdout=subprocess.DEVNULL)
    page = open(os.path.join(tmp, 'tools', 'index.html'), encoding='utf-8').read()
# a label and its value ("קלט G‑code ...") keep the space the English glued as a no-break one
page = re.sub(r'<p class="io">.*?</p>', lambda m: re.sub(r'</b>(?![ \u00a0]|&nbsp;)', '</b>&nbsp;', m.group(0)), page)
os.makedirs(os.path.join(REPO, 'he', 'tools'), exist_ok=True)
open(os.path.join(REPO, 'he', 'tools', 'index.html'), 'w', encoding='utf-8').write(page)
print('he/tools/')
