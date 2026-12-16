/* The weaving encoder's engine: Yarden's weave.gh (Grasshopper, 2022) rebuilt in plain JavaScript.
   What the definition does, step by step, and how it is done here:
   1. A square of side L is cut into N strands each way, N = 2 × round(L / (D + gap) / 2), so the count is always even.
      The warp runs along X at y = j·s, the weft along Y at x = (k + ½)·s, s = L / N (the .gh rotates the warp 90°
      about its centre, which lands the weft half a step over, on the warp's cell centres).
   2. Each strand gets a point at every crossing, lifted by +wave or −wave in turn (Pufferfish, Curve Wave Points);
      every other strand starts on the other side, and the weft is always opposite the warp: a plain weave.
   3. The first and last point of each strand are laid flat at z = 0 ("PLANE ENDS").
   4. The message is set in Rubik, turned (45° in the file), centred on the square (capitals 44mm tall: the file scales its
      text by 50, which in its renders comes out at about 44mm here; bold by default, because the file's
      regular strokes are about one strand wide and break up on the grid), and every crossing inside a letter
      is pressed flat: the weft to the top, the warp to the bottom, so inside the letters the weft floats ("CHOOSE SHAPE").
      With "letters float" off it works the other way round: the background floats and the letters stay woven.
   5. The points are joined into a polyline, its corners filleted (BUMP), and an ellipse D wide and D / flat thick is swept
      along it. The outermost strand on each side is dropped.
   6. Optional: the block under the weave (the .gh's box: the weave's bounding box, 3.5mm lower, 1.049× wider, 7× deeper).
   Added on the web, not in the .gh: "hand drift" nudges every crossing by a seeded random amount, as the 2022 notes wanted.
   The .gh's legs (strands bent down over the block's edge) are not ported. */
(function (root) {
  'use strict';

  const DEF = { L: 320, D: 4, gap: 1.5, flat: 3, wave: 1, bump: 5.212, text: 'HANDMADE', size: 44, angle: 45, weight: 700,
    float: true, plain: false, drift: 0, seed: 7, base: true };

  function counts(o) {
    const n = 2 * Math.round(o.L / (o.D + o.gap) / 2);
    return { n: Math.max(4, n), s: o.L / Math.max(4, n) };
  }

  // a seeded random number in [-1, 1]
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2147483648 - 1; };
  }

  // the over/under map: which crossings the message presses flat. mask(k, j) is true inside a letter.
  // `ink` is a function (x, y) -> bool supplied by the page (the text drawn on a canvas); without it, no message.
  function grid(o, ink) {
    const { n, s } = counts(o);
    const inside = new Uint8Array(n * n);   // [k + j·n], crossing of weft k and warp j at (x_k, y_j)
    if (ink && !o.plain) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
      const hit = ink((k + 0.5) * s, j * s);
      inside[k + j * n] = (hit === o.float) ? 1 : 0;
    }
    return { n, s, inside };
  }

  // heights at crossing (k, j), before ends and message: the warp's, the weft's is its negative
  const warpZ = (k, j, w) => ((k + j) & 1 ? -w : w);

  // the strands' centre lines, as point lists: warp j over k, weft k over j
  function strands(o, g) {
    const { n, s, inside } = g, w = o.wave, R = rng(o.seed), dr = o.drift;
    const lat = Math.min(o.gap / 2, s / 4) * dr, up = w * 0.35 * dr;   // the most a crossing drifts: sideways, and up or down
    const jx = new Float32Array(n * n), jy = new Float32Array(n * n), jzw = new Float32Array(n * n), jzf = new Float32Array(n * n);
    if (dr > 0) for (let i = 0; i < n * n; i++) { jx[i] = R() * lat; jy[i] = R() * lat; jzw[i] = R() * up; jzf[i] = R() * up; }
    const warp = [], weft = [];
    for (let j = 1; j < n - 1; j++) {             // the outermost warp strands are dropped (Cull Index in the .gh)
      const p = [];
      for (let k = 0; k < n; k++) {
        const i = k + j * n;
        let z = warpZ(k, j, w) + jzw[i];
        if (k === 0 || k === n - 1) z = 0;
        if (inside[i]) z = -w;
        p.push([(k + 0.5) * s, j * s + jy[i], z]);
      }
      warp.push({ p, side: [0, 1, 0], j });
    }
    for (let k = 1; k < n - 1; k++) {
      const p = [];
      for (let j = 0; j < n; j++) {
        const i = k + j * n;
        let z = -warpZ(k, j, w) + jzf[i];
        if (j === 0 || j === n - 1) z = 0;
        if (inside[i]) z = w;
        p.push([(k + 0.5) * s + jx[i], j * s, z]);
      }
      weft.push({ p, side: [1, 0, 0], k });
    }
    return { warp, weft };
  }

  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, f) => [a[0] * f, a[1] * f, a[2] * f];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = (a) => Math.sqrt(dot(a, a));
  const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // Grasshopper's Fillet on a polyline: every corner becomes an arc of radius R, smaller where the legs are too short
  function fillet(P, R) {
    if (!(R > 0) || P.length < 3) return P.slice();
    const out = [P[0]];
    for (let i = 1; i < P.length - 1; i++) {
      const A = sub(P[i - 1], P[i]), B = sub(P[i + 1], P[i]), la = len(A), lb = len(B);
      const a = mul(A, 1 / la), b = mul(B, 1 / lb), c = Math.max(-1, Math.min(1, dot(a, b)));
      const al = Math.acos(c), th = Math.PI - al;               // the angle at the corner, and how far the strand turns
      if (th < 1e-3) { out.push(P[i]); continue; }
      let d = R / Math.tan(al / 2);
      d = Math.min(d, la / 2, lb / 2);
      const r = d * Math.tan(al / 2), bis = unit(add(a, b)), C = add(P[i], mul(bis, r / Math.sin(al / 2)));
      const T1 = add(P[i], mul(a, d)), T2 = add(P[i], mul(b, d)), v1 = sub(T1, C), v2 = sub(T2, C);
      const m = Math.max(2, Math.ceil(th / 0.22));
      for (let q = 0; q <= m; q++) {                             // slerp between the two radii
        const t = q / m, s0 = Math.sin((1 - t) * th) / Math.sin(th), s1 = Math.sin(t * th) / Math.sin(th);
        out.push(add(C, add(mul(v1, s0), mul(v2, s1))));
      }
    }
    out.push(P[P.length - 1]);
    return out;
  }

  // Sweep1: an ellipse D wide (across the strand, level) and D / flat thick, swept along the filleted line, capped
  function sweep(M, P, side, a, b, segs) {
    const base = M.v.length / 3, ring = segs, T = [];
    for (let i = 0; i < P.length; i++) T.push(unit(sub(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)])));
    for (let i = 0; i < P.length; i++) {
      let up = unit(cross(side, T[i])); if (up[2] < 0) up = mul(up, -1);
      const sd = unit(cross(T[i], up));
      for (let q = 0; q < ring; q++) {
        const f = q / ring * Math.PI * 2, cs = Math.cos(f), sn = Math.sin(f);
        M.v.push(P[i][0] + sd[0] * a * cs + up[0] * b * sn, P[i][1] + sd[1] * a * cs + up[1] * b * sn, P[i][2] + sd[2] * a * cs + up[2] * b * sn);
        const nn = unit(add(mul(sd, cs / a), mul(up, sn / b)));
        M.n.push(nn[0], nn[1], nn[2]);
      }
    }
    for (let i = 0; i < P.length - 1; i++) for (let q = 0; q < ring; q++) {
      const A = base + i * ring + q, B = base + i * ring + (q + 1) % ring, C = A + ring, D = B + ring;
      M.f.push(A, C, B, B, C, D);
    }
    for (const e of [0, P.length - 1]) {                         // flat caps, each with its own centre and normal
      const c = M.v.length / 3, nn = e ? T[e] : mul(T[0], -1);
      M.v.push(P[e][0], P[e][1], P[e][2]); M.n.push(nn[0], nn[1], nn[2]);
      const st = M.v.length / 3;
      for (let q = 0; q < ring; q++) { const o = (base + e * ring + q) * 3; M.v.push(M.v[o], M.v[o + 1], M.v[o + 2]); M.n.push(nn[0], nn[1], nn[2]); }
      for (let q = 0; q < ring; q++) { const A = st + q, B = st + (q + 1) % ring; if (e) M.f.push(c, A, B); else M.f.push(c, B, A); }
    }
  }

  function box(M, x0, y0, z0, x1, y1, z1) {
    const F = [[[0, 0, -1], [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]]], [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
      [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]], [[0, 1, 0], [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]],
      [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]], [[1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]]];
    for (const [nn, q] of F) {
      const b = M.v.length / 3;
      for (const p of q) { M.v.push(p[0], p[1], p[2]); M.n.push(nn[0], nn[1], nn[2]); }
      M.f.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }

  // everything: the mesh (positions, normals, triangles), where the weave and the block start in it, and the numbers
  function build(opt, ink, detail) {
    const o = Object.assign({}, DEF, opt), g = grid(o, ink), st = strands(o, g);
    const segs = detail === 'low' ? 8 : 12, a = o.D / 2, b = o.D / 2 / Math.max(1, o.flat);
    const M = { v: [], n: [], f: [] };
    let zmin = Infinity, zmax = -Infinity;
    for (const set of [st.warp, st.weft]) for (const t of set) {
      const P = fillet(t.p, o.bump);
      for (const p of P) { zmin = Math.min(zmin, p[2] - b); zmax = Math.max(zmax, p[2] + b); }
      sweep(M, P, t.side, a, b, segs);
    }
    const weaveTris = M.f.length / 3;
    let block = null;
    if (o.base) {                                                // the .gh's box, without its 3mm fillet
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;   // the weave's bounding box
      for (let i = 0; i < M.v.length; i += 3) { x0 = Math.min(x0, M.v[i]); x1 = Math.max(x1, M.v[i]); y0 = Math.min(y0, M.v[i + 1]); y1 = Math.max(y1, M.v[i + 1]); }
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2 * 1.049, hy = (y1 - y0) / 2 * 1.049;
      const top = zmax - 3.5, depth = (zmax - zmin) * 7;
      block = [cx - hx, cy - hy, top - depth, cx + hx, cy + hy, top];
      box(M, ...block);
    }
    let over = 0, pressed = 0;
    const draft = new Uint8Array((g.n - 2) * (g.n - 2));         // 1 where the weft is on top, for the weaving draft
    for (let j = 1; j < g.n - 1; j++) for (let k = 1; k < g.n - 1; k++) {
      const i = k + j * g.n, top = g.inside[i] ? 1 : (warpZ(k, j, 1) < 0 ? 1 : 0);
      draft[(k - 1) + (j - 1) * (g.n - 2)] = top; over += top; pressed += g.inside[i];
    }
    return { o, n: g.n, s: g.s, v: new Float32Array(M.v), nr: new Float32Array(M.n), f: new Uint32Array(M.f), weaveTris, block,
      draft, pressed, zmin, zmax, strands: (g.n - 2) * 2 };
  }

  // a binary STL of the mesh, in millimetres
  function stl(m) {
    const t = m.f.length / 3, buf = new ArrayBuffer(84 + t * 50), dv = new DataView(buf);
    const head = 'Handmade Encoder: weave. yardenamir.com/tools/weaving-encoder/';
    for (let i = 0; i < head.length && i < 80; i++) dv.setUint8(i, head.charCodeAt(i));
    dv.setUint32(80, t, true);
    let o = 84;
    for (let i = 0; i < t; i++) {
      const A = m.f[i * 3] * 3, B = m.f[i * 3 + 1] * 3, C = m.f[i * 3 + 2] * 3, V = m.v;
      const u = [V[B] - V[A], V[B + 1] - V[A + 1], V[B + 2] - V[A + 2]], w = [V[C] - V[A], V[C + 1] - V[A + 1], V[C + 2] - V[A + 2]], nn = unit(cross(u, w));
      dv.setFloat32(o, nn[0], true); dv.setFloat32(o + 4, nn[1], true); dv.setFloat32(o + 8, nn[2], true); o += 12;
      for (const X of [A, B, C]) { dv.setFloat32(o, V[X], true); dv.setFloat32(o + 4, V[X + 1], true); dv.setFloat32(o + 8, V[X + 2], true); o += 12; }
      o += 2;
    }
    return buf;
  }

  // the weaving draft as SVG: one square per crossing, ink where the weft lies on top
  function svg(m) {
    const n = m.n - 2, c = 10, pad = 20, W = n * c + pad * 2;
    let p = '';
    for (let j = 0; j < n; j++) {
      let run = -1;
      for (let k = 0; k <= n; k++) {
        const on = k < n && m.draft[k + (n - 1 - j) * n];
        if (on && run < 0) run = k;
        if (!on && run >= 0) { p += 'M' + (pad + run * c) + ' ' + (pad + j * c) + 'h' + (k - run) * c + 'v' + c + 'h-' + (k - run) * c + 'z'; run = -1; }
      }
    }
    return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + W + '" viewBox="0 0 ' + W + ' ' + W + '">' +
      '<title>Weaving draft: ' + n + ' × ' + n + ' crossings, ink where the weft lies on top</title>' +
      '<rect width="' + W + '" height="' + W + '" fill="#fff"/><path d="' + p + '" fill="#262422"/>' +
      '<rect x="' + pad + '" y="' + pad + '" width="' + n * c + '" height="' + n * c + '" fill="none" stroke="#262422" stroke-width="1"/></svg>\n';
  }

  const api = { DEF, counts, grid, strands, fillet, build, stl, svg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WeaveEngine = api;
})(this);
