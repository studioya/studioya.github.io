#!/usr/bin/env python3
"""Re-slice the G-code muddler bowl from its STL, without support, the way Yarden's Cura 4.12.1 file was sliced.
Settings read off the original UM2_bowl.gcode: 0.3mm layers (67 of them, the first at 0.3mm), three walls (outer wall
0.2mm in from the surface, inner walls at 0.48mm and 0.80mm), skin lines at 45 degrees filling the rest, each skin
line its own move with a travel between, inner walls before the outer wall before skin, and 0.096mm3 of plastic per mm
of line (UltiGCode's volumetric E). The model sits at the bed centre (111.5, 111.5) as in the original.

Writes the moves as JSON for the hero animation: [[z*100, [G, X*100, Y*100, E*1000, ...]], ...] with X and Y from the
bed centre (E -1 on travels; G 3 is a G1 that lays skin, so the page can draw it more quietly), and a plain G-code file to check against the original.

Usage: slice_bowl.py <bowl.stl> <out.json> <out.gcode> [nozzle mm, default 0.4]"""
import json, math, sys
import numpy as np, trimesh
from shapely.geometry import Polygon, LineString, MultiPolygon
from shapely.ops import unary_union

STL, OUT, GC = sys.argv[1:4]
NOZZLE = float(sys.argv[4]) if len(sys.argv) > 4 else 0.4
CX, CY = 111.5, 111.5
if NOZZLE == 0.4:   # the original: as read off UM2_bowl.gcode
    LH, LAYERS, EPM = 0.3, 67, 0.096
    WALLS = [0.80, 0.48, 0.20]      # inner walls first, then the outer wall
    SKIN_IN, SKIN_STEP = 0.96, 0.35
else:               # the same recipe scaled to the nozzle: line width = nozzle, layer = half the nozzle, two walls
    w = NOZZLE; LH = round(w / 2, 2); LAYERS = int(round(20 / LH))
    EPM = 0.096 * (w * LH) / (0.32 * 0.3)
    WALLS = [1.5 * w, 0.5 * w]
    SKIN_IN, SKIN_STEP = 2 * w - 0.1 * w, 0.875 * w
MIN_SKIN = 1.5 * (NOZZLE if NOZZLE != 0.4 else 0.35)   # shorter skin pieces are dropped, as Cura does in thin gaps
mesh = trimesh.load(STL)
mx, my = (mesh.bounds[0][:2] + mesh.bounds[1][:2]) / 2


def region(z):
    sec = mesh.section(plane_origin=[0, 0, z], plane_normal=[0, 0, 1])
    if sec is None: return None
    rings = [Polygon(np.asarray(l)[:, :2] - [mx, my]) for l in sec.discrete if len(l) > 3]
    r = None
    for p in rings:  # even-odd: a ring inside another is a hole
        p = p.buffer(0); r = p if r is None else r.symmetric_difference(p)
    return r


def rings_of(g):
    polys = [g] if isinstance(g, Polygon) else list(getattr(g, 'geoms', []))
    out = []
    for p in polys:
        if p.is_empty: continue
        out.append(list(p.exterior.coords)); out += [list(i.coords) for i in p.interiors]
    return out


moves, gcode, E = [], [], 0.0
pos = (0.0, 0.0)
def travel(x, y, mv): mv += [0, round(x * 100), round(y * 100), -1]; gcode.append('G0 F7200 X%.3f Y%.3f' % (x + CX, y + CY))
def extrude(x, y, mv, f):
    global E, pos
    E += math.hypot(x - pos[0], y - pos[1]) * EPM
    # G1; 3 marks a skin move for the drawing
    mv += [3 if f == 1200 else 1, round(x * 100), round(y * 100), round(E * 1000)]; gcode.append('G1 F%d X%.3f Y%.3f E%.5f' % (f, x + CX, y + CY, E)); pos = (x, y)
for n in range(LAYERS):
    z = LH * (n + 1); R = region(z - LH / 2); mv = []
    gcode.append(';LAYER:%d' % n); gcode.append('G0 Z%.1f' % z)
    if R is None or R.is_empty: moves.append([round(z * 100), mv]); continue
    for d, f, t in zip(WALLS, (4800, 4800, 2400), ('WALL-INNER', 'WALL-INNER', 'WALL-OUTER')):
        gcode.append(';TYPE:' + t)
        for ring in rings_of(R.buffer(-d, join_style=2, mitre_limit=2)):
            pts = np.asarray(ring)[:-1]
            k = int(np.argmin(np.hypot(pts[:, 0] - pos[0], pts[:, 1] - pos[1])))  # start nearest the nozzle
            pts = np.vstack([pts[k:], pts[:k], pts[k:k + 1]])
            travel(*pts[0], mv); pos = tuple(pts[0])
            for p in pts[1:]: extrude(p[0], p[1], mv, f)
    S = R.buffer(-SKIN_IN, join_style=2, mitre_limit=2)
    if not S.is_empty:
        gcode.append(';TYPE:SKIN')
        ext = 140; d = np.array([1, 1]) / math.sqrt(2); nrm = np.array([-1, 1]) / math.sqrt(2)
        t = -ext; pieces = []
        while t <= ext:
            ln = LineString([tuple(nrm * t - d * ext), tuple(nrm * t + d * ext)]).intersection(S)
            segs = [ln] if isinstance(ln, LineString) else list(getattr(ln, 'geoms', []))
            pieces += [(s.coords[0], s.coords[-1]) for s in segs if isinstance(s, LineString) and s.length > MIN_SKIN]   # Cura leaves out skin too short to lay
            t += SKIN_STEP
        # Cura's order: always the nearest unprinted line next, from whichever end is closer (a ring-shaped layer is
        # cut twice by each line, on opposite sides of the bowl; printing in line order would hop across the dish)
        P = np.array([[a[0], a[1], b[0], b[1]] for a, b in pieces]); left = np.ones(len(P), bool)
        while left.any():
            da = np.hypot(P[:, 0] - pos[0], P[:, 1] - pos[1]); db = np.hypot(P[:, 2] - pos[0], P[:, 3] - pos[1])
            dd = np.where(left, np.minimum(da, db), np.inf); i = int(np.argmin(dd)); left[i] = False
            a, b = (P[i, :2], P[i, 2:]) if da[i] <= db[i] else (P[i, 2:], P[i, :2])
            travel(*a, mv); pos = tuple(a); extrude(b[0], b[1], mv, 1200)
    moves.append([round(z * 100), mv])
json.dump(moves, open(OUT, 'w'), separators=(',', ':'))
open(GC, 'w').write(';FLAVOR:UltiGCode\n;Re-sliced from bowl.stl without support, settings read off UM2_bowl.gcode\n;LAYER_COUNT:%d\n' % LAYERS + '\n'.join(gcode) + '\n')
print(sum(len(m[1]) // 4 for m in moves), 'moves,', 'E %.1f' % E)
