#!/usr/bin/env python3
"""Website 2.0, Hebrew step 1: list every visible English string on the built pages (text, alt text, labels, titles),
one per line, so it can be translated into he.json. Usage: site2_he_strings.py <built site> <out.txt> [page paths...]"""
import os, sys, re
from html.parser import HTMLParser
SITE, OUT, PAGES = sys.argv[1], sys.argv[2], sys.argv[3:]
ATTRS = ('alt', 'aria-label', 'title', 'placeholder', 'data-title', 'data-line')

class P(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True); s.skip = 0; s.out = []
    def handle_starttag(s, t, a):
        if t in ('script', 'style'): s.skip += 1
        a = dict(a)
        for k in ATTRS:
            if a.get(k): s.out.append(a[k])
        if t == 'meta' and a.get('name') == 'description': s.out.append(a.get('content', ''))
    def handle_endtag(s, t):
        if t in ('script', 'style'): s.skip -= 1
    def handle_data(s, d):
        if not s.skip and d.strip(): s.out.append(d)

def norm(x): return re.sub(r'\s+', ' ', x.replace(' ', ' ')).strip()
seen = []
for pg in PAGES:
    p = P(); p.feed(open(os.path.join(SITE, pg, 'index.html'), encoding='utf-8').read())
    for x in p.out:
        x = norm(x)
        if x and re.search('[A-Za-z]', x) and x not in seen: seen.append(x)
open(OUT, 'w', encoding='utf-8').write('\n'.join(seen) + '\n')
print(len(seen), 'strings,', sum(len(x.split()) for x in seen), 'words')
