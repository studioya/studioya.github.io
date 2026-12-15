/* The muddler bench's worker: reads a G-code file once (slicers.js first adds what the engine needs to files from other
   slicers), muddles it with the viewer's engine (muddle-engine.js), and sends back the muddled file and its moves,
   packed for drawing. Nothing leaves the browser. */
importScripts('slicers.js?v=2', 'muddle-engine.js?v=2');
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
const median = (a) => { a.sort((p, q) => p - q); return a.length ? a[a.length >> 1] : 0; };
function sliced(D, dims) {   // the bead the file was sliced for: what its comments say, or else measured from its moves
  let layer = dims.layer, width = dims.width;
  if (!layer) { const zs = []; let l = -1, z = 0; for (const r of D.recs) if (r.k === 1 && r.l !== l) { if (l >= 0 && r.z - z > 1e-3) zs.push(+(r.z - z).toFixed(3)); l = r.l; z = r.z; } layer = median(zs) || 0.2; }
  if (!width) {              // from the plastic per millimetre of path: a bead is a rectangle with round ends
    const rates = []; for (const r of D.recs) if (r.k === 1 && r.rate > 0) rates.push(r.rate);
    const area = median(rates) * Math.PI * dims.filament * dims.filament / 4; width = area > 0 ? area / layer + layer * (1 - Math.PI / 4) : 0;
    if (!(width > 0.1 && width < 3)) width = dims.nozzle ? dims.nozzle + 0.02 : 0.45;
  }
  return { nozzle: dims.nozzle || 0, layer: +layer.toFixed(3), width: +width.toFixed(2) };
}
self.onmessage = (ev) => {
  const { id, text, opts } = ev.data;
  try {
    if (text !== undefined) {
      const A = adaptSlicer(text); D = parseG(A.text);
      if (D.sim) throw new MuddleFail('this file was sliced for a simulated nozzle, for a video only. Slice the model again for a real nozzle.');
      if (D.arcs) throw new MuddleFail(D.arcs + ' arc moves (G2/G3) in the print that can’t be read: turn off arc fitting in the slicer and slice again');
      const p = pack(D.recs);
      if (!p.n) throw new MuddleFail('no printing moves found in this file');
      self.postMessage({ id, clean: p, layers: D.layers, moves: p.n, slicer: A.slicer, notes: A.notes, sliced: sliced(D, A.dims) }, [p.xyz.buffer, p.lay.buffer]);
      return;
    }
    if (!D) throw new MuddleFail('open a G-code file first');
    const r = muddleGcode(D, opts), p = pack(parseG(r.text).recs);
    self.postMessage({ id, mud: p, text: r.text, rep: r.rep, inside: r.inside }, [p.xyz.buffer, p.lay.buffer]);
  } catch (e) {
    self.postMessage({ id, error: e instanceof MuddleFail ? e.message : 'the muddler stopped: ' + (e && e.message || e) });
  }
};
