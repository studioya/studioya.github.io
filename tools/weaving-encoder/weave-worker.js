/* The weaving encoder's worker: weaves off the page's own thread, so the page keeps turning while a slider moves.
   It also makes the STL at full detail when Save is pressed. */
importScripts('weave-engine.js?v=9');
const STL_MOST = 6e6;   // the most triangles an STL gets (about 300MB); past that the strands are made a little coarser
onmessage = (ev) => {
  const { seq, o, mask, detail, rough, stl } = ev.data;
  const ink = mask ? (x, y) => { const i = Math.floor(x * mask.sc), j = Math.floor((mask.L - y) * mask.sc); return i >= 0 && j >= 0 && i < mask.W && j < mask.W && mask.a[j * mask.W + i] > 127; } : null;
  if (stl) {
    const n = WeaveEngine.counts(Object.assign({}, WeaveEngine.DEF, o)).n;
    const m = WeaveEngine.build(o, ink, 6.4 * n * n * 3 * 12 <= STL_MOST ? 'high' : STL_MOST);
    const buf = WeaveEngine.stl(m);
    postMessage({ stl: buf, seq }, [buf]);
    return;
  }
  const m = WeaveEngine.build(o, ink, detail);
  m.seq = seq; m.rough = !!rough; m.plainOf = !!o.plain;
  postMessage(m, [m.v.buffer, m.nr.buffer, m.f.buffer]);
};
