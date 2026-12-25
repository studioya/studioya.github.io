#!/usr/bin/env python3
"""The muddler tuner at /lab/m/tune/: the live homepage with the tuning panel switched on (data-tune), unindexed. It is for
Yarden, to record how the phone's tilt behaves in a new situation and send it to Claude. Run after the site is built:
python3 _tools/site2_tuner.py ."""
import os, re, sys
REPO = sys.argv[1] if len(sys.argv) > 1 else '.'
h = open(os.path.join(REPO, 'index.html'), encoding='utf-8').read()
assert 'class="stage" tabindex="0"' in h
h = h.replace('class="stage" tabindex="0"', 'class="stage" data-tune="1" tabindex="0"', 1)
h = re.sub(r'<title>[^<]*</title>', '<title>Muddler tuner</title>', h, count=1)
h = re.sub(r'<meta name="robots"[^>]*>\n?', '', h)
h = h.replace('<title>', '<meta name="robots" content="noindex, nofollow">\n<title>', 1)
h = re.sub(r'<link rel="canonical"[^>]*>\n?', '', h)
h = re.sub(r'<link rel="alternate"[^>]*>\n?', '', h)
d = os.path.join(REPO, 'lab', 'm', 'tune'); os.makedirs(d, exist_ok=True)
open(os.path.join(d, 'index.html'), 'w', encoding='utf-8').write(h)
print('tuner at /lab/m/tune/')
