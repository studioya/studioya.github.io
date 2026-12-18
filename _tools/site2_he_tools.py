#!/usr/bin/env python3
"""Website 2.0: the Hebrew page of a Digital Tools tool, at /he/tools/<tool>/.

Only the page's head is Hebrew: the crumb, the title, and the description under it (and the browser title and the
page description). The tool itself stays in English, in the same left-to-right layout as /tools/<tool>/, and runs from
that folder's own files, so whatever the Digital Tools session changes in the tool reaches the Hebrew page too.
What the shared scripts add around a tool is Hebrew as well: the credit ask before a download (/tools/share.js) and
the feedback line and form (/tools/feedback.js). Those scripts are loaded as they are; a small script written here
(/he/tools/he-tools.js) puts the Hebrew over their English as they draw it.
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
    'weaving-encoder': dict(
        title='מקודד עבודת יד: אריג — כלים דיגיטליים — ירדן עמיר',
        desc='ארגו בדפדפן מסר משלכם באריג פשוט, ושמרו אותו כקובץ STL או כתרשים אריגה.',
        h1='מקודד עבודת יד: אריג',
        lead=('אורג מילים או תמונה באריג פשוט: בתוכן חוטי הערב צפים מעל חוטי השתי, וכך המסר נראה בבד. אפשר לשמור אותו כקובץ '
              + B('STL') + ' לכרסום או להדפסה, או כתרשים אריגה לאריגה ביד. נבנה מחדש מקובץ ה־' + B('Grasshopper') + ' שלי מ־' + B('2022') + '.')),
    'dovetail-encoder': dict(
        title='מקודד עבודת יד: זנב סנונית — כלים דיגיטליים — ירדן עמיר',
        desc='חתכו בדפדפן מסר משלכם בחיבור זנב סנונית, ושמרו את שני החצאים כקובצי STL להדפסת תלת־ממד.',
        h1='מקודד עבודת יד: זנב סנונית',
        lead=('חותך מסר בחיבור פינה: האותיות תלויות מהלוח הניצב ועוברות דרך קצה הבסיס, וכך המילים נראות בחיבור. אפשר לשמור את שני החצאים כקובצי '
              + B('STL') + ', להדפיס אותם, ולהשחיל אותם זה בזה. נבנה מחדש מקובץ ה־' + B('Grasshopper') + ' שלי, ' + B('004 digital dovetail') + '.')),
    'laser-calibration': dict(
        title='כיול לייזר — כלים דיגיטליים — ירדן עמיר',
        desc='הכינו בדפדפן דוגמיות בדיקה למכונת חיתוך בלייזר: טבלאות עוצמה ומהירות לכל חומר, רוחב חתך והתאמה, והיסט סריקה, כקובצי RDWorks, Ruida, LightBurn, SVG, או DXF.',
        h1='כיול לייזר',
        lead=('דוגמיות בדיקה ללייזר ' + B('CO2') + '. בחרו את החומר, את העובי שלו, ולמה הבדיקה מיועדת: חיתוך, צריבה, או התאמה בין שני חלקים. '
              'הכלי מציע את העוצמות והמהירויות, וכל ריבוע הוא שכבה משלו שההגדרה שלה כבר בקובץ, ל־' + B('RDWorks') + ', לבקר ' + B('Ruida') + ', ל־'
              + B('LightBurn') + ', ל־' + B('Illustrator') + ' עם לייזר ' + B('Universal') + ', או לכל תוכנה שקוראת ' + B('SVG') + ' או ' + B('DXF') + '.'),
        # text inside the tool that Yarden asked to have in Hebrew: (English as in the page's markup, Hebrew)
        inside=[('The default values are estimates. Try them on&nbsp;scrap&nbsp;first.', 'ערכי ברירת המחדל הם הערכות. נסו אותם קודם על שארית&nbsp;חומר.')]),
}

# the Hebrew over what /tools/share.js and /tools/feedback.js write (the credit ask, the feedback line and form); the
# keys are their English with spaces collapsed. HTML: whole elements replaced, by selector
HE_UI = {
    'text': {
        'Before your file': 'לפני הקובץ', 'Download': 'הורדה', 'Cancel': 'ביטול',
        'Something not working, or an idea?': 'משהו לא עובד, או שיש לכם רעיון?', 'Send feedback': 'שלחו משוב',
        'Used a tool and have something to say?': 'השתמשתם בכלי ויש לכם מה לומר?', 'Send me feedback': 'שלחו לי משוב',
        'Feedback': 'משוב', 'A problem': 'בעיה', 'An idea': 'רעיון', 'It worked': 'זה עבד',
        'Your message': 'ההודעה שלכם', 'Your email': 'האימייל שלכם', 'if you’d like a reply': 'אם תרצו תשובה',
        'The tool’s settings go along with it': 'הגדרות הכלי נשלחות יחד עם ההודעה', 'Send': 'שליחה',
        'Please write a few words first.': 'כתבו קודם כמה מילים.',
        'That email doesn’t look right. Leave it empty if you don’t need a reply.': 'האימייל הזה לא נראה תקין. השאירו אותו ריק אם אין צורך בתשובה.',
        'Your mail app should open with the message. Thank you.': 'אפליקציית המייל אמורה להיפתח עם ההודעה. תודה.',
        'Sending…': 'בשליחה…', 'Sent. Thank you, I read every message.': 'נשלח. תודה, אני קורא כל הודעה.',
        'It didn’t send. You can write to': 'ההודעה לא נשלחה. אפשר לכתוב ל־', 'instead.': '.',
    },
    'attr': {
        'Close': 'סגירה', 'What is it about': 'על מה המשוב',
        'What happened, what you were making, which slicer or settings…': 'מה קרה, מה ניסיתם להכין, באיזה סלייסר או באילו הגדרות…',
    },
    'html': {
        '.ya-ask-p': 'יצרתם משהו בכלי הזה? אנא תנו קרדיט ל<b>ירדן&nbsp;עמיר</b> וקשרו ל־<a href="https://yardenamir.com/he/tools/"><bdi dir="ltr">yardenamir.com/tools</bdi></a>, '
                     'או תייגו את <a href="https://www.instagram.com/yardenamirstudio/" rel="noopener"><bdi dir="ltr">@yardenamirstudio</bdi></a> באינסטגרם.',
    },
}
HE_UI_JS = r'''/* Written by _tools/site2_he_tools.py: do not edit. The Hebrew over what /tools/share.js and /tools/feedback.js draw on a
   Hebrew tool page: the credit ask before a download, and the feedback line and form. Those scripts stay as they are. */
(function () {
  var D = %s;
  var ROOTS = 'dialog.ya-ask, dialog.ya-fb, .ya-fb-quiet, .ya-fb-line, .ya-fb-head, .ya-fb-open, .ya-fb-tab';
  function key(t) { return t.replace(/[\s\u00a0]+/g, ' ').trim(); }
  function walk(n) {
    if (n.nodeType === 3) { var k = key(n.nodeValue), h = D.text[k]; if (h) n.nodeValue = n.nodeValue.replace(n.nodeValue.trim(), h); return; }
    if (n.nodeType !== 1) return;
    ['aria-label', 'placeholder', 'title'].forEach(function (a) { var v = n.getAttribute(a), h = v && D.attr[key(v)]; if (h) n.setAttribute(a, h); });
    for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
  }
  function pass() {
    document.querySelectorAll(ROOTS).forEach(function (r) {
      if (!r.dataset.he) { r.dataset.he = '1'; r.setAttribute('dir', 'rtl'); r.setAttribute('lang', 'he'); r.classList.add('he-ui'); }
      for (var s in D.html) r.querySelectorAll(s).forEach(function (e) { if (!e.dataset.he) { e.dataset.he = '1'; e.innerHTML = D.html[s]; } });
      walk(r);
    });
  }
  function start() { pass(); new MutationObserver(pass).observe(document.body, { childList: true, subtree: true, characterData: true }); }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
'''
HE_UI_CSS = ('<style>/* the Hebrew over the shared scripts\' English (he-tools.js) */\n'
             '.he-ui { direction: rtl; text-align: right; --serif: \'David Libre\', \'EB Garamond\', serif; --mono: \'IBM Plex Sans Hebrew\', \'IBM Plex Mono\', ui-monospace, monospace; letter-spacing: 0; }\n'
             '.he-ui .tape, .he-ui .btn, .he-ui button, .he-ui label span, .he-ui summary { letter-spacing: 0; font-family: \'IBM Plex Sans Hebrew\', \'IBM Plex Mono\', ui-monospace, monospace; }\n'
             '.he-ui p, .he-ui textarea, .he-ui input, .he-ui li { font-family: \'David Libre\', \'EB Garamond\', serif; }\n'
             '.he-ui .ya-fb-state li, .he-ui .ya-fb-tool, .he-ui input[type=email] { direction: ltr; text-align: left; }\n'
             'p.ya-fb-quiet.he-ui { font-family: \'IBM Plex Sans Hebrew\', \'IBM Plex Mono\', ui-monospace, monospace; }</style>\n')
HE_UI_TAG = '<script src="/he/tools/he-tools.js?v=%s"></script>\n'
import hashlib, json
HE_UI_SRC = HE_UI_JS % json.dumps(HE_UI, ensure_ascii=False)
HE_UI_VER = hashlib.sha256(HE_UI_SRC.encode()).hexdigest()[:8]
os.makedirs(os.path.join(REPO, 'he', 'tools'), exist_ok=True)
open(os.path.join(REPO, 'he', 'tools', 'he-tools.js'), 'w', encoding='utf-8').write(HE_UI_SRC)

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
    for en_txt, he_txt in he.get('inside', []):   # a line inside the tool that reads in Hebrew
        assert en_txt in tool_html, 'not on the English page any more: ' + en_txt
        tool_html = tool_html.replace('>' + en_txt + '<', ' dir="rtl" lang="he" style="font-family: \'IBM Plex Sans Hebrew\', var(--mono); letter-spacing: 0">' + he_txt + '<', 1)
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
    page = re.sub(r'(href|src)="(?!/|https?:|#|mailto:|data:)([^"]+\.(?:css|js|json|png|jpg|svg|ttf|woff2?|gz|wasm)(?:\?[^"]*)?)"', r'\1="/tools/%s/\2"' % tool, page)
    # what the tool's script asks for by a relative address (its worker, a font, a template file) lives with the English page's files
    shim = ("<script>(function () { var B = location.origin + '/tools/%s/', W = window.Worker, F = window.fetch;\n"
            "  if (W) { window.Worker = function (u, o) { return new W(new URL(u, B), o); }; window.Worker.prototype = W.prototype; }\n"
            "  if (F) window.fetch = function (u, o) { return F.call(window, typeof u === 'string' ? new URL(u, B).href : u, o); }; })();</script>\n" % tool)
    first = re.search(r'<script[^>]*src="/tools/', page)
    page = page[:first.start()] + shim + page[first.start():]
    # the Hebrew over the shared scripts' English, after them
    last = [m for m in re.finditer(r'<script[^>]*src="/tools/(?:share|feedback)\.js[^>]*></script>\n?', page)]
    assert last, 'share.js and feedback.js are not on ' + src
    page = page[:last[-1].end()] + HE_UI_TAG % HE_UI_VER + page[last[-1].end():]
    page = page.replace('</head>', HE_UI_CSS + '</head>', 1)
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
last = [m for m in re.finditer(r'<script[^>]*src="/tools/feedback\.js[^>]*></script>\n?', page)]
if last:   # the feedback line under the intro, and its form, in Hebrew
    page = page[:last[-1].end()] + HE_UI_TAG % HE_UI_VER + page[last[-1].end():]
    page = page.replace('</head>', HE_UI_CSS + '</head>', 1)
open(os.path.join(REPO, 'he', 'tools', 'index.html'), 'w', encoding='utf-8').write(page)
print('he/tools/')
