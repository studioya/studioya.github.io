/* The dovetail encoder's engine, rebuilt from Yarden Amir's Grasshopper file "004 - digital dovetail.gh".

   Two boards meet at a corner. The base lies flat; the upright stands on it, its outer face flush with the end of the
   base. Where the two overlap, the joint is cut as the message, set in letters (the file can also cut a row of curved
   tails; the page leaves those out). The letters belong to the upright and run through the base's end, so the message shows on the outer face in
   the upright's material. The base gets the matching holes. Slide the upright in from the outer face to assemble.

   As in the file: each board is LENGTH long; the upright is centred on the base's middle, turned to the angle, cut at
   the base's underside; the base is cut at the upright's outer face. In the joint's own plane, s runs along the
   joint (0..WIDTH) and t up the base (0 at its underside). It runs in a worker with Manifold, or in Node for tests. */

export const DEF = {
  text: 'HANDMADE', size: 6.5, stretch: 1.1, lift: 0.8, track: 1.4,
  L: 108.7, W: 63.7, T1: 11.25, T2: 11.25, angle: 90,
  clear: 0.1, grain: 0.3,
};

const rad = Math.PI / 180;

// both boards, cut. `M` is the initialised Manifold module, `letters` the message's outlines in (s, t) millimetres.
export function build(M, o, letters) {
  const { Manifold, CrossSection } = M, junk = [];
  const keep = (x) => { junk.push(x); return x; };
  const L = o.L, W = o.W, T1 = o.T1, T2 = o.T2, th = o.angle * rad;
  const n = [Math.sin(th), 0, Math.cos(th)], c = [L / 2, W / 2, T1 / 2];
  const face = n[0] * c[0] + n[2] * c[2] + T2 / 2;                            // the upright's outer face: n.p = face

  const base = keep(keep(Manifold.cube([L, W, T1])).trimByPlane([-n[0], 0, -n[2]], -face));
  const up = keep(keep(keep(keep(Manifold.cube([T2, W, L])).translate([-T2 / 2, 0, -L / 2])).rotate([0, o.angle - 90, 0]).translate([c[0], 0, c[2]])).trimByPlane([0, 0, 1], 0));

  // the joint's profile, then a prism of it along x, through everything. A font's own outlines fill by winding;
  // outlines traced from a drawing of the text alternate, outline then hole. The file's 0.1mm OFFSET group pushes
  // outlines out and holes in; mitred corners keep the outline as light as the font drew it.
  const polys = letters || [];
  if (!polys.length) {                                   // no words: just the two boards
    const bo = solid(M, base), uo = solid(M, keep(up.trimByPlane([0, 0, 1], T1)));
    const res = { base: bo.m, up: uo.m, ext: null, pinVol: 0, baseParts: bo.parts, upParts: uo.parts, n, face };
    junk.forEach((x) => { try { x.delete(); } catch (e) { /* already gone */ } });
    return res;
  }
  const prof = keep(keep(new CrossSection(polys, o.fill || 'NonZero')).offset(0.1, 'Miter', 2));
  // The upright is a slab between its inner and outer faces, so the part of the prism inside it needs no boolean:
  // extrude the outline along x for the slab's width at that angle (T2 / sin), then shear it so it leans with the
  // upright (x falls by t / tan for every t up). The pins are that, above the floor; the holes in the base the same
  // from the clearance's wider outline, 1mm past the outer face and below the floor (a cut exactly on a face leaves a skin).
  const sn = Math.sin(th), cot = Math.cos(th) / sn, x0 = (face - T2) / sn;
  const above = (cs, low) => keep(cs.intersect(keep(CrossSection.square([W + 4 + 2 * T1, 4 * (T1 + T2) + 40]).translate([-2 - T1, low]))));
  const slab = (cs, len) => keep(keep(cs.extrude(len)).transform([0, 1, 0, 0, -cot, 0, 1, 0, 1, 0, 0, 0, x0, 0, 0, 1]));
  const pins = slab(above(prof, 0), T2 / sn);
  const hole = slab(above(o.clear > 0 ? keep(prof.offset(o.clear, 'Miter', 2)) : prof, -1), (T2 + 1) / sn);
  // below the base's top the upright sits inside the base, so what it keeps is the board above the base, and the pins
  const bo = solid(M, keep(base.subtract(hole))), uo = solid(M, keep(keep(up.trimByPlane([0, 0, 1], T1)).add(pins)));

  // what is in the joint, for the report
  const bb = prof.bounds(), ext = polys.length ? { s0: bb.min[0], s1: bb.max[0], t0: bb.min[1], t1: bb.max[1] } : null;
  const res = { base: bo.m, up: uo.m, ext, pinVol: pins.volume(), baseParts: bo.parts, upParts: uo.parts, n, face };
  junk.forEach((x) => { try { x.delete(); } catch (e) { /* already gone */ } });
  return res;
}

// wood grain, as printed plastic can carry it: thin grooves along the board (u) that wander across it (w), like
// latewood lines on a flat-sawn board. 0 between the lines, 1 at the bottom of a groove. The page's shader draws the
// same function (dove.js), so the screen shows what the STL will have.
export function grain(u, w) {
  const v = w + 1.6 * Math.sin(u * 0.045 + w * 0.03) + 0.7 * Math.sin(u * 0.11 - w * 0.07 + 1.3) + 0.25 * Math.sin(u * 0.31 + 2.1);
  const r = v / (2.3 + 0.6 * Math.sin(w * 0.09 + 0.5));
  const f = r - Math.floor(r) - 0.5;
  return Math.exp(-(f * f) / 0.018);
}

// growth rings on a board's cut end, as on a flat-sawn board: arcs around a pith 22mm past one face, at the grain's
// own spacing and with the same groove. a runs across the board's width (0..W), s through its thickness from that face.
export function rings(a, s, W) {
  const x = a - 0.4 * W, y = s + 22;
  let r = Math.hypot(x, y); r += 0.35 * Math.sin(Math.atan2(x, y) * 7 + 1.1) + 0.2 * Math.sin(r * 0.7);
  const f = r / 2.3 - Math.floor(r / 2.3) - 0.5;
  return Math.exp(-(f * f) / 0.018);
}
// where the upright's top end is, along the board (the direction its grain runs)
export const uprightTop = (o) => { const th = o.angle * rad; return -Math.cos(th) * o.L / 2 + Math.sin(th) * o.T1 / 2 + o.L / 2; };

// the grain pressed `o.grain` mm into the faces that show and print facing up: the base's top, and the upright's outer
// face above the base. The surface is first divided finely enough to carry it. Only for the STL; the screen shades it.
export function grained(m, which, o) {
  if (!(o.grain > 0)) return m.translate([0, 0, 0]);
  const th = o.angle * rad, n = [Math.sin(th), 0, Math.cos(th)], d = [-Math.cos(th), 0, Math.sin(th)];
  const face = n[0] * o.L / 2 + n[2] * o.T1 / 2 + o.T2 / 2, e = 1e-4, k = o.grain, top = uprightTop(o), W = o.W;
  const fine = m.refineToLength(0.35);
  const out = fine.warpBatch((P, count) => {
    for (let i = 0; i < count * 3; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      if (which === 'base') {
        let px = x, pz = z;
        if (z > o.T1 - e) pz -= k * grain(x, y);                               // long grain on the top
        if (x < e) px += k * rings(y, z, W);                                    // rings on the far end
        if (n[0] * x + n[2] * z > face - e) { const g = k * rings(y, z, W); px -= n[0] * g; pz -= n[2] * g; }   // and on the end in the joint
        P[i] = px; P[i + 2] = pz;
      } else {
        const u = d[0] * x + d[2] * z, t = n[0] * x + n[2] * z;
        let px = x, pz = z;
        if (t > face - e) { const g = k * grain(u, y); px -= n[0] * g; pz -= n[2] * g; }   // the front, and the letters' ends
        if (u > top - e) { const g = k * rings(y, t - (face - o.T2), W); px -= d[0] * g; pz -= d[2] * g; }   // rings on the top end
        P[i] = px; P[i + 2] = pz;
      }
    }
  });
  fine.delete();
  return out;
}

// a Manifold without the zero-thickness skins that booleans can leave, and how many separate pieces it is
function solid(M, m) {
  const d = m.decompose(), k = d.filter((x) => Math.abs(x.volume()) > 1e-3);
  const r = k.length === d.length ? m.translate([0, 0, 0]) : M.Manifold.compose(k);
  d.forEach((x) => x.delete());
  return { m: r, parts: k.length };
}

// a Manifold as flat-shaded triangles for the screen: positions and normals, three vertices a triangle
// the creases of a solid (faces meeting at more than about 25°) as line segments: drawn over both pieces so their
// border shows when they are the same colour. Corners are matched by position, so seams in the mesh don't count.
export function creases(m, deg = 25) {
  const g = m.getMesh(), P = g.vertProperties, np = g.numProp, T = g.triVerts, k = T.length / 3, lim = Math.cos(deg * rad);
  const id = new Map(), at = new Int32Array(P.length / np), N = new Float32Array(k * 3), seen = new Map(), out = [];
  for (let i = 0; i < at.length; i++) {
    const key = Math.round(P[i * np] * 1e4) + ',' + Math.round(P[i * np + 1] * 1e4) + ',' + Math.round(P[i * np + 2] * 1e4);
    let j = id.get(key); if (j === undefined) { j = i; id.set(key, j); } at[i] = j;
  }
  for (let i = 0; i < k; i++) {
    const a = T[i * 3] * np, b = T[i * 3 + 1] * np, c = T[i * 3 + 2] * np;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1;
    N[i * 3] = nx / l; N[i * 3 + 1] = ny / l; N[i * 3 + 2] = nz / l;
    for (let j = 0; j < 3; j++) {
      const p = at[T[i * 3 + j]], q = at[T[i * 3 + (j + 1) % 3]], key = p < q ? p * 4194304 + q : q * 4194304 + p;
      const o = seen.get(key);
      if (o === undefined) { seen.set(key, i); continue; }
      seen.delete(key);
      if (N[o * 3] * N[i * 3] + N[o * 3 + 1] * N[i * 3 + 1] + N[o * 3 + 2] * N[i * 3 + 2] < lim) out.push(p, q);
    }
  }
  for (const [key] of seen) out.push(Math.floor(key / 4194304), key % 4194304);   // open edges, if any
  const v = new Float32Array(out.length * 3);
  out.forEach((i, j) => { v[j * 3] = P[i * np]; v[j * 3 + 1] = P[i * np + 1]; v[j * 3 + 2] = P[i * np + 2]; });
  return v;
}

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
