#!/usr/bin/env python3
"""Website 2.0, Hebrew: the built English pages, turned into Hebrew pages under /he/.

Every visible string (text, alt text, labels, titles, the meta description) is looked up in a dictionary of English to
Hebrew (he_strings.py, written by hand and checked against Yarden's house rules). The page becomes lang="he" dir="rtl",
with David Libre for the serif and IBM Plex Sans Hebrew for the mono labels. Links to other pages go to their /he/
copies; the CV and the portfolios go to their existing Hebrew pages, and PDFs to their Hebrew files where one exists.
The homepage's animated hero stays left to right as an instrument, with its intro panel in Hebrew.

Usage: site2_he.py <built English site> <repo folder, for the existing Hebrew CV and PDFs> <out folder> [page paths...]
Prints the strings that have no Hebrew yet; those stay in English on the page."""
import html, os, re, shutil, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from he_strings import HE, SCRIPT

SITE, REPO, OUT, PAGES = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
ATTRS = ('alt', 'aria-label', 'title', 'placeholder', 'data-title', 'data-line')   # data-title and data-line: the hover card of a link to another work
norm = lambda x: re.sub(r'\s+', ' ', html.unescape(x).replace(' ', ' ')).strip()
missing = []

def tr(x):
    """the Hebrew for an English string, keeping the whitespace around it; English left as is if there is none"""
    n = norm(x)
    if not n or not re.search('[A-Za-z]', n): return None
    if n in HE: return HE[n]
    m = re.fullmatch(r'(\d+) projects?', n)   # the Work page's count
    if m: return 'פרויקט אחד' if m.group(1) == '1' else '%s פרויקטים' % m.group(1)
    if n not in missing: missing.append(n)
    return None

HE_TOOLS = {'/tools/', '/tools/muddler/', '/tools/weaving-encoder/', '/tools/dovetail-encoder/', '/tools/laser-calibration/'}   # the Digital Tools pages that have a Hebrew page (site2_he_tools.py)


def link(u):
    """where a link goes from a Hebrew page"""
    if not u.startswith('/') or u.startswith('/he/') or u.startswith('/img/') or re.match(r'/[^/]+\.\w+$', u): return u   # files at the root (the favicon) stay
    m = re.match(r'/pdf/([^/]+)\.pdf$', u)
    if m:
        he = '/pdf/%s-he.pdf' % m.group(1)
        return he if os.path.exists(REPO + he) else u
    first = u.strip('/').split('/')[0]
    if first == 'tools' and u.split('?')[0].split('#')[0] not in HE_TOOLS: return u   # a tool with no Hebrew page yet: the English one
    if first and os.path.exists(os.path.join(REPO, first, 'he', 'index.html')):   # the CV and the portfolios
        return '/%s/he/' % first
    return '/he' + u

# the Hebrew site on phones is still in preview: a phone (or a window up to 900px) goes to the English page, unless this
# device once opened a Hebrew page with Yarden's private key (?preview=<key>, remembered here; ?preview=off forgets it).
# Only the key's SHA-256 is in the page, so the key is not in the source; the pages are public files all the same.
PHONE_PREVIEW = r"""<script>(function () {
  var H = '7f8932727e47ff642a46a8f940f6cbd9446c936f47a5ad01c3bcde71e5572af7', k = 'he-preview', q = new URLSearchParams(location.search), key = q.get('preview'), saved = '';
  function away() { if (matchMedia('(max-width: 900px)').matches) location.replace(location.pathname.replace(/^\/he(\/|$)/, '/') + location.hash); }
  try { if (key === 'off') localStorage.removeItem(k); saved = localStorage.getItem(k) || ''; } catch (e) {}
  if (saved === H) return;
  if (!key || key === 'off' || !(window.crypto && crypto.subtle)) return away();
  document.documentElement.style.visibility = 'hidden';   /* no glimpse of the page while the key is checked */
  crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)).then(function (b) {
    var hex = Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    if (hex === H) { try { localStorage.setItem(k, H); } catch (e) {} history.replaceState(null, '', location.pathname + location.hash); document.documentElement.style.visibility = ''; }
    else { document.documentElement.style.visibility = ''; away(); }
  }, function () { document.documentElement.style.visibility = ''; away(); });
})();</script>
"""
FONT_CSS = """
<style>/* Hebrew: David Libre for the serif, one size larger; IBM Plex Sans Hebrew for the mono labels; no letter-spacing */
:root { --serif: 'David Libre', 'EB Garamond', serif; --mono: 'IBM Plex Sans Hebrew', 'IBM Plex Mono', ui-monospace, monospace; }
body { font-size: 19px; }
* { letter-spacing: 0 !important; }
.tape { transform: rotate(.6deg); }
.band { direction: ltr; }   /* the hero is an instrument: its gauges read left to right */
.band .intro, .band .intro * { direction: rtl; text-align: right; }
bdi { unicode-bidi: isolate; }
</style>
"""

def page(rel):
    h = open(os.path.join(SITE, rel, 'index.html'), encoding='utf-8').read()
    out, i, skip = [], 0, None
    for m in re.finditer(r'<[^>]+>', h):
        text = h[i:m.start()]
        if text and not skip:
            t = tr(text)
            if t is not None:
                lead, trail = re.match(r'\s*', text).group(0), re.search(r'\s*$', text).group(0)
                text = lead + html.escape(t, quote=False) + trail
        out.append(text)
        tag = m.group(0)
        name = re.match(r'</?([a-zA-Z0-9]+)', tag)
        name = name.group(1).lower() if name else ''
        if name in ('script', 'style'): skip = None if tag.startswith('</') else name
        if skip and not (tag.startswith('</') and name == skip):   # markup written inside a script is code, not page
            out.append(tag); i = m.end(); continue
        if not tag.startswith('</'):
            def attr(mm):
                k, q, v = mm.group(1), mm.group(2), mm.group(3)
                if k in ATTRS or (k == 'content' and 'name="description"' in tag):
                    t = tr(v)
                    if t is not None: v = html.escape(t)
                if k in ('href', 'src') and name != 'script':
                    v = link(v)
                return '%s=%s%s%s' % (k, q, v, q)
            tag = re.sub(r'\b([a-zA-Z-]+)=(["\'])(.*?)\2', attr, tag)
        out.append(tag)
        i = m.end()
    out.append(h[i:])
    h = ''.join(out)
    h = h.replace('<html lang="en">', '<html lang="he" dir="rtl">')
    # fonts: David Libre added, and Plex Sans Hebrew in all three weights (one family entry each, or Google refuses the request)
    h = h.replace('family=IBM+Plex+Sans+Hebrew:wght@500', 'family=IBM+Plex+Sans+Hebrew:wght@400;500;700')
    h = h.replace('&amp;display=swap', '&amp;family=David+Libre:wght@400;500;700&amp;display=swap', 1)
    h = h.replace('</head>', FONT_CSS + PHONE_PREVIEW + '</head>', 1)
    # the language switch: back to the English page
    en = '/' + rel + ('/' if rel else '')
    h = re.sub(r'<a class="lang" href="[^"]*"[^>]*>.*?</a>', '<a class="lang" href="%s" lang="en" hreflang="en" style="font-family:var(--mono)">EN</a>' % en.replace('//', '/'), h)
    for a, b in SCRIPT:   # strings the homepage's script writes
        h = h.replace(a, b)
    if rel == '' and os.path.exists(os.path.join(SITE, 'bowl.txt')):   # the homepage's toolpath, fetched beside the page
        os.makedirs(OUT, exist_ok=True); shutil.copy(os.path.join(SITE, 'bowl.txt'), os.path.join(OUT, 'bowl.txt'))
    dst = os.path.join(OUT, rel, 'index.html')
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    open(dst, 'w', encoding='utf-8').write(h)

for p in PAGES:
    page(p.strip('/'))
print(len(PAGES), 'pages;', len(missing), 'strings without Hebrew')
for m in missing: print('  MISSING:', m)
