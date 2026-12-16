/* The muddler bench's worker: reads a G-code file once (slicers.js first adds what the engine needs to files from other
   slicers), muddles it with the viewer's engine (muddle-engine.js), and sends back the muddled file and its moves,
   packed for drawing. Nothing leaves the browser. */
importScripts('slicers.js?v=14', 'muddle-engine.js?v=14');
let D = null;
function pack(D) {   // print moves only: where each starts and ends, and its layer
  let n = 0; for (const r of D.recs) if (r.k === 1) n++;
  const xyz = new Float32Array(n * 5), lay = new Int32Array(n); let i = 0;
  for (const r of D.recs) if (r.k === 1) { const p = D.prevOf.get(r.li); xyz[i * 5] = p[0]; xyz[i * 5 + 1] = p[1]; xyz[i * 5 + 2] = r.x; xyz[i * 5 + 3] = r.y; xyz[i * 5 + 4] = r.z; lay[i] = r.l; i++; }
  return { xyz, lay, n };
}
// A draft of the muddle, for the drawing only, while a slider is being dragged: the engine's own shuffle and shift
// (muddleMoves), without writing the G-code out and reading it back. The exact result follows when the slider rests.
function draft(D, o) {
  const toJit = (pct) => Math.floor(pct / 100 / 1e-6 + 0.5) * 1e-6; let j = toJit(+o.jitter);
  if (o.ramp && o.ramp.length) {
    const r = o.ramp.map((q) => [Math.trunc(q[0]), +q[1]]).sort((a, b) => a[0] - b[0]);
    j = (l) => { const L = l + 1; let k = -1; r.forEach((q, i) => { if (q[0] <= L) k = i; });
      return toJit(k < 0 ? r[0][1] : k === r.length - 1 ? r[k][1] : r[k][1] + (r[k + 1][1] - r[k][1]) * (L - r[k][0]) / (r[k + 1][0] - r[k][0])); };
  }
  const S0 = staticOf(D, !!o.skirt), mp = S0.mp, order = muddleMoves(mp, j, 0.01, +o.shift, +o.reach, o.seed, o.direction === 'random' ? 'random' : o.direction === 'gh' ? 'gh' : 'diagonal');
  const kept = o.skirt ? [] : D.recs.filter((r) => r.k === 1 && r.f);       // the skirt or brim, left as sliced
  let n = kept.length; for (const p of mp) if (p.k === 1) n++;
  const xyz = new Float32Array(n * 5), lay = new Int32Array(n); let i = 0, s = 0;
  const put = (x0, y0, x1, y1, z, l) => { xyz[i * 5] = x0; xyz[i * 5 + 1] = y0; xyz[i * 5 + 2] = x1; xyz[i * 5 + 3] = y1; xyz[i * 5 + 4] = z; lay[i] = l; i++; };
  const keep = (upTo) => { for (; s < kept.length && kept[s].l <= upTo; s++) { const r = kept[s], q = D.prevOf.get(r.li); put(q[0], q[1], r.x, r.y, r.z, r.l); } };
  let c = order.length ? D.prevOf.get(mp[order[0]].li) : [0, 0], cx = c[0], cy = c[1];
  for (const q of order) {
    const p = mp[q];
    if (p.k === 1 && p.ext && p.rate > 0 && Math.hypot(p.nx - cx, p.ny - cy) > 1e-3) { keep(p.l - 1); put(cx, cy, p.nx, p.ny, p.zo, p.l); }
    cx = p.nx; cy = p.ny;
  }
  keep(1e9);
  return { xyz: xyz.subarray(0, i * 5).slice(), lay: lay.subarray(0, i).slice(), n: i };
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
  const { id, text, opts, quick } = ev.data;
  try {
    if (text !== undefined) {
      const A = adaptSlicer(text); D = parseG(A.text);
      if (D.sim) throw new MuddleFail('this file was sliced for a simulated nozzle, for a video only. Slice the model again for a real nozzle.');
      if (D.arcs) throw new MuddleFail(D.arcs + ' arc moves (G2/G3) in the print that can’t be read: turn off arc fitting in the slicer and slice again');
      const p = pack(D);
      if (!p.n) throw new MuddleFail('no printing moves found in this file');
      self.postMessage({ id, clean: p, layers: D.layers, moves: p.n, slicer: A.slicer, notes: A.notes, sliced: sliced(D, A.dims) }, [p.xyz.buffer, p.lay.buffer]);
      staticOf(D, false);   // made ready now, so the first drag of a slider doesn't wait for it
      return;
    }
    if (!D) throw new MuddleFail('open a G-code file first');
    if (quick) { const p = draft(D, opts); self.postMessage({ id, mud: p, quick: true }, [p.xyz.buffer, p.lay.buffer]); return; }
    const r = muddleGcode(D, opts), p = pack(parseG(r.text));
    self.postMessage({ id, mud: p, text: r.text, rep: r.rep, inside: r.inside }, [p.xyz.buffer, p.lay.buffer]);
  } catch (e) {
    self.postMessage({ id, error: e instanceof MuddleFail ? e.message : 'the muddler stopped: ' + (e && e.message || e) });
  }
};
