/* The G-code muddler's engine, copied unchanged from the U1 viewer (index.html, the #muddle-src block).
   Do not edit it here: copy it again with _tools/site2_tools.py <repo> --engine <the viewer's index.html>. */
/* The G-code muddler, in the page: a line-for-line port of launcher/muddle.py (the gcode-muddler skill's
   engine, itself a port of Reel Studio's muddle()), for the live preview. Same random sequence, order and
   number formatting, so it writes the same file the skill does. Website settings: 1% gauge, no point
   spacing, no thinning. Runs as a worker: post {text, opts}, get back {text, rep} or {error}. */
const MUDDLE_MOD = 2147483647, KEEP_CAP = 1.5;
const PACK_NUM = /([XYZE])(-?\d*\.?\d+)/g, WORD = /([A-Za-z])(-?[\d.]*)/g;
const MOVE = /^G0?[01](?!\d)/, ARC = /^G0?[23](?!\d)/;
class MuddleFail extends Error {}
const jround = (v) => Math.floor(v + 0.5);
// Python's f'{v:.{nd}f}': correctly rounded, ties to even
function pyFixed(v, nd) {
  const s = v.toFixed(nd), p = Math.pow(10, nd), y = Math.abs(v) * p, fl = Math.floor(y);
  if (y - fl === 0.5 && (2 * fl + 1) / (2 * p) === Math.abs(v) && fl % 2 === 0) {  // an exact tie: toFixed rounds up, Python to even
    const t = (fl / p).toFixed(nd); return v < 0 ? '-' + t : t;
  }
  return s;
}
function num(v, nd) {
  let s = pyFixed(v, nd);
  if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return (s === '' || s === '-0') ? '0' : s;
}
const pyG = (v) => String(+v.toPrecision(6));
const findall = (re, s) => { re.lastIndex = 0; const out = []; let m; while ((m = re.exec(s))) { out.push([m[1], m[2]]); if (m[0] === '') re.lastIndex++; } return out; };
const eolOf = (raw) => raw.endsWith('\r\n') ? '\r\n' : '\n';
const pyStrip = (s) => s.replace(/^[\s]+|[\s]+$/g, '');

function parseG(text) {
  const lines = text.match(/[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+$/g) || [];
  let x = 0, y = 0, z = 0, eReg = 0, rel = false, layer = -1, started = false, feat = 0, feed = 0;
  let first = null, arcs = 0, sim = false, area = null;
  const recs = [], N = lines.length, relAt = new Array(N + 1), eregAt = new Float64Array(N + 1), deOf = new Map(), prevOf = new Map();
  for (let li = 0; li < N; li++) {
    const raw = lines[li];
    relAt[li] = rel; eregAt[li] = eReg;
    if (li < 5 && raw.includes('Reel Studio') && raw.includes('SIMULATED')) sim = true;
    if (raw.startsWith('; printable_area = ')) {
      const pts = raw.split('=').slice(1).join('=').trim().split(',').filter(p => p.includes('x')).map(p => p.split('x').map(parseFloat));
      if (pts.length) area = [Math.min(...pts.map(p => p[0])), Math.max(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[1]))];
    }
    if (raw.startsWith(';LAYER_CHANGE') || raw.startsWith(';LAYER:')) { if (!started) first = li; started = true; layer++; continue; }
    if (raw.startsWith(';TYPE:')) { const t = pyStrip(raw.slice(6)).toLowerCase(); feat = (t.includes('skirt') || t.includes('brim')) ? 1 : 0; continue; }
    const k = raw.indexOf(';'), line = pyStrip(k >= 0 ? raw.slice(0, k) : raw);
    if (!line) continue;
    if (line.startsWith('M82')) { rel = false; continue; }
    if (line.startsWith('M83')) { rel = true; continue; }
    if (line.startsWith('G92')) { const m = /E(-?\d*\.?\d+)/.exec(line); if (m) eReg = parseFloat(m[1]); continue; }
    if (started && ARC.test(line) && /[XY]-?[\d.]/.test(line)) arcs++;
    if (!(line.startsWith('G0') || line.startsWith('G1'))) continue;
    const d = {}; for (const [L, v] of findall(PACK_NUM, line)) d[L] = v;
    const ox = x, oy = y;
    if ('X' in d) x = parseFloat(d.X);
    if ('Y' in d) y = parseFloat(d.Y);
    if ('Z' in d) z = parseFloat(d.Z);
    const fm = /F(\d*\.?\d+)/.exec(line); if (fm) feed = parseFloat(fm[1]);
    if ('X' in d || 'Y' in d) prevOf.set(li, [ox, oy]);
    let de = 0;
    if ('E' in d) { const v = parseFloat(d.E); if (rel) de = v; else { de = v - eReg; eReg = v; } deOf.set(li, de); }
    if (!started) continue;
    if (!('X' in d) && !('Y' in d)) continue;
    const kind = (line.startsWith('G1') && de > 0) ? 1 : (line.startsWith('G1') ? 2 : 0);
    const olen = Math.hypot(x - ox, y - oy);
    recs.push({ li, x, y, z, l: Math.max(layer, 0), k: kind, f: feat, hz: 'Z' in d, de, olen, rate: (kind === 1 && olen > 1e-4) ? de / olen : 0, fd: feed });
  }
  relAt[N] = rel; eregAt[N] = eReg;
  while (recs.length && recs[recs.length - 1].k !== 1) recs.pop();
  if (first === null || !recs.length) throw new MuddleFail('no layer markers (;LAYER_CHANGE or ;LAYER:) or no printing moves after them: slice it with Orca, Prusa or Cura');
  return { lines, recs, first, last: recs[recs.length - 1].li, arcs, sim, area, relAt, eregAt, deOf, prevOf, layers: layer + 1 };
}

// j: the jitter, or a function of the layer (counted from 0) giving each layer's jitter (a progressive muddle)
function muddleMoves(mp, jArg, maxJ, XY, reach, seed, direction) {
  const jl = typeof jArg === 'function' ? jArg : () => jArg;
  let s = Math.trunc(seed) || 7, s2 = ((Math.trunc(seed) || 7) * 48271 + 12345) % MUDDLE_MOD || 1;
  const rnd = () => { s = s * 16807 % MUDDLE_MOD; return s / MUDDLE_MOD; };
  const rnd2 = () => { s2 = s2 * 16807 % MUDDLE_MOD; return s2 / MUDDLE_MOD; };
  const order = [], nAll = mp.length;
  let i = 0;
  while (i < nAll) {
    const l = mp[i].l, j = jl(l), A = XY * j / maxJ; let jj = i;
    while (jj < nAll && mp[jj].l === l) jj++;
    const n = jj - i; let g = 0;
    const K = new Float64Array(n), R = new Float64Array(n), G = new Float64Array(n), DX = new Float64Array(n), DY = new Float64Array(n);
    for (let t = 0; t < n; t++) {
      const p = mp[i + t];
      K[t] = Math.fround(rnd() * 2 - 1); R[t] = Math.fround(rnd() * 2 - 1);
      if (p.k !== 1) { g++; G[t] = g; g++; } else G[t] = g;
      if (direction === 'random') { const a = rnd2() * Math.PI; DX[t] = Math.fround(Math.sqrt(2) * Math.cos(a)); DY[t] = Math.fround(Math.sqrt(2) * Math.sin(a)); }
      else { DX[t] = 1; DY[t] = 1; }
    }
    const idx = Array.from({ length: n }, (_, t) => t);
    if (j > 0) {
      const fk = j / maxJ * .01, kk = new Float64Array(n);
      for (let t = 0; t < n; t++) kk[t] = t + K[t] * fk * n * reach;
      idx.sort((a, b) => (G[a] - G[b]) || (kk[a] - kk[b]));
    }
    for (const t of idx) {
      const p = mp[i + t], d = jround(R[t] * A * 1000) / 1000;
      p.nx = p.xo + d * DX[t];
      p.ny = direction === 'gh' ? p.yo + d * DY[t] : p.yo - d * DY[t];
      p.d = d; order.push(i + t);
    }
    i = jj;
  }
  let le = -1, prev = false;
  for (const q of order) {
    const p = mp[q];
    if (p.k === 1) { p.ext = q > le && prev; le = q; } else p.ext = false;
    prev = true;
  }
  return order;
}

function rewriteW(words, comment, eol, repl) {
  const out = [], done = new Set();
  for (const [L, v] of words) {
    const U = L.toUpperCase();
    if (U in repl) { done.add(U); if (repl[U] !== null) out.push(U + repl[U]); }
    else out.push(L + v);
  }
  for (const U of ['X', 'Y', 'Z', 'E', 'F']) if (U in repl && !done.has(U) && repl[U] !== null) out.push(U + repl[U]);
  const cmd = out[0], rank = { X: 0, Y: 1, Z: 2, E: 3, F: 4 };
  const rest = out.slice(1).sort((a, b) => (rank[a[0]] ?? 5) - (rank[b[0]] ?? 5));
  return [cmd, ...rest].join(' ') + (comment ? ' ;' + comment : '') + eol;
}

// what never changes between two muddles of one file: each line's facts, and the moves the muddle takes (kept and
// overwritten each time), so a change of settings redoes only the shuffle and the writing
function staticOf(D, skirt) {
  const key = skirt ? 'stSkirt' : 'st';
  if (D[key]) return D[key];
  if (!D.pre) {
    D.pre = D.lines.map(raw => {
      const body = raw.replace(/[\r\n]+$/, ''), sc = body.indexOf(';');
      const code = pyStrip(sc >= 0 ? body.slice(0, sc) : body), words = code ? findall(WORD, code) : [];
      const P = { eol: eolOf(raw), code, comment: sc >= 0 ? pyStrip(body.slice(sc + 1)) : '', isMove: MOVE.test(code), m82: code.startsWith('M82'), words };
      for (const [L, v] of words) {
        if (v === '' || v === '-' || v === '.') continue;
        const U = L.toUpperCase();
        if (U === 'X') P.tx = parseFloat(v); if (U === 'Y') P.ty = parseFloat(v); if (U === 'F') P.tf = parseFloat(v);
      }
      if (P.fw === undefined) { const f = words.find(([L]) => L.toUpperCase() === 'F'); if (f) P.fw = f[1]; }
      return P;
    });
  }
  const pts = D.recs.filter(r => skirt || !r.f);
  const mp = pts.map(p => Object.assign({}, p, { src: p, xo: p.x, yo: p.y, zo: p.z }));
  const slots = new Map();
  mp.forEach((p, q) => { const a = slots.get(p.src.li); if (a) a.push(q); else slots.set(p.src.li, [q]); });
  let eClean = 0, lenClean = 0;
  for (const p of pts) if (p.k === 1) { eClean += p.de; lenClean += p.olen; }
  return (D[key] = { pre: D.pre, pts, mp, ownLines: new Set(pts.map(r => r.li)), slots, eClean, lenClean,
    clean: pts.filter(p => p.k === 1).map(p => p.olen).sort((a, b) => a - b) });
}

// opts: {name, jitter (percent), shift, reach, seed, direction, extrude, skirt, ramp}; ramp: a progressive muddle,
// points [layer (from 1), jitter in percent], the jitter changing evenly from point to point (muddle.py's --ramp)
function muddleGcode(src, o) {
  const maxJ = .01, spacing = 0, extrude = o.extrude === 'keep' ? 'keep' : 'flow';
  const dirName = o.direction === 'random' ? 'random' : o.direction === 'gh' ? 'gh' : 'diagonal';
  const rpts = o.ramp && o.ramp.length ? o.ramp.map(q => [Math.trunc(q[0]), +q[1]]).sort((a, b) => a[0] - b[0]) : null;
  if (rpts && Math.min(...rpts.map(q => q[1])) < 0) throw new MuddleFail('the jitter can\'t be below 0');
  const share = rpts ? Math.max(...rpts.map(q => q[1])) / 100 / maxJ : o.jitter / 100 / maxJ;
  if (share < 0) throw new MuddleFail('the jitter can\'t be below 0');
  const jit = jround(share * maxJ / 1e-6) * 1e-6, shareEff = jit / maxJ, thinF = 1;
  let ramp = null, rampTxt = '';
  if (rpts) {
    const toJit = (pct) => jround(pct / 100 / maxJ * maxJ / 1e-6) * 1e-6, atLayer = new Map();
    const jitOf = (l) => {
      let v = atLayer.get(l);
      if (v === undefined) {
        const L = l + 1; let k = -1, pct;
        rpts.forEach((q, i) => { if (q[0] <= L) k = i; });
        if (k < 0) pct = rpts[0][1];
        else if (k === rpts.length - 1) pct = rpts[rpts.length - 1][1];
        else { const [L0, p0] = rpts[k], [L1, p1] = rpts[k + 1]; pct = p0 + (p1 - p0) * (L - L0) / (L1 - L0); }
        v = toJit(pct); atLayer.set(l, v);
      }
      return v;
    };
    ramp = { pts: rpts.map(([L, pct]) => [L, toJit(pct)]), jitOf };
    rampTxt = ramp.pts.map(([L, jj]) => `${num(jj * 100, 4)}% at layer ${L}`).join(', ');
  }
  const D = typeof src === 'string' ? parseG(src) : src;
  if (D.sim) throw new MuddleFail('this file was sliced for a SIMULATED nozzle (Reel Studio, for the video only): the U1 has no such nozzle. Slice the STL again for 0.8 or 0.4 and muddle that.');
  if (D.arcs) throw new MuddleFail(`${D.arcs} arc moves (G2/G3 with X or Y) in the print: turn off arc fitting in the slicer and slice again`);
  const S0 = staticOf(D, !!o.skirt), { pre, pts, mp, ownLines, slots } = S0;
  const order = muddleMoves(mp, ramp ? ramp.jitOf : jit, maxJ, +o.shift, +o.reach, o.seed, dirName);
  const { lines, first, last, relAt, eregAt, deOf, prevOf } = D;
  const out = new Array(lines.length + 8); let n = 0, cx = 0, cy = 0, cf = 0;
  const st = { print: 0, dry: 0, travel: 0, eClean: S0.eClean, eNew: 0, lenClean: S0.lenClean, lenNew: 0, longest: 0, strands: [], xmin: 1e9, xmax: -1e9, ymin: 1e9, ymax: -1e9, maxratio: 0 };
  const track = (P) => { if (P.tx !== undefined) cx = P.tx; if (P.ty !== undefined) cy = P.ty; if (P.tf !== undefined) cf = P.tf; };
  const head = `; G-code muddler: jitter ${ramp ? 'up to ' : ''}${num(jit * 100, 4)}% (${num(shareEff, 3)} of the ${num(maxJ * 100, 3)}% gauge)`
    + `${ramp ? ' changing with the layers: ' + rampTxt : ''}, shift up to `
    + `${num(+o.shift * shareEff, 3)}mm, reach ${num(+o.reach, 3)}, seed ${o.seed}, ${dirName}, spacing as sliced, extrude ${extrude}; from ${o.name}\n`
    + '; The time and filament estimates in the header are the clean print\'s.\n';
  const bodyRel = relAt[first]; let headAt = null;
  for (let li = 0; li < lines.length; li++) {
    const raw = lines[li], P = pre[li], eol = P.eol;
    if (li < first || li > last) {
      if (li === last + 1 && !relAt[li]) out[n++] = `G92 E${num(eregAt[li], 5)}${eol}M82${eol}`;
      out[n++] = raw;
      if (P.isMove) track(P);
      continue;
    }
    if (li === first) {
      out[n++] = head.replace(/\n/g, eol); headAt = n; out[n++] = raw;
      if (!bodyRel) out[n++] = 'M83 ; the muddled print is written in relative E' + eol;
      continue;
    }
    if (P.m82) continue;
    const sl = slots.get(li);
    if (sl) {
      for (const q of sl) {
        const p = mp[order[q]], nx = p.nx, ny = p.ny;
        if (nx < st.xmin) st.xmin = nx; if (nx > st.xmax) st.xmax = nx; if (ny < st.ymin) st.ymin = ny; if (ny > st.ymax) st.ymax = ny;
        if (p.k !== 1) {
          const repl = { X: num(nx, 3), Y: num(ny, 3) };
          if (deOf.has(li) && !relAt[li]) repl.E = num(deOf.get(li), 5);
          out[n++] = rewriteW(P.words, P.comment, eol, repl); st.travel++;
          track(P);
        } else {
          const ln = Math.hypot(nx - cx, ny - cy); let amt = 0;
          if (p.ext && ln > 1e-3) amt = extrude === 'flow' ? p.rate * ln * thinF : Math.min(p.de, p.rate * ln * KEEP_CAP);
          let w = 'G1 X' + num(nx, 3) + ' Y' + num(ny, 3);
          if (p.hz) w += ' Z' + num(p.zo, 3);
          if (amt >= 5e-6) {
            w += ' E' + num(amt, 5); st.print++; st.eNew += amt; st.lenNew += ln;
            if (ln > st.longest) st.longest = ln; st.strands.push(ln);
            if (p.rate > 0) st.maxratio = Math.max(st.maxratio, amt / ln / p.rate);
          } else st.dry++;
          if (p.fd > 0 && Math.abs(p.fd - cf) > 1e-6) { w += ' F' + num(p.fd, 3); cf = p.fd; }
          out[n++] = w + eol;
        }
        cx = nx; cy = ny;
      }
      continue;
    }
    if (ownLines.has(li)) {
      if (P.fw !== undefined) { out[n++] = 'G1 F' + P.fw + eol; cf = parseFloat(P.fw); }
      continue;
    }
    if (P.isMove) {
      const pv = prevOf.get(li);
      if (pv && (deOf.get(li) || 0) > 0 && Math.hypot(cx - pv[0], cy - pv[1]) > .01) out[n++] = `G0 X${num(pv[0], 3)} Y${num(pv[1], 3)}${eol}`;
      if (deOf.has(li) && !relAt[li]) out[n++] = rewriteW(P.words, P.comment, eol, { E: num(deOf.get(li), 5) });
      else out[n++] = raw;
      track(P);
      continue;
    }
    out[n++] = raw;
  }
  out.length = n;
  const area = D.area; let inside = true;
  if (area) inside = area[0] <= st.xmin && st.xmax <= area[1] && area[2] <= st.ymin && st.ymax <= area[3];
  const S = st.strands.slice().sort((a, b) => a - b), med = S.length ? S[S.length >> 1] : 0;
  const clean = S0.clean;
  const rep = { jitter_pct: num(jit * 100, 4), gauge_share: num(shareEff, 3), gauge_top_pct: num(maxJ * 100, 3),
    shift_mm: num(+o.shift * shareEff, 3), shift_top_mm: num(+o.shift, 3), reach: num(+o.reach, 3), seed: String(o.seed), direction: dirName,
    spacing_mm: num(spacing, 3), extrude, thinner_pct: num((1 - thinF) * 100, 1), skirt: o.skirt ? 'muddled' : 'as sliced', source: o.name,
    moves_muddled: String(mp.length), moves_print: String(st.print), moves_dry: String(st.dry), moves_travel: String(st.travel),
    strand_longest_mm: pyFixed(st.longest, 1), strand_median_mm: pyFixed(med, 2),
    clean_strand_longest_mm: pyFixed(clean.length ? clean[clean.length - 1] : 0, 1), clean_strand_median_mm: pyFixed(clean.length ? clean[clean.length >> 1] : 0, 2),
    filament_clean_mm: pyFixed(st.eClean, 0), filament_mm: pyFixed(st.eNew, 0), path_clean_mm: pyFixed(st.lenClean, 0), path_mm: pyFixed(st.lenNew, 0),
    flow_max_ratio: pyFixed(st.maxratio, 2), bed_x: `${pyFixed(st.xmin, 1)} ${pyFixed(st.xmax, 1)}`, bed_y: `${pyFixed(st.ymin, 1)} ${pyFixed(st.ymax, 1)}`,
    bed_check: area ? (inside ? 'inside' : 'off the bed') : 'no printable area in the file',
    printable_area: area ? `${pyG(area[0])} ${pyG(area[1])} ${pyG(area[2])} ${pyG(area[3])}` : '' };
  if (ramp) rep.ramp = ramp.pts.map(([L, jj]) => `${L}:${num(jj * 100, 4)}`).join(' ');
  if (headAt !== null) {
    const e0 = eolOf(lines[first]);
    out.splice(headAt, 0, Object.entries(rep).map(([k, v]) => `; muddle_${k} = ${v}${e0}`).join(''));
  }
  return { text: out.join(''), rep, inside, jit };
}
if (typeof self !== 'undefined' && typeof window === 'undefined') {
  let cache = { key: null, D: null };  // the file read once; each change of settings muddles it again
  self.onmessage = async (ev) => {
    const { id, key, file, text, opts } = ev.data;
    try {
      if (file || text !== undefined) cache = { key, D: parseG(text !== undefined ? text : await file.text()) };
      else if (cache.key !== key) throw new MuddleFail('the file to muddle went missing: try again');
      const r = muddleGcode(cache.D, opts);
      self.postMessage({ id, text: r.text, rep: r.rep, inside: r.inside });
    } catch (e) {
      self.postMessage({ id, error: e instanceof MuddleFail ? e.message : 'the muddler stopped: ' + (e && e.message || e) });
    }
  };
}
