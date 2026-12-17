/* The dovetail encoder's worker: cuts the two boards with Manifold off the page's own thread, so the page keeps
   turning while a slider moves, and writes the STLs when Save is pressed. */
import Module from './lib/manifold.js';
import { build, triangles, stl } from './dove-engine.js?v=1';

const ready = Module().then((M) => { M.setup(); return M; });
let last = null;                                              // the newest boards, kept for Save

onmessage = async (ev) => {
  const M = await ready, d = ev.data;
  if (d.save) {
    if (!last) return;
    const out = {}, list = [];
    if (d.save !== 'up') { out.base = stl(last.base, 0, d.name + ' base'); list.push(out.base); }
    // the upright is laid on its outer face, where the message is flush, so the letters print on the bed
    if (d.save !== 'base') { out.up = stl(last.up, 180 - last.o.angle, d.name + ' upright'); list.push(out.up); }
    postMessage({ saved: d.save, files: out }, list);
    return;
  }
  try {
    const r = build(M, d.o, d.polys);
    if (last) { last.base.delete(); last.up.delete(); }
    last = { base: r.base, up: r.up, o: d.o };
    const b = triangles(r.base), u = triangles(r.up), bb = r.base.boundingBox(), ub = r.up.boundingBox();
    postMessage({ seq: d.seq, o: d.o, base: b, up: u, ext: r.ext, n: r.n, baseParts: r.baseParts, upParts: r.upParts, pinVol: r.pinVol,
      box: { base: [bb.min, bb.max], up: [ub.min, ub.max] }, baseVol: r.base.volume(), upVol: r.up.volume() },
    [b.v.buffer, b.nr.buffer, u.v.buffer, u.nr.buffer]);
  } catch (e) {
    postMessage({ seq: d.seq, error: String(e && e.message || e) });
  }
};
