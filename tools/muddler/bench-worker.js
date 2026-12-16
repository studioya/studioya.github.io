/* The muddler bench's worker: reads a G-code file once (slicers.js first adds what the engine needs to files from other
   slicers), muddles it with the viewer's engine (muddle-engine.js), and sends back the muddled file and its moves,
   packed for drawing. Nothing leaves the browser. */
importScripts('slicers.js?v=25', 'muddle-engine.js?v=25');
let D = null, A = null, LINES = null;
function pack(D) {   // print moves only: where each starts and ends, and its layer
  const r = D.recs; let n = 0; for (let q = 0; q < r.n; q++) if (r.k[q] === 1) n++;
  const xyz = new Float32Array(n * 5), lay = new Int32Array(n); let i = 0;
  for (let q = 0; q < r.n; q++) if (r.k[q] === 1) { const li = r.li[q]; xyz[i * 5] = D.prevX[li]; xyz[i * 5 + 1] = D.prevY[li]; xyz[i * 5 + 2] = r.x[q]; xyz[i * 5 + 3] = r.y[q]; xyz[i * 5 + 4] = r.z[q]; lay[i] = r.l[q]; i++; }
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
  const S0 = staticOf(D, !!o.skirt), mp = S0.mp, R = D.recs, order = muddleMoves(mp, j, 0.01, +o.shift, +o.reach, o.seed, o.direction === 'random' ? 'random' : o.direction === 'gh' ? 'gh' : 'diagonal');
  const kept = []; if (!o.skirt) for (let q = 0; q < R.n; q++) if (R.k[q] === 1 && R.f[q]) kept.push(q);       // the skirt or brim, left as sliced
  let n = kept.length; for (let q = 0; q < mp.n; q++) if (mp.k[q] === 1) n++;
  const xyz = new Float32Array(n * 5), lay = new Int32Array(n); let i = 0, s = 0;
  const put = (x0, y0, x1, y1, z, l) => { xyz[i * 5] = x0; xyz[i * 5 + 1] = y0; xyz[i * 5 + 2] = x1; xyz[i * 5 + 3] = y1; xyz[i * 5 + 4] = z; lay[i] = l; i++; };
  const keep = (upTo) => { for (; s < kept.length && R.l[kept[s]] <= upTo; s++) { const q = kept[s], li = R.li[q]; put(D.prevX[li], D.prevY[li], R.x[q], R.y[q], R.z[q], R.l[q]); } };
  let cx = 0, cy = 0; if (order.length) { const li = mp.li[order[0]]; cx = D.prevX[li]; cy = D.prevY[li]; }
  for (let u = 0; u < mp.n; u++) {
    const q = order[u], nx = mp.nx[q], ny = mp.ny[q];
    if (mp.k[q] === 1 && mp.ext[q] && mp.rate[q] > 0 && Math.hypot(nx - cx, ny - cy) > 1e-3) { keep(mp.l[q] - 1); put(cx, cy, nx, ny, mp.z[q], mp.l[q]); }
    cx = nx; cy = ny;
  }
  keep(1e9);
  return { xyz: xyz.subarray(0, i * 5).slice(), lay: lay.subarray(0, i).slice(), n: i };
}
const median = (a) => { a.sort((p, q) => p - q); return a.length ? a[a.length >> 1] : 0; };
function sliced(D, dims) {   // the bead the file was sliced for: what its comments say, or else measured from its moves
  let layer = dims.layer, width = dims.width; const r = D.recs;
  if (!layer) { const zs = []; let l = -1, z = 0; for (let q = 0; q < r.n; q++) if (r.k[q] === 1 && r.l[q] !== l) { if (l >= 0 && r.z[q] - z > 1e-3) zs.push(+(r.z[q] - z).toFixed(3)); l = r.l[q]; z = r.z[q]; } layer = median(zs) || 0.2; }
  if (!width) {              // from the plastic per millimetre of path: a bead is a rectangle with round ends
    const rates = []; for (let q = 0; q < r.n; q++) if (r.k[q] === 1 && r.rate[q] > 0) rates.push(r.rate[q]);
    const area = median(rates) * Math.PI * dims.filament * dims.filament / 4; width = area > 0 ? area / layer + layer * (1 - Math.PI / 4) : 0;
    if (!(width > 0.1 && width < 3)) width = dims.nozzle ? dims.nozzle + 0.02 : 0.45;
  }
  return { nozzle: dims.nozzle || 0, layer: +layer.toFixed(3), width: +width.toFixed(2) };
}
// the file, read: its clean moves go to the page. arcs: how many were straightened first, with the page's two settings
function load(id, text, arcs) {
  D = parseG(text); if (arcs) D.straightened = arcs;
  if (D.sim) throw new MuddleFail('this file was sliced for a simulated nozzle, for a video only. Slice the model again for a real nozzle.');
  if (D.arcs) throw new MuddleFail(D.arcs + ' arc moves (G2/G3) in the print give no centre (I, J), so they can’t be straightened: turn off arc fitting in the slicer and slice again');
  const p = pack(D);
  if (!p.n) throw new MuddleFail('no printing moves found in this file');
  const notes = A.notes.slice(); if (arcs) notes.push(arcs.toLocaleString('en') + ' arcs converted to straight moves');
  self.postMessage({ id, clean: p, layers: D.layers, moves: p.n, slicer: A.slicer, notes, sliced: sliced(D, A.dims) }, [p.xyz.buffer, p.lay.buffer]);
  staticOf(D, false);   // made ready now, so the first drag of a slider doesn't wait for it
}
self.onmessage = (ev) => {
  const { id, text, arc, opts, quick } = ev.data;
  try {
    if (text !== undefined) {
      A = adaptSlicer(text); D = null; LINES = A.text.match(/[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+$/g) || [];
      const seen = []; unarc(LINES, undefined, undefined, seen);
      if (seen.length) { self.postMessage({ id, arcs: Float64Array.from(seen) }); return; }   // the page asks before any arc is converted
      LINES = null; load(id, A.text, 0); return;
    }
    if (arc) {
      if (!LINES) throw new MuddleFail('open a G-code file first');
      const r = unarc(LINES, +arc.tol, arc.len > 0 ? +arc.len : Infinity); LINES = null;
      load(id, r.lines.join(''), r.n); return;
    }
    if (!D) throw new MuddleFail('open a G-code file first');
    if (quick) { const p = draft(D, opts); self.postMessage({ id, mud: p, quick: true }, [p.xyz.buffer, p.lay.buffer]); return; }
    const r = muddleGcode(D, opts), p = pack(parseG(r.text));
    self.postMessage({ id, mud: p, text: r.text, rep: r.rep, inside: r.inside }, [p.xyz.buffer, p.lay.buffer]);
  } catch (e) {
    self.postMessage({ id, error: e instanceof MuddleFail ? e.message : 'the muddler stopped: ' + (e && e.message || e) });
  }
};
