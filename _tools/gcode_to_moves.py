#!/usr/bin/env python3
"""Turn a Cura G-code file into the moves JSON the hero animation reads, leaving out the support.
[[z*100, [G, X*100, Y*100, E*1000, ...]], ...] with X and Y from the bed centre (111.5, 111.5), E -1 on moves without
E, and G 3 for a G1 that lays skin (;TYPE:SKIN) so the page can draw it quietly.

Usage: gcode_to_moves.py <file.gcode> <out.json>"""
import json, re, sys
SRC, OUT = sys.argv[1:3]
layers, cur, typ, z, skipped = [], None, None, 0.0, False
for line in open(SRC):
    line = line.strip()
    if line.startswith(';LAYER:'): cur = [None, []]; layers.append(cur); continue
    if line.startswith(';TYPE:'):
        typ = line[6:]
        if typ == 'SUPPORT':
            # the travel that brought the nozzle to the support (Cura makes it at the end of the layer before, always
            # to the same corner) goes with the support: kept, the muddle would lay beads out of that corner
            for L in reversed(layers):
                while L[1] and L[1][-4] == 0 and L[1][-1] == -1: del L[1][-4:]
                if L[1]: break
        continue
    m = re.match(r'G([01])\b(.*)', line)
    if not m or cur is None: continue
    d = dict(re.findall(r'([XYZE])(-?[\d.]+)', m.group(2)))
    if 'Z' in d: z = float(d['Z'])
    if typ == 'SUPPORT': skipped = True; continue
    if 'X' not in d or 'Y' not in d: continue
    g = int(m.group(1))
    # the support is gone, so the nozzle no longer ends up where it left off: the first move after it becomes a
    # travel (its E kept, so the extrusion count stays right) instead of a bead from wherever the support began
    if skipped: g = 0; skipped = False
    if g == 1 and typ == 'SKIN' and 'E' in d: g = 3
    if cur[0] is None: cur[0] = z   # the layer's height from its first move: Cura lifts to the next layer at the end of each
    cur[1] += [g, round((float(d['X']) - 111.5) * 100), round((float(d['Y']) - 111.5) * 100), round(float(d['E']) * 1000) if 'E' in d else -1]
out = [[round(zz * 100), mv] for zz, mv in layers if mv]
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print(len(out), 'layers,', sum(len(m) // 4 for _, m in out), 'moves')
