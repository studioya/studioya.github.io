#!/usr/bin/env python3
"""An Orca G-code file (relative E) as the moves JSON the hero reads: [[z*100, [G, X*100, Y*100, E*1000, ...]], ...],
X and Y from the model's own centre, E running total. The skirt and the start and end code are left out."""
import json, re, sys
SRC, OUT = sys.argv[1:3]
SKIN = {'Bottom surface', 'Top surface', 'Internal solid infill'}
layers, cur, typ, z, E, skipped = [], None, None, 0.0, 0.0, False
for line in open(SRC):
    line = line.strip()
    if line == ';LAYER_CHANGE': cur = [None, []]; layers.append(cur); continue
    if line.startswith(';Z:') and cur is not None and cur[0] is None: cur[0] = float(line[3:]); continue
    if line.startswith(';TYPE:'): typ = line[6:]; continue
    m = re.match(r'G([0123])\b([^;]*)', line)
    if not m or cur is None: continue
    d = dict(re.findall(r'([XYZE])(-?\d*\.?\d+)', m.group(2)))
    e = float(d['E']) if 'E' in d else None
    if e is not None: E += e
    if typ in ('Skirt', 'Custom') or typ is None: skipped = True; continue
    if 'X' not in d or 'Y' not in d: continue
    g = 1 if m.group(1) != '0' else 0
    if e is None or e <= 0: g = 0
    if skipped: g = 0; skipped = False
    if g == 1 and typ in SKIN: g = 3
    cur[1].append((g, float(d['X']), float(d['Y']), round(E * 1000) if e is not None else -1))
xs = [p[1] for _, L in layers for p in L if p[0]]; ys = [p[2] for _, L in layers for p in L if p[0]]
cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
out = [[round(zz * 100), [v for g, x, y, e in L for v in (g, round((x - cx) * 100), round((y - cy) * 100), e)]] for zz, L in layers if L]
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print(len(out), 'layers,', sum(len(m) // 4 for _, m in out), 'moves; model', round(max(xs) - min(xs), 1), 'x', round(max(ys) - min(ys), 1), 'mm, top', out[-1][0] / 100)
