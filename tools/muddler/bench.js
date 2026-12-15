/* The G-code muddler's bench. The file is read and muddled in a worker with the U1 viewer's own engine
   (muddle-engine.js), drawn here as a line drawing or as printed beads you can turn, and saved straight from the browser. */
(() => {
  const $ = (id) => document.getElementById(id);
  const SITE = { jitter: 0.3, top: 0.3, shift: 3, reach: 1, seed: 7, dir: 'diagonal', extrude: 'flow', skirt: false, prog: false };   // the website's settings, as in the viewer
  const fmt = (v, nd) => (+v).toFixed(nd);
  const S = { name: '', layers: 0, moves: 0, clean: null, mud: null, text: '', rep: null, show: 'mud', yaw: -0.6, pitch: 1.0, zoom: 1, cx: 0, cy: 0, cz: 0, r: 1, px: 0, py: 0, sl: null, slicer: '', notes: [], busy: false, again: false, seq: 0, drag: null };
  const cv = $('cv'), ctx = cv.getContext('2d');
  let worker = null;

  // ---------- the worker ----------
  function start() {
    if (worker) worker.terminate();
    worker = new Worker('bench-worker.js?v=2');
    worker.onmessage = (ev) => {
      const m = ev.data;
      if (m.error) { S.busy = false; say('warn', 'Can’t muddle this file: ' + m.error); status(); return; }
      if (m.clean) {
        S.clean = m.clean; S.layers = m.layers; S.moves = m.moves; S.slicer = m.slicer; S.notes = m.notes; S.sl = m.sliced; fit(); $('pNozzle').value = 'as'; beadLists(); beadWords();
        $('lay').max = S.layers; $('lay').value = S.layers; $('drop').hidden = true; $('bOther').hidden = false;
        document.querySelectorAll('.needs-file').forEach((e) => { e.disabled = false; });
        S.busy = false; request(); return;
      }
      if (m.id !== S.seq) return;                  // an older answer: a newer one is on its way
      S.mud = m.mud; S.text = m.text; S.rep = m.rep; S.busy = false;
      const note = S.notes.join('; ');
      say(m.inside ? '' : 'warn', m.inside ? (note ? 'Read as ' + (S.slicer || 'plain G-code') + ': ' + note + '.' : '') : 'The muddle takes moves off the bed. Lower the shift or the jitter before printing.');
      numbers(); status(); draw();
      if (S.again) { S.again = false; request(); }
    };
    worker.onerror = (e) => { S.busy = false; say('warn', 'The muddler stopped: ' + (e.message || 'unknown error')); status(); };
  }
  function open(name, text) {
    S.name = name; S.show = 'mud'; S.clean = S.mud = null; S.sl = null; S.slicer = ''; S.notes = []; S.text = ''; S.rep = null; S.busy = true; say('', ''); numbers(); status(); draw();
    start(); worker.postMessage({ id: ++S.seq, text });
  }
  function opts() {
    const seed = Math.max(1, Math.min(2147483646, Math.round(+$('mSeed').value) || 7)), prog = $('mProg').checked;
    return { name: S.name, jitter: +$('mJitter').value, shift: +$('mShift').value, reach: +$('mReach').value, seed, direction: $('mDir').value,
      extrude: $('mExtrude').value, skirt: $('mSkirt').checked, ramp: prog ? [[1, +$('mJitter').value], [Math.max(2, S.layers), +$('mTop').value]] : [] };
  }
  function request() {
    labels();
    if (!S.clean) return;
    if (S.busy) { S.again = true; return; }
    S.busy = true; status(); worker.postMessage({ id: ++S.seq, opts: opts() });
  }

  // ---------- words and numbers ----------
  function labels() {
    const prog = $('mProg').checked, j = +$('mJitter').value, t = +$('mTop').value, hi = prog ? Math.max(j, t) : j, sh = +$('mShift').value;
    $('mJitterOut').textContent = fmt(j, 2) + '%'; $('mTopOut').textContent = fmt(t, 2) + '%';
    $('mJitterLab').textContent = prog ? 'Jitter at the first layer' : 'Jitter: how messy';
    $('mTopField').hidden = !prog;
    $('mShiftOut').textContent = fmt(sh, 1) + 'mm'; $('mReachOut').textContent = fmt(+$('mReach').value, 1);
    $('mShiftHint').textContent = hi > 0 ? 'At ' + (prog ? 'the highest' : 'this') + ' jitter, moves slide up to ' + fmt(sh * hi, 2) + 'mm.' : 'At 0 jitter nothing moves.';
    $('layOut').textContent = S.layers ? 'layer ' + $('lay').value + ' of ' + S.layers : '';
    $('bView').textContent = S.show === 'mud' ? 'Show clean' : 'Show muddled';
  }
  function status() {
    const r = $('readout'); r.classList.toggle('busy', S.busy);
    const state = S.busy ? (S.clean ? 'MUDDLING' : 'READING') : S.clean ? 'READY' : 'NO FILE';
    const b = bead();
    $('readText').textContent = state + (S.clean ? '\n' + S.name + '\n' + S.moves.toLocaleString('en') + ' moves · ' + (S.show === 'mud' ? 'muddled' : 'clean')
      + (S.slicer ? '\n' + S.slicer : '') + (b ? '\nbead ' + mm(b.w) + ' × ' + mm(b.h) + 'mm' : '') : '');
    $('bSave').disabled = !S.text || S.busy;
  }
  function say(kind, text) { const m = $('msg'); m.hidden = !text; m.className = 'msg' + (kind ? ' ' + kind : ''); m.textContent = text; }
  function numbers() {
    const t = $('numbers'), m = S.rep; t.hidden = !m; if (!m) return;
    const row = (a, b, c) => '<tr><td>' + a + '</td><td>' + b + '</td><td>' + c + '</td></tr>', km = (v) => fmt(parseFloat(v) / 1000, 1) + 'm';
    t.querySelector('tbody').innerHTML = row('Filament', km(m.filament_clean_mm), km(m.filament_mm)) + row('Path', km(m.path_clean_mm), km(m.path_mm))
      + row('Longest strand', m.clean_strand_longest_mm + 'mm', m.strand_longest_mm + 'mm')
      + row('Moves run dry', '0', (+m.moves_dry).toLocaleString('en'));
  }

  // ---------- the printed bead: a preview of the same moves at a nozzle and layer height, as in Reel Studio's settings ----------
  const NOZZLES = [0.2, 0.4, 0.6, 0.8], mm = (v) => String(+(+v).toFixed(2));
  const BEAD = { shadow: '#4c463f', body: '#a0988c', light: 'rgba(255,255,255,.72)' };   // Reel Studio's flat bands
  function nozzleOf() {      // the nozzle the layer heights are listed for
    if ($('pNozzle').value !== 'as') return +$('pNozzle').value;
    if (S.sl && S.sl.nozzle) return S.sl.nozzle;
    return Math.max(0.2, Math.min(0.8, Math.round((S.sl ? S.sl.width : 0.4) / 0.2) * 0.2));
  }
  function beadLists(keep) {   // layer heights run from a fifth to seven tenths of the nozzle, in twentieths; half is the slicers' standard
    const n = $('pNozzle'), l = $('pLayer'), was = keep ? l.value : 'as', d = nozzleOf();
    n.options[0].textContent = 'As sliced' + (S.sl && S.sl.nozzle ? ' (' + mm(S.sl.nozzle) + 'mm)' : '');
    l.innerHTML = '<option value="as">As sliced' + (S.sl ? ' (' + mm(S.sl.layer) + 'mm)' : '') + '</option>';
    for (let i = 4; i <= 14; i++) { const o = document.createElement('option'); o.value = mm(d * i / 20); o.textContent = mm(d * i / 20) + 'mm' + (i === 10 ? ' (standard)' : ''); l.appendChild(o); }
    l.value = was; if (l.selectedIndex < 0) l.value = $('pNozzle').value === 'as' ? 'as' : mm(d / 2);
  }
  function bead() {
    if (!S.sl || $('pShow').value !== 'beads') return null;
    const w = $('pNozzle').value === 'as' ? S.sl.width : +$('pNozzle').value + 0.02, h = $('pLayer').value === 'as' ? S.sl.layer : +$('pLayer').value;
    return { w, h, every: Math.max(1, Math.round(h / S.sl.layer)) };
  }
  const nth = (k) => k === 2 ? 'second' : k === 3 ? 'third' : k + 'th';
  function beadWords() {
    const b = bead(), on = !!b; $('pNozzle').disabled = $('pLayer').disabled = !on;
    let t = '';
    if (on) {
      t = 'A preview only: the file isn’t sliced again, and the saved G\u2011code keeps its own bead.';
      if (b.every > 1) t += ' Layers this thick are shown by drawing every ' + nth(b.every) + ' layer.';
      else if (b.h < S.sl.layer - 1e-6) t += ' Thinner layers leave gaps between the file’s own layers.';
    }
    $('pHint').textContent = t.replace(/ (\S+) (\S+)$/, '\u00a0$1\u00a0$2'); $('pHint').hidden = !t;
  }

  // ---------- the drawing ----------
  function fit() {
    const a = S.clean.xyz; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < S.clean.n; i++) { const x = a[i * 5 + 2], y = a[i * 5 + 3], z = a[i * 5 + 4]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    S.cx = (x0 + x1) / 2; S.cy = (y0 + y1) / 2; S.cz = (z0 + z1) / 2; S.r = Math.max(1, Math.hypot(x1 - x0, y1 - y0) / 2 * 0.75, (z1 - z0) / 2); S.zoom = 1; S.px = S.py = 0;
  }
  function size() {
    const d = Math.min(2, window.devicePixelRatio || 1), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return d;
  }
  let raf = 0;
  function draw(rough) { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => paint(rough)); }
  function paint(rough) {
    const d = size(), W = cv.width, H = cv.height; ctx.clearRect(0, 0, W, H);
    const P = S.show === 'mud' && S.mud ? S.mud : S.clean; if (!P) return;
    const a = P.xyz, lay = P.lay, top = +$('lay').value - 1, k = Math.min(W, H) * 0.44 / S.r * S.zoom;
    const cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), cp = Math.cos(S.pitch), sp = Math.sin(S.pitch);
    const X0 = W / 2 - S.px * k, Y0 = H / 2 + S.py * k, B = bead();
    if (B && !(rough && P.n > 25000)) {   // beads: a layer at a time, bottom up, each as three flat bands (shadow, body, highlight)
      if (!P.at) { P.at = [0]; for (let i = 1; i < P.n; i++) if (lay[i] !== lay[i - 1]) P.at.push(i); P.at.push(P.n); }
      const bw = Math.max(1, k * Math.hypot(B.h * sp, B.w * cp));
      const bands = [[BEAD.shadow, bw, 0.18 * bw], [BEAD.body, 0.86 * bw, 0], [BEAD.light, 0.28 * bw, -0.2 * bw]];
      ctx.lineCap = ctx.lineJoin = 'round';
      for (let s = 0; s + 1 < P.at.length; s++) {
        const i0 = P.at[s], i1 = P.at[s + 1], L = lay[i0]; if (L > top) break; if (L % B.every) continue;
        for (const [colour, width, off] of bands) {
          if (width < 0.6) continue;
          ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.beginPath(); let lx = NaN, ly = NaN;
          for (let i = i0; i < i1; i++) {
            const z = a[i * 5 + 4] - S.cz, xa = a[i * 5] - S.cx, ya = a[i * 5 + 1] - S.cy, xb = a[i * 5 + 2] - S.cx, yb = a[i * 5 + 3] - S.cy;
            const ax = X0 + (xa * cy - ya * sy) * k, ay = Y0 - (z * sp + (xa * sy + ya * cy) * cp) * k + off;
            if (ax !== lx || ay !== ly) ctx.moveTo(ax, ay);
            lx = X0 + (xb * cy - yb * sy) * k; ly = Y0 - (z * sp + (xb * sy + yb * cy) * cp) * k + off; ctx.lineTo(lx, ly);
          }
          ctx.stroke();
        }
      }
      return;
    }
    const step = rough ? Math.max(1, Math.ceil(P.n / 40000)) : 1;
    const dense = Math.min(1, 9000 / Math.max(1, P.n / step) * Math.sqrt(S.zoom));   // many moves: finer, lighter lines, so the drawing stays a drawing
    ctx.lineWidth = (0.35 + 0.35 * dense) * d; ctx.strokeStyle = 'rgba(38,36,34,' + (0.22 + 0.5 * dense).toFixed(3) + ')'; ctx.lineCap = 'round';
    let n = 0; ctx.beginPath();
    for (let i = 0; i < P.n; i += step) {
      if (lay[i] > top) continue;
      const z = a[i * 5 + 4] - S.cz, xa = a[i * 5] - S.cx, ya = a[i * 5 + 1] - S.cy, xb = a[i * 5 + 2] - S.cx, yb = a[i * 5 + 3] - S.cy;
      ctx.moveTo(X0 + (xa * cy - ya * sy) * k, Y0 - (z * sp + (xa * sy + ya * cy) * cp) * k);
      ctx.lineTo(X0 + (xb * cy - yb * sy) * k, Y0 - (z * sp + (xb * sy + yb * cy) * cp) * k);
      if (++n === 5000) { ctx.stroke(); ctx.beginPath(); n = 0; }
    }
    ctx.stroke();
  }
  function zoomAt(e, f) {    // zoom about the point under the pointer, so a bead can be looked at closely
    const r = cv.getBoundingClientRect(), d = cv.width / r.width, base = Math.min(cv.width, cv.height) * 0.44 / S.r, k0 = base * S.zoom;
    const ux = ((e.clientX - r.left) * d - cv.width / 2) / k0 + S.px, uy = S.py - ((e.clientY - r.top) * d - cv.height / 2) / k0;
    S.zoom = Math.max(0.3, Math.min(80, S.zoom * f)); const k1 = base * S.zoom;
    S.px = ux - ((e.clientX - r.left) * d - cv.width / 2) / k1; S.py = uy + ((e.clientY - r.top) * d - cv.height / 2) / k1;
    if (S.zoom <= 1) S.px = S.py = 0;
  }
  const touch = new Map(); let pinch = 0;
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); touch.set(e.pointerId, e); pinch = 0; S.drag = touch.size === 1 ? { x: e.clientX, y: e.clientY } : null; });
  cv.addEventListener('pointermove', (e) => {
    if (!touch.has(e.pointerId)) return; touch.set(e.pointerId, e);
    if (touch.size === 2 && S.clean) {
      const [p, q] = [...touch.values()], dist = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY) || 1;
      if (pinch) zoomAt({ clientX: (p.clientX + q.clientX) / 2, clientY: (p.clientY + q.clientY) / 2 }, dist / pinch);
      pinch = dist; draw(true); return;
    }
    if (!S.drag) return;
    S.yaw += (e.clientX - S.drag.x) * 0.01; S.pitch = Math.max(0.05, Math.min(1.5, S.pitch - (e.clientY - S.drag.y) * 0.01)); S.drag = { x: e.clientX, y: e.clientY }; draw(true);
  });
  const up = (e) => { touch.delete(e.pointerId); pinch = 0; S.drag = null; draw(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { if (!S.clean) return; e.preventDefault(); zoomAt(e, Math.exp(-e.deltaY * 0.0015)); draw(true); clearTimeout(cv._t); cv._t = setTimeout(() => draw(), 120); }, { passive: false });
  cv.addEventListener('keydown', (e) => {
    const k = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key]; if (!k) return;
    e.preventDefault(); S.yaw += k[0]; S.pitch = Math.max(0.05, Math.min(1.5, S.pitch + k[1])); draw();
  });
  new ResizeObserver(() => draw()).observe(cv);

  // ---------- files ----------
  function take(file) {
    if (!file) return;
    if (file.size > 300e6) { say('warn', 'That file is over 300MB, more than a browser can muddle. Try a smaller print.'); return; }
    S.busy = true; S.name = file.name; status(); file.text().then((t) => open(file.name, t));
  }
  $('bOpen').addEventListener('click', () => $('fOpen').click());
  $('bOther').addEventListener('click', () => $('fOpen').click());
  $('fOpen').addEventListener('change', (e) => { take(e.target.files[0]); e.target.value = ''; });
  const stage = $('stage');
  ['dragenter', 'dragover'].forEach((n) => stage.addEventListener(n, (e) => { e.preventDefault(); stage.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((n) => stage.addEventListener(n, (e) => { e.preventDefault(); stage.classList.remove('over'); }));
  stage.addEventListener('drop', (e) => take(e.dataTransfer.files[0]));
  // the bowl from the homepage: its moves, unpacked into plain G-code (no start-up or end code, so it is for looking at)
  $('bBowl').addEventListener('click', async () => {
    try {
      S.busy = true; S.name = 'bowl.gcode'; status();
      const b64 = await (await fetch('/bowl.txt')).text(), bin = Uint8Array.from(atob(b64.trim()), (c) => c.charCodeAt(0));
      const raw = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const [nl, nm, ne] = new Int32Array(raw, 0, 3), I = new Int32Array(raw, 12, 2 * nl + 2 * nm + ne), G = new Uint8Array(raw, 12 + 4 * I.length, nm);
      const out = ['; The G-code muddler\'s bowl: the moves of the print on yardenamir.com, without start-up or end code.\n; For looking at, not for printing.\nM82\nG92 E0\n'];
      let x = 0, y = 0, e = 0, m = 0, q = 0; const dx = 2 * nl, dy = dx + nm, de = dy + nm, C = 135;
      for (let l = 0; l < nl; l++) {
        out.push(';LAYER:' + l + '\nG0 Z' + (I[l] / 100).toFixed(2) + '\n');
        for (let i = 0; i < I[nl + l]; i++, m++) {
          x += I[dx + m]; y += I[dy + m];
          const xy = ' X' + (C + x / 100).toFixed(2) + ' Y' + (C + y / 100).toFixed(2);
          if (G[m] & 4) { e += I[de + q++]; out.push('G1' + xy + ' E' + (e / 1000).toFixed(3) + '\n'); } else out.push('G0' + xy + '\n');
        }
      }
      open('bowl.gcode', out.join(''));
    } catch (err) { S.busy = false; status(); say('warn', 'Couldn’t load the bowl: ' + (err.message || err)); }
  });
  $('bSave').addEventListener('click', () => {
    if (!S.text) return;
    const m = S.rep, tag = (m.ramp ? 'ramp' : 'j' + m.jitter_pct) + ' s' + m.seed;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([S.text], { type: 'text/plain' }));
    a.download = S.name.replace(/\.(gcode|gco|g)$/i, '') + ' muddled ' + tag + '.gcode'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });

  // ---------- the controls ----------
  function set(p) {
    $('mJitter').value = p.jitter; $('mTop').value = p.top; $('mShift').value = p.shift; $('mReach').value = p.reach; $('mSeed').value = p.seed;
    $('mDir').value = p.dir; $('mExtrude').value = p.extrude; $('mSkirt').checked = p.skirt; $('mProg').checked = p.prog; labels();
  }
  let timer = 0; const soon = () => { labels(); clearTimeout(timer); timer = setTimeout(request, 60); };
  ['mJitter', 'mTop', 'mShift', 'mReach'].forEach((id) => $(id).addEventListener('input', soon));
  ['mSeed', 'mDir', 'mExtrude', 'mSkirt', 'mProg'].forEach((id) => $(id).addEventListener('change', request));
  $('mSeedNew').addEventListener('click', () => { $('mSeed').value = 1 + Math.floor(Math.random() * 99998); request(); });
  $('bReset').addEventListener('click', () => { set(SITE); request(); });
  $('lay').addEventListener('input', () => { labels(); draw(); });
  $('pShow').addEventListener('change', () => { beadWords(); status(); draw(); });
  $('pNozzle').addEventListener('change', () => { beadLists(); $('pLayer').value = $('pNozzle').value === 'as' ? 'as' : mm(nozzleOf() / 2); beadWords(); status(); draw(); });
  $('pLayer').addEventListener('change', () => { beadWords(); status(); draw(); });
  $('bView').addEventListener('click', () => { S.show = S.show === 'mud' ? 'clean' : 'mud'; labels(); status(); draw(); });
  set(SITE); beadLists(); beadWords(); status();
})();
