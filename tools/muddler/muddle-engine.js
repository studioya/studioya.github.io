/* The G-code muddler's engine, copied unchanged from the U1 viewer (index.html, the #muddle-src block).
   Do not edit it here: copy it again with _tools/site2_tools.py <repo> --engine <the viewer's index.html>. */
/* The G-code muddler, in the page: a line-for-line port of launcher/muddle.py (the gcode-muddler skill's
   engine, itself a port of Reel Studio's muddle()), for the live preview. Same random sequence, order and
   number formatting, so it writes the same file the skill does. Website settings: 1% gauge, no point
   spacing, no thinning. Runs as a worker: post {text, opts}, get back {text, rep} or {error}. */
const MUDDLE_MOD = 2147483647, KEEP_CAP = 1.5;
const PACK_NUM = /([XYZE])(-?\d*\.?\d+)/g, WORD = /([A-Za-z])(-?[\d.]*)/g;
const MOVE = /^G0?[01](?!\d)/, ARC = /^G0?[23](?!\d)/;
const ARC_WORD = /([XYZEFIJ])(-?\d*\.?\d+)/g, ARC_TOL = .006;  // mm a straight move may stray from its arc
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

// the print's arcs (G2/G3 with X or Y, centre given by I and J) as short straight G1 moves, and how many arcs
// tol: how far a move may stray from its arc, longest: the longest move (both mm); seen: filled with each arc's radius and angle
function unarc(lines, tol = ARC_TOL, longest = Infinity, seen = null) {
  const out = [], to5 = (v) => jround(v * 1e5) / 1e5;
  let n = 0, x = 0, y = 0, z = 0, e = 0, rel = false, started = false;
  for (const raw of lines) {
    if (raw.startsWith(';LAYER_CHANGE') || raw.startsWith(';LAYER:')) started = true;
    const sc = raw.indexOf(';'), line = pyStrip(sc >= 0 ? raw.slice(0, sc) : raw), arc = ARC.test(line);
    if (line.startsWith('M82')) rel = false;
    else if (line.startsWith('M83')) rel = true;
    else if (line.startsWith('G92')) { const m = /E(-?\d*\.?\d+)/.exec(line); if (m) e = parseFloat(m[1]); }
    else if (arc || MOVE.test(line)) {
      const d = {}; for (const [L, v] of findall(ARC_WORD, line)) d[L] = v;
      const x0 = x, y0 = y, z0 = z, e0 = rel ? 0 : e;
      if ('X' in d) x = parseFloat(d.X);
      if ('Y' in d) y = parseFloat(d.Y);
      if ('Z' in d) z = parseFloat(d.Z);
      if ('E' in d) e = parseFloat(d.E);
      if (started && arc && ('X' in d || 'Y' in d) && ('I' in d || 'J' in d)) {
        n++;
        const cx = x0 + parseFloat(d.I || 0), cy = y0 + parseFloat(d.J || 0), ccw = line.startsWith('G3') || line.startsWith('G03');
        const a0 = Math.atan2(y0 - cy, x0 - cx); let sweep = Math.atan2(y - cy, x - cx) - a0;
        if (ccw && sweep <= 1e-9) sweep += 2 * Math.PI;
        if (!ccw && sweep >= -1e-9) sweep -= 2 * Math.PI;
        const r0 = Math.sqrt((x0 - cx) * (x0 - cx) + (y0 - cy) * (y0 - cy)), r1 = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy));
        const rm = Math.max(r0, r1), step = Math.min(rm > tol ? 2 * Math.acos(1 - tol / rm) : Math.PI / 2, longest / rm);
        if (seen) { seen.push(rm, Math.abs(sweep)); out.push(raw); continue; }
        const k = Math.max(1, Math.ceil(Math.abs(sweep) / step - 1e-6)), eol = eolOf(raw), comment = sc >= 0 ? pyStrip(raw.slice(sc + 1)) : '';
        let laid = to5(e0);
        for (let i = 1; i <= k; i++) {
          const t = i / k, a = a0 + sweep * t, r = r0 + (r1 - r0) * t;
          let w = 'G1 X' + num(i === k ? x : cx + r * Math.cos(a), 3) + ' Y' + num(i === k ? y : cy + r * Math.sin(a), 3);
          if ('Z' in d) w += ' Z' + num(z0 + (z - z0) * t, 3);
          if ('E' in d) { const at = to5(e0 + (e - e0) * t); w += ' E' + num(rel ? at - laid : at, 5); laid = at; }
          if (i === 1 && 'F' in d) w += ' F' + d.F;
          if (i === 1 && comment) w += ' ;' + comment;
          out.push(w + eol);
        }
        continue;
      }
    }
    out.push(raw);
  }
  return { lines: out, n };
}

function parseG(text) {
  const { lines, n: straightened } = unarc(text.match(/[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+$/g) || []);
  let x = 0, y = 0, z = 0, eReg = 0, rel = false, layer = -1, started = false, feat = 0, feed = 0;
  let first = null, arcs = 0, sim = false, area = null;
  const N = lines.length, relAt = new Uint8Array(N + 1), eregAt = new Float64Array(N + 1);
  // one number per line: its E, and where the nozzle was before it (has: 1 it has an E, 2 an X or Y)
  const deOf = new Float64Array(N), prevX = new Float64Array(N), prevY = new Float64Array(N), has = new Uint8Array(N);
  // the moves as columns (r.x[q] is move q's x), not an object each: a fine conversion makes millions of them
  const F = () => new Float64Array(N), r = { n: 0, li: new Int32Array(N), l: new Int32Array(N), k: new Uint8Array(N), f: new Uint8Array(N), hz: new Uint8Array(N), x: F(), y: F(), z: F(), de: F(), olen: F(), rate: F(), fd: F() };
  for (let li = 0; li < N; li++) {
    const raw = lines[li];
    relAt[li] = rel ? 1 : 0; eregAt[li] = eReg;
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
    if ('X' in d || 'Y' in d) { prevX[li] = ox; prevY[li] = oy; has[li] |= 2; }
    let de = 0;
    if ('E' in d) { const v = parseFloat(d.E); if (rel) de = v; else { de = v - eReg; eReg = v; } deOf[li] = de; has[li] |= 1; }
    if (!started) continue;
    if (!('X' in d) && !('Y' in d)) continue;
    const kind = (line.startsWith('G1') && de > 0) ? 1 : (line.startsWith('G1') ? 2 : 0);
    const olen = Math.hypot(x - ox, y - oy);
    const q = r.n++;
    r.li[q] = li; r.x[q] = x; r.y[q] = y; r.z[q] = z; r.l[q] = Math.max(layer, 0); r.k[q] = kind; r.f[q] = feat; r.hz[q] = 'Z' in d ? 1 : 0;
    r.de[q] = de; r.olen[q] = olen; r.rate[q] = (kind === 1 && olen > 1e-4) ? de / olen : 0; r.fd[q] = feed;
  }
  relAt[N] = rel ? 1 : 0; eregAt[N] = eReg;
  while (r.n && r.k[r.n - 1] !== 1) r.n--;
  if (first === null || !r.n) throw new MuddleFail('no layer markers (;LAYER_CHANGE or ;LAYER:) or no printing moves after them: slice it with Orca, Prusa or Cura');
  return { lines, recs: r, first, last: r.li[r.n - 1], arcs, straightened, sim, area, relAt, eregAt, deOf, prevX, prevY, has, layers: layer + 1 };
}

// j: the jitter, or a function of the layer (counted from 0) giving each layer's jitter (a progressive muddle)
function muddleMoves(mp, jArg, maxJ, XY, reach, seed, direction) {
  const jl = typeof jArg === 'function' ? jArg : () => jArg;
  let s = Math.trunc(seed) || 7, s2 = ((Math.trunc(seed) || 7) * 48271 + 12345) % MUDDLE_MOD || 1;
  const rnd = () => { s = s * 16807 % MUDDLE_MOD; return s / MUDDLE_MOD; };
  const rnd2 = () => { s2 = s2 * 16807 % MUDDLE_MOD; return s2 / MUDDLE_MOD; };
  const nAll = mp.n, { l: lay, k: kind, x, y, nx, ny, ext, order } = mp;
  let i = 0, at = 0;
  while (i < nAll) {
    const l = lay[i], j = jl(l), A = XY * j / maxJ; let jj = i;
    while (jj < nAll && lay[jj] === l) jj++;
    const n = jj - i; let g = 0;
    const K = new Float64Array(n), R = new Float64Array(n), G = new Int32Array(n), DX = new Float64Array(n), DY = new Float64Array(n);
    for (let t = 0; t < n; t++) {
      K[t] = Math.fround(rnd() * 2 - 1); R[t] = Math.fround(rnd() * 2 - 1);
      if (kind[i + t] !== 1) { g++; G[t] = g; g++; } else G[t] = g;
      if (direction === 'random') { const a = rnd2() * Math.PI; DX[t] = Math.fround(Math.sqrt(2) * Math.cos(a)); DY[t] = Math.fround(Math.sqrt(2) * Math.sin(a)); }
      else { DX[t] = 1; DY[t] = 1; }
    }
    const idx = Int32Array.from({ length: n }, (_, t) => t);
    if (j > 0) {
      const fk = j / maxJ * .01, kk = new Float64Array(n);
      for (let t = 0; t < n; t++) kk[t] = t + K[t] * fk * n * reach;
      idx.sort((a, b) => (G[a] - G[b]) || (kk[a] - kk[b]) || (a - b));
    }
    for (let u = 0; u < n; u++) {
      const t = idx[u], q = i + t, d = jround(R[t] * A * 1000) / 1000;
      nx[q] = x[q] + d * DX[t];
      ny[q] = direction === 'gh' ? y[q] + d * DY[t] : y[q] - d * DY[t];
      order[at++] = q;
    }
    i = jj;
  }
  let le = -1, prev = false;
  for (let u = 0; u < nAll; u++) {
    const q = order[u];
    if (kind[q] === 1) { ext[q] = q > le && prev ? 1 : 0; le = q; } else ext[q] = 0;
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
  const r = D.recs;
  let n = 0; for (let q = 0; q < r.n; q++) if (skirt || !r.f[q]) n++;
  let mp = r;
  if (n !== r.n) {
    mp = { n }; for (const c of ['li', 'l', 'k', 'f', 'hz', 'x', 'y', 'z', 'de', 'olen', 'rate', 'fd']) { const A = r[c], B = new A.constructor(n); let u = 0; for (let q = 0; q < r.n; q++) if (!r.f[q]) B[u++] = A[q]; mp[c] = B; }
  } else mp = Object.assign({}, r);
  mp.nx = new Float64Array(n); mp.ny = new Float64Array(n); mp.ext = new Uint8Array(n); mp.order = new Int32Array(n);
  const slotAt = new Int32Array(D.lines.length); let eClean = 0, lenClean = 0, np = 0;  // slotAt: which move a line holds, counted from 1
  for (let q = 0; q < n; q++) { slotAt[mp.li[q]] = q + 1; if (mp.k[q] === 1) { eClean += mp.de[q]; lenClean += mp.olen[q]; np++; } }
  const clean = new Float64Array(np); np = 0; for (let q = 0; q < n; q++) if (mp.k[q] === 1) clean[np++] = mp.olen[q];
  return (D[key] = { mp, slotAt, eClean, lenClean, clean: clean.sort() });
}
// a line's words, read when first needed: the printing moves, nearly all of the lines, never need theirs
function preOf(D, li) {
  if (!D.pre) D.pre = new Map();
  let P = D.pre.get(li); if (P) return P;
  const raw = D.lines[li], body = raw.replace(/[\r\n]+$/, ''), sc = body.indexOf(';');
  const code = pyStrip(sc >= 0 ? body.slice(0, sc) : body), words = code ? findall(WORD, code) : [];
  P = { comment: sc >= 0 ? pyStrip(body.slice(sc + 1)) : '', isMove: MOVE.test(code), m82: code.startsWith('M82'), words };
  for (const [L, v] of words) {
    if (v === '' || v === '-' || v === '.') continue;
    const U = L.toUpperCase();
    if (U === 'X') P.tx = parseFloat(v); if (U === 'Y') P.ty = parseFloat(v); if (U === 'F') P.tf = parseFloat(v);
  }
  D.pre.set(li, P);
  return P;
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
  if (D.arcs) throw new MuddleFail(`${D.arcs} arc moves (G2/G3) in the print give no centre (I, J), so they cannot be straightened: turn off arc fitting in the slicer and slice again`);
  const S0 = staticOf(D, !!o.skirt), { mp, slotAt } = S0;
  const order = muddleMoves(mp, ramp ? ramp.jitOf : jit, maxJ, +o.shift, +o.reach, o.seed, dirName);
  const { lines, first, last, relAt, eregAt, deOf, prevX, prevY, has } = D;
  // the text goes out in blocks, so the lines don't all have to be kept until the end
  const parts = []; let out = [], cx = 0, cy = 0, cf = 0, headAt = null;
  const put = (t) => { out.push(t); if (out.length >= 65536) { parts.push(out.join('')); out = []; } };
  const strands = new Float64Array(mp.n);
  const st = { print: 0, dry: 0, travel: 0, eClean: S0.eClean, eNew: 0, lenClean: S0.lenClean, lenNew: 0, longest: 0, xmin: 1e9, xmax: -1e9, ymin: 1e9, ymax: -1e9, maxratio: 0 };
  const track = (P) => { if (P.tx !== undefined) cx = P.tx; if (P.ty !== undefined) cy = P.ty; if (P.tf !== undefined) cf = P.tf; };
  const head = `; G-code muddler: jitter ${ramp ? 'up to ' : ''}${num(jit * 100, 4)}% (${num(shareEff, 3)} of the ${num(maxJ * 100, 3)}% gauge)`
    + `${ramp ? ' changing with the layers: ' + rampTxt : ''}, shift up to `
    + `${num(+o.shift * shareEff, 3)}mm, reach ${num(+o.reach, 3)}, seed ${o.seed}, ${dirName}, spacing as sliced, extrude ${extrude}; from ${o.name}\n`
    + '; The time and filament estimates in the header are the clean print\'s.\n';
  const bodyRel = relAt[first];
  for (let li = 0; li < lines.length; li++) {
    const raw = lines[li];
    if (li < first || li > last) {
      if (li === last + 1 && !relAt[li]) { const eol = eolOf(raw); put(`G92 E${num(eregAt[li], 5)}${eol}M82${eol}`); }
      put(raw);
      const P = preOf(D, li); if (P.isMove) track(P);
      continue;
    }
    if (li === first) {
      const eol = eolOf(raw);
      put(head.replace(/\n/g, eol)); parts.push(out.join('')); out = []; headAt = parts.length; put(raw);
      if (!bodyRel) put('M83 ; the muddled print is written in relative E' + eol);
      continue;
    }
    const slot = slotAt[li];
    if (slot) {
      const p = order[slot - 1], nx = mp.nx[p], ny = mp.ny[p], eol = eolOf(raw);
      if (nx < st.xmin) st.xmin = nx; if (nx > st.xmax) st.xmax = nx; if (ny < st.ymin) st.ymin = ny; if (ny > st.ymax) st.ymax = ny;
      if (mp.k[p] !== 1) {
        const P = preOf(D, li), repl = { X: num(nx, 3), Y: num(ny, 3) };
        if (has[li] & 1 && !relAt[li]) repl.E = num(deOf[li], 5);
        put(rewriteW(P.words, P.comment, eol, repl)); st.travel++;
        track(P);
      } else {
        const ln = Math.hypot(nx - cx, ny - cy), rate = mp.rate[p], fd = mp.fd[p]; let amt = 0;
        if (mp.ext[p] && ln > 1e-3) amt = extrude === 'flow' ? rate * ln * thinF : Math.min(mp.de[p], rate * ln * KEEP_CAP);
        let w = 'G1 X' + num(nx, 3) + ' Y' + num(ny, 3);
        if (mp.hz[p]) w += ' Z' + num(mp.z[p], 3);
        if (amt >= 5e-6) {
          w += ' E' + num(amt, 5); st.eNew += amt; st.lenNew += ln;
          if (ln > st.longest) st.longest = ln; strands[st.print++] = ln;
          if (rate > 0) st.maxratio = Math.max(st.maxratio, amt / ln / rate);
        } else st.dry++;
        if (fd > 0 && Math.abs(fd - cf) > 1e-6) { w += ' F' + num(fd, 3); cf = fd; }
        put(w + eol);
      }
      cx = nx; cy = ny;
      continue;
    }
    const P = preOf(D, li);
    if (P.m82) continue;
    if (P.isMove) {
      const eol = eolOf(raw), de = has[li] & 1 ? deOf[li] : 0;
      if (has[li] & 2 && de > 0 && Math.hypot(cx - prevX[li], cy - prevY[li]) > .01) put(`G0 X${num(prevX[li], 3)} Y${num(prevY[li], 3)}${eol}`);
      if (has[li] & 1 && !relAt[li]) put(rewriteW(P.words, P.comment, eol, { E: num(de, 5) }));
      else put(raw);
      track(P);
      continue;
    }
    put(raw);
  }
  parts.push(out.join('')); out = null;
  const area = D.area; let inside = true;
  if (area) inside = area[0] <= st.xmin && st.xmax <= area[1] && area[2] <= st.ymin && st.ymax <= area[3];
  const S = strands.subarray(0, st.print).sort(), med = S.length ? S[S.length >> 1] : 0;
  const clean = S0.clean;
  const rep = { jitter_pct: num(jit * 100, 4), gauge_share: num(shareEff, 3), gauge_top_pct: num(maxJ * 100, 3),
    shift_mm: num(+o.shift * shareEff, 3), shift_top_mm: num(+o.shift, 3), reach: num(+o.reach, 3), seed: String(o.seed), direction: dirName,
    spacing_mm: num(spacing, 3), extrude, thinner_pct: num((1 - thinF) * 100, 1), skirt: o.skirt ? 'muddled' : 'as sliced', source: o.name,
    moves_muddled: String(mp.n), moves_print: String(st.print), moves_dry: String(st.dry), moves_travel: String(st.travel),
    strand_longest_mm: pyFixed(st.longest, 1), strand_median_mm: pyFixed(med, 2),
    clean_strand_longest_mm: pyFixed(clean.length ? clean[clean.length - 1] : 0, 1), clean_strand_median_mm: pyFixed(clean.length ? clean[clean.length >> 1] : 0, 2),
    filament_clean_mm: pyFixed(st.eClean, 0), filament_mm: pyFixed(st.eNew, 0), path_clean_mm: pyFixed(st.lenClean, 0), path_mm: pyFixed(st.lenNew, 0),
    flow_max_ratio: pyFixed(st.maxratio, 2), bed_x: `${pyFixed(st.xmin, 1)} ${pyFixed(st.xmax, 1)}`, bed_y: `${pyFixed(st.ymin, 1)} ${pyFixed(st.ymax, 1)}`,
    bed_check: area ? (inside ? 'inside' : 'off the bed') : 'no printable area in the file',
    printable_area: area ? `${pyG(area[0])} ${pyG(area[1])} ${pyG(area[2])} ${pyG(area[3])}` : '' };
  if (ramp) rep.ramp = ramp.pts.map(([L, jj]) => `${L}:${num(jj * 100, 4)}`).join(' ');
  if (D.straightened) rep.arcs_straightened = String(D.straightened);
  if (headAt !== null) {
    const e0 = eolOf(lines[first]);
    parts.splice(headAt, 0, Object.entries(rep).map(([k, v]) => `; muddle_${k} = ${v}${e0}`).join(''));
  }
  return { text: parts.join(''), rep, inside, jit };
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
