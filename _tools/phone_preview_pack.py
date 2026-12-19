"""Bundles one page of the site with the phone preview tool, so the page can be scrolled on the tool's phones
anywhere the bundle is served: as a Claude artifact, or from any web server.

The bundle is a folder: index.html is the tool (lab/phone-preview/index.html, unchanged), pages.json lists the pages and their site addresses,
each page is page/<its address>.html.txt, and the page's own files (images, styles, scripts) sit under page/ at their site paths. Every local address in the page
is rewritten to be relative, so the bundle does not depend on where it is served from. Files that a script loads by
itself (a worker, data it fetches) are not followed; name them with --also.

Usage: phone_preview_pack.py <site checkout> <page, e.g. tools/ or work/aumbry/index.html> <out folder> [--also path ...]
Several pages: give them with commas between, such as /,tools/,work/ (the homepage is /).
A page that is not part of the site: phone_preview_pack.py <its folder> <its html file> <out folder>"""
import os, re, shutil, sys, posixpath
from urllib.parse import urlsplit, unquote

args = sys.argv[1:]
also = []
if '--also' in args:
    i = args.index('--also'); also = args[i + 1:]; args = args[:i]
SITE, PAGE, OUT = args
TOOL = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'lab', 'phone-preview', 'index.html')
def as_file(p):
    p = p.strip('/')
    if not p.endswith('.html'): p = posixpath.join(p, 'index.html') if p else 'index.html'
    return p
pages = [as_file(p) for p in PAGE.split(',')]
copied, missing = set(), set()

def local(url, base_dir):
    """The site path a local address points at, or None for anything on another host."""
    u = urlsplit(url.strip())
    if unquote(url.strip()).startswith('#'): return None
    if u.scheme or u.netloc or not u.path or url.startswith(('#', 'data:', 'mailto:', 'tel:', 'javascript:')): return None
    path = unquote(u.path)
    path = path.lstrip('/') if path.startswith('/') else posixpath.normpath(posixpath.join(base_dir, path))
    if path.startswith('..'): return None
    if path.endswith('/') or os.path.isdir(os.path.join(SITE, path)): return None      # another page, not a file
    return path

def take(path):
    if path in copied or path in missing: return path in copied
    src = os.path.join(SITE, path)
    if not os.path.isfile(src): missing.add(path); return False
    dst = os.path.join(OUT, 'page', path)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    copied.add(path)
    if path.endswith('.css'):
        css = open(src, encoding='utf-8').read()
        open(dst, 'w', encoding='utf-8').write(fix_css(css, posixpath.dirname(path), posixpath.dirname(path)))
    else:
        shutil.copyfile(src, dst)
    return True

def rel(path, from_dir):
    return posixpath.relpath(path, from_dir or '.')

def fix_css(css, base_dir, out_dir):
    def one(m):
        q, url = m.group(1), m.group(2)
        path = local(url, base_dir)
        return f'url({q}{rel(path, out_dir)}{q})' if path and take(path) else m.group(0)
    return re.sub(r'url\(\s*(["\']?)([^"\')]+)\1\s*\)', one, css)

def attr(m):
    name, q, url = m.group(1), m.group(2), m.group(3)
    if name.lower() == 'srcset':
        parts = []
        for part in url.split(','):
            bits = part.split()
            if bits:
                path = local(bits[0], page_dir)
                if path and take(path): bits[0] = path
            parts.append(' '.join(bits))
        return f'{name}={q}{", ".join(parts)}{q}'
    path = local(url, page_dir)
    return f'{name}={q}{path}{q}' if path and take(path) else m.group(0)

def pack(page):
    global page_dir
    page_dir = posixpath.dirname(page)
    html = open(os.path.join(SITE, page), encoding='utf-8').read()
    # src, poster and srcset everywhere; href only on <link>, since an <a> leads to another page
    html = re.sub(r'\b(src|poster|srcset|data-src(?:-[a-z]+)*)=(["\'])([^"\']+)\2', attr, html)
    html = re.sub(r'<link\b[^>]*>', lambda m: re.sub(r'\b(href)=(["\'])([^"\']+)\2', attr, m.group(0)), html)
    html = re.sub(r'(<style\b[^>]*>)(.*?)(</style>)', lambda m: m.group(1) + fix_css(m.group(2), page_dir, '') + m.group(3), html, flags=re.S)
    html = re.sub(r'\bstyle=(["\'])(.*?)\1', lambda m: f'style={m.group(1)}{fix_css(m.group(2), page_dir, "")}{m.group(1)}', html, flags=re.S)
    return html

os.makedirs(os.path.join(OUT, 'page'), exist_ok=True)
import json
# the site's own name, for the address bars the tool draws
HOST = open(os.path.join(SITE, 'CNAME')).read().strip() if os.path.isfile(os.path.join(SITE, 'CNAME')) else ''
names = []
for page in pages:
    # saved as .html.txt: a host may add its own scripts to an .html file it serves, and the tool wants the page as written
    name = (posixpath.dirname(page).replace('/', '-') or 'home') + '.html.txt'
    open(os.path.join(OUT, 'page', name), 'w', encoding='utf-8').write(pack(page))
    # at: the page's address on the site, which is how the tool matches a link to a page it holds
    names.append({'file': 'page/' + name, 'at': '/' + (posixpath.dirname(page) + '/' if posixpath.dirname(page) else ''), **({'host': HOST} if HOST else {})})
open(os.path.join(OUT, 'pages.json'), 'w').write(json.dumps(names))
shutil.copyfile(TOOL, os.path.join(OUT, 'index.html'))
size = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(OUT) for f in fs)
print(f'{OUT}: the tool, {len(pages)} page(s), and {len(copied)} of its files, {size / 1e6:.1f} MB')
for path in sorted(missing): print('  not found, left as it was:', path)
