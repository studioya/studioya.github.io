/* The weaving encoder's worker: weaves off the page's own thread, so the page keeps turning while a slider moves. */
importScripts('weave-engine.js?v=5');
onmessage = (ev) => {
  const { seq, o, mask, detail } = ev.data;
  const ink = mask ? (x, y) => { const i = Math.floor(x * mask.sc), j = Math.floor((mask.L - y) * mask.sc); return i >= 0 && j >= 0 && i < mask.W && j < mask.W && mask.a[j * mask.W + i] > 127; } : null;
  const m = WeaveEngine.build(o, ink, detail);
  m.seq = seq; m.rough = detail === 'low'; m.plainOf = !!o.plain;
  postMessage(m, [m.v.buffer, m.nr.buffer, m.f.buffer]);
};
