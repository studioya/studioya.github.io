#!/usr/bin/env python3
"""Website 2.0: copy the built English site into the GitHub Pages repo that serves yardenamir.com.

The build is a test copy: every page carries noindex, and the nav links to a Hebrew site (/he/) that is not live yet.
On the way into the repo, pages lose the noindex (the redirects from the old Cargo addresses keep theirs), and the
Hebrew link comes out until /he/ is deployed. Files already in the repo that the build does not make (the CV, the
portfolios, the flyer, their pictures and PDFs, CNAME) are left alone.

Usage: site2_deploy.py <built site folder> <repo folder> [--with-hebrew]"""
import os, re, shutil, sys

SRC, REPO = sys.argv[1], sys.argv[2]
HEBREW = '--with-hebrew' in sys.argv
NOINDEX = '<meta name="robots" content="noindex">'
pages = copied = 0
for root, dirs, files in os.walk(SRC):
    rel = os.path.relpath(root, SRC)
    os.makedirs(os.path.join(REPO, rel), exist_ok=True)
    for f in files:
        src, dst = os.path.join(root, f), os.path.join(REPO, rel, f)
        if f.endswith('.html'):
            h = open(src, encoding='utf-8').read()
            if 'http-equiv="refresh"' not in h:   # a real page, not a redirect from an old address
                h = h.replace(NOINDEX + '\n', '').replace(NOINDEX, '')
                if not HEBREW:
                    h = re.sub(r'<a class="lang" href="/he/"[^>]*>.*?</a>', '', h)
            open(dst, 'w', encoding='utf-8').write(h)
            pages += 1
        else:
            shutil.copy2(src, dst)
            copied += 1
print(pages, 'pages and', copied, 'other files into', REPO)
