/* The dovetail encoder's worker: cuts the two boards with Manifold off the page's own thread, so the page keeps
   turning while a slider moves, and writes the STLs when Save is pressed. */
import Module from './lib/manifold.js';
import { build, triangles, creases, stl, grained } from './dove-engine.js?v=6';

const ready = Module().then((M) => { M.setup(); return M; });
let last = null;                                              // the newest boards, kept for Save

onmessage = async (ev) => {
  const M = await ready, d = ev.data;
  if (d.save) {
    if (!last) return;
    const out = {}, list = [];
    const one = (which, turn, label) => { const g = grained(last[which], which, last.o); const b = stl(g, turn, d.name + ' ' + label); g.delete(); list.push(b); return b; };
    if (d.save !== 'up') out.base = one('base', 0, 'base');
    // the upright is laid on its back (the inner face), so its grained outer face prints facing up; the letters are
    // flush with both faces, so they print on the bed either way
    if (d.save !== 'base') out.up = one('up', -last.o.angle, 'upright');
    postMessage({ saved: d.save, files: out }, list);
    return;
  }
  try {
    const r = build(M, d.o, d.polys);
    if (last) { last.base.delete(); last.up.delete(); }
    last = { base: r.base, up: r.up, o: d.o };
    const b = triangles(r.base), u = triangles(r.up); b.e = creases(r.base); u.e = creases(r.up); const bb = r.base.boundingBox(), ub = r.up.boundingBox();
    postMessage({ seq: d.seq, o: d.o, base: b, up: u, ext: r.ext, n: r.n, baseParts: r.baseParts, upParts: r.upParts, pinVol: r.pinVol,
      face: r.face, box: { base: [bb.min, bb.max], up: [ub.min, ub.max] }, baseVol: r.base.volume(), upVol: r.up.volume() },
    [b.v.buffer, b.nr.buffer, b.e.buffer, u.v.buffer, u.nr.buffer, u.e.buffer]);
  } catch (e) {
    postMessage({ seq: d.seq, error: String(e && e.message || e) });
  }
};
