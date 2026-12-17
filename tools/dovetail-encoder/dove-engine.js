/* The dovetail encoder's engine, rebuilt from Yarden Amir's Grasshopper file "004 - digital dovetail.gh".

   Two boards meet at a corner. The base lies flat; the upright stands on it, its outer face flush with the end of the
   base. Where the two overlap, the joint is cut: either the message, set in letters, or a row of curved tails. The
   letters (or tails) belong to the upright and run through the base's end, so the message shows on the outer face in
   the upright's material. The base gets the matching holes. Slide the upright in from the outer face to assemble.

   As in the file: each board is LENGTH long; the upright is centred on the base's middle, turned to the angle, cut at
   the base's underside; the base is cut at the upright's outer face. In the joint's own plane, s runs along the
   joint (0..WIDTH) and t up the base (0 at its underside). It runs in a worker with Manifold, or in Node for tests. */

export const DEF = {
  mode: 'text', text: 'HANDMADE', size: 6.5, stretch: 1.1, lift: 0.8, track: 1.4,
  L: 108.7, W: 63.7, T1: 11.25, T2: 11.25, angle: 90,
  tails: 2, bottom: 0.43, top: 0.377, curveL: 6.8, curveR: -10, blind: 0,
  clear: 0.1,
};

const rad = Math.PI / 180;

// the tails' profile, as the file draws it: the joint's end (WIDTH x base thickness) split into `tails` bays; in each,
// the bay's bottom edge shrunk to `bottom` of itself and its top edge to `top`, joined by two bent flanks (degree-2
// NURBS: its middle point 3/4 of the way up the straight flank, pushed sideways by the left or right curve)
export function tailsProfile(o) {
  const n = Math.max(1, Math.round(o.tails)), bay = o.W / n, b = o.blind, h = o.T1, out = [];
  const bez = (p0, p1, p2, k) => { const r = []; for (let i = 0; i <= k; i++) { const t = i / k, u = 1 - t; r.push([u * u * p0[0] + 2 * t * u * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * t * u * p1[1] + t * t * p2[1]]); } return r; };
  for (let i = 0; i < n; i++) {
    const m = (i + 0.5) * bay, hb = o.bottom * bay / 2, ht = o.top * bay / 2;
    const bl = [m - hb, b], br = [m + hb, b], tl = [m - ht, h], tr = [m + ht, h];
    const ml = [bl[0] + 0.75 * (tl[0] - bl[0]) + o.curveL, bl[1] + 0.75 * (tl[1] - bl[1])];   // left flank, 3/4 up, moved by LEFT CURVE
    const mr = [tr[0] + 0.25 * (br[0] - tr[0]) - o.curveR, tr[1] + 0.25 * (br[1] - tr[1])];   // right flank, 3/4 up, moved by minus RIGHT CURVE
    const right = bez(br, mr, tr, 24), left = bez(tl, ml, bl, 24);
    // carried 1mm up into the upright, so the tail and the board are one solid (a face exactly on the base's top
    // would leave them only touching); above the base it is inside the upright anyway
    out.push([bl, ...right, [tr[0], h + 1], [tl[0], h + 1], ...left.slice(1, -1)]);
  }
  return out;
}

// both boards, cut. `M` is the initialised Manifold module, `letters` the message's outlines in (s, t) millimetres.
export function build(M, o, letters) {
  const { Manifold, CrossSection } = M, junk = [];
  const keep = (x) => { junk.push(x); return x; };
  const L = o.L, W = o.W, T1 = o.T1, T2 = o.T2, th = o.angle * rad;
  const n = [Math.sin(th), 0, Math.cos(th)], c = [L / 2, W / 2, T1 / 2];
  const face = n[0] * c[0] + n[2] * c[2] + T2 / 2;                            // the upright's outer face: n.p = face

  const base0 = keep(Manifold.cube([L, W, T1]));
  const base = keep(base0.trimByPlane([-n[0], 0, -n[2]], -face));
  const up0 = keep(Manifold.cube([T2, W, L]).translate([-T2 / 2, 0, -L / 2]));
  const up1 = keep(up0.rotate([0, o.angle - 90, 0]).translate([c[0], 0, c[2]]));
  const up = keep(up1.trimByPlane([0, 0, 1], 0));
  // the same upright, 1mm proud of its outer face and below the floor, to cut with: a cut exactly on a face leaves a skin
  const big = keep(keep(keep(Manifold.cube([T2 + 1, W + 2, L + 2]).translate([-T2 / 2, -1, -L / 2 - 2])).rotate([0, o.angle - 90, 0]).translate([c[0], 0, c[2]])).trimByPlane([0, 0, 1], -1));
  // and the base, 1mm past the upright's outer face and below the floor, with the same top: what the upright gives up
  const under = keep(keep(Manifold.cube([3 * (L + T2), W + 2, T1 + 1]).translate([-(L + T2), -1, -1])).trimByPlane([-n[0], 0, -n[2]], -face - 1));

  // the joint's profile, then a prism of it along x, through everything
  let polys = o.mode === 'tails' ? tailsProfile(o) : letters || [];
  let prof = keep(new CrossSection(polys, 'NonZero'));
  if (o.mode !== 'tails') prof = keep(prof.offset(0.1, 'Round', 2, 16));     // the file's 0.1mm OFFSET group: outlines out, holes in
  const span = 4 * (L + T1 + T2);
  const prism = (cs) => keep(cs.extrude(span).transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, -span / 2, 0, 0, 1]));
  const pins = keep(up.intersect(prism(prof)));
  const hole = keep(big.intersect(prism(o.clear > 0 ? keep(prof.offset(o.clear, 'Round', 2, 16)) : prof)));
  const baseOut = solid(M, keep(base.subtract(hole)));
  const upOut = solid(M, keep(up.subtract(keep(under.subtract(pins)))));

  // what is in the joint, for the report
  const bb = prof.bounds(), ext = polys.length ? { s0: bb.min[0], s1: bb.max[0], t0: bb.min[1], t1: bb.max[1] } : null;
  const parts = (m) => { const d = m.decompose(); const k = d.length; d.forEach((x) => x.delete()); return k; };
  const res = { base: baseOut, up: upOut, ext, pinVol: pins.volume(), baseParts: parts(baseOut), upParts: parts(upOut), n, face };
  junk.forEach((x) => { try { x.delete(); } catch (e) { /* already gone */ } });
  return res;
}

// a Manifold without the zero-thickness skins that booleans can leave
function solid(M, m) {
  const d = m.decompose(), k = d.filter((x) => Math.abs(x.volume()) > 1e-3);
  const r = k.length === d.length ? m.translate([0, 0, 0]) : M.Manifold.compose(k);
  d.forEach((x) => x.delete());
  return r;
}

// a Manifold as flat-shaded triangles for the screen: positions and normals, three vertices a triangle
export function triangles(m, flip) {
  const g = m.getMesh(), P = g.vertProperties, np = g.numProp, T = g.triVerts, k = T.length / 3;
  const v = new Float32Array(k * 9), nr = new Float32Array(k * 9);
  for (let i = 0; i < k; i++) {
    const a = T[i * 3] * np, b = T[i * 3 + 1] * np, cc = T[i * 3 + 2] * np;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[cc] - P[a], wy = P[cc + 1] - P[a + 1], wz = P[cc + 2] - P[a + 2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (let j = 0; j < 3; j++) {
      const s = T[i * 3 + j] * np;
      v[i * 9 + j * 3] = P[s]; v[i * 9 + j * 3 + 1] = P[s + 1]; v[i * 9 + j * 3 + 2] = P[s + 2];
      nr[i * 9 + j * 3] = nx; nr[i * 9 + j * 3 + 1] = ny; nr[i * 9 + j * 3 + 2] = nz;
    }
  }
  return { v, nr };
}

// a binary STL of a Manifold, after `turn` (degrees about y), resting on z = 0 and centred on x, y
export function stl(m, turn, name) {
  const t = turn ? m.rotate([0, turn, 0]) : m, b = t.boundingBox();
  const p = t.translate([-(b.min[0] + b.max[0]) / 2, -(b.min[1] + b.max[1]) / 2, -b.min[2]]);
  const g = p.getMesh(), P = g.vertProperties, np = g.numProp, T = g.triVerts, k = T.length / 3;
  const buf = new ArrayBuffer(84 + k * 50), dv = new DataView(buf);
  const head = ('Handmade Encoder: dovetail - ' + (name || '')).slice(0, 79);
  for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i) & 127);
  dv.setUint32(80, k, true);
  for (let i = 0; i < k; i++) {
    const o = 84 + i * 50, a = T[i * 3] * np, bb = T[i * 3 + 1] * np, c = T[i * 3 + 2] * np;
    const ux = P[bb] - P[a], uy = P[bb + 1] - P[a + 1], uz = P[bb + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1;
    dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true);
    [a, bb, c].forEach((s, j) => { dv.setFloat32(o + 12 + j * 12, P[s], true); dv.setFloat32(o + 16 + j * 12, P[s + 1], true); dv.setFloat32(o + 20 + j * 12, P[s + 2], true); });
  }
  if (t !== m) t.delete(); p.delete();
  return buf;
}
