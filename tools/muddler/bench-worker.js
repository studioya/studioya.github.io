/* The muddler bench's worker: reads a G-code file once, muddles it with the viewer's engine (muddle-engine.js),
   and sends back the muddled file and its moves, packed for drawing. Nothing leaves the browser. */
importScripts('muddle-engine.js');
let D = null;
function pack(recs) {   // print moves only: where each starts and ends, and its layer
  let n = 0, px = 0, py = 0; for (const r of recs) if (r.k === 1) n++;
  const xyz = new Float32Array(n * 5), lay = new Int32Array(n); let i = 0;
  for (const r of recs) {
    if (r.k === 1) { xyz[i * 5] = px; xyz[i * 5 + 1] = py; xyz[i * 5 + 2] = r.x; xyz[i * 5 + 3] = r.y; xyz[i * 5 + 4] = r.z; lay[i] = r.l; i++; }
    px = r.x; py = r.y;
  }
  return { xyz, lay, n };
}
self.onmessage = (ev) => {
  const { id, text, opts } = ev.data;
  try {
    if (text !== undefined) {
      D = parseG(text);
      if (D.sim) throw new MuddleFail('this file was sliced for a simulated nozzle, for a video only. Slice the model again for a real nozzle.');
      if (D.arcs) throw new MuddleFail(D.arcs + ' arc moves (G2/G3) in the print: turn off arc fitting in the slicer and slice again');
      const p = pack(D.recs);
      self.postMessage({ id, clean: p, layers: D.layers, moves: p.n }, [p.xyz.buffer, p.lay.buffer]);
      return;
    }
    if (!D) throw new MuddleFail('open a G-code file first');
    const r = muddleGcode(D, opts), p = pack(parseG(r.text).recs);
    self.postMessage({ id, mud: p, text: r.text, rep: r.rep, inside: r.inside }, [p.xyz.buffer, p.lay.buffer]);
  } catch (e) {
    self.postMessage({ id, error: e instanceof MuddleFail ? e.message : 'the muddler stopped: ' + (e && e.message || e) });
  }
};
