/* The G-code muddler's bench. The file is read and muddled in a worker with the U1 viewer's own engine
   (muddle-engine.js), drawn here as a line drawing or as printed beads you can turn, and saved straight from the browser. */
(() => {
  const $ = (id) => document.getElementById(id);
  const SITE = { jitter: 0.3, shift: 3, reach: 1, seed: 7, dir: 'random', extrude: 'flow', skirt: false, prog: false };   // the settings the page opens with: the homepage's, but shifting each move its own way
  const fmt = (v, nd) => (+v).toFixed(nd);
  const S = { name: '', layers: 0, moves: 0, clean: null, mud: null, text: '', rep: null, show: 'mud', colour: 'clay', pts: [], arcFound: null, yaw: -0.6, pitch: 1.0, zoom: 1, cx: 0, cy: 0, cz: 0, r: 1, px: 0, py: 0, sl: null, slicer: '', notes: [], busy: false, again: false, seq: 0, drag: null };
  let share = null;           // the Instagram image button, once /tools/share.js has attached it
  const cv = $('cv'), G = glStart(cv), ctx = G ? null : cv.getContext('2d');   // drawn on the graphics card; the 2D canvas is the fallback
  let worker = null;

  // ---------- the worker ----------
  function start() {
    if (worker) worker.terminate();
    worker = new Worker('bench-worker.js?v=25');
    worker.onmessage = (ev) => {
      const m = ev.data;
      if (m.error) { S.busy = false; say('warn', 'Can’t muddle this file: ' + m.error); status(); return; }
      if (m.arcs) { S.busy = false; S.arcFound = m.arcs; arcShow(); status(); return; }   // the file draws curves as arcs: ask before converting them
      if (m.clean) {
        $('arcs').hidden = true; S.arcFound = null; ptsFit();
        S.clean = m.clean; S.layers = m.layers; S.moves = m.moves; S.slicer = m.slicer; S.notes = m.notes; S.sl = m.sliced; fit(); $('pNozzle').value = 'as'; beadLists(); beadWords();
        $('lay').max = S.layers; $('lay').value = S.layers; $('drop').hidden = true; $('bOther').hidden = false; $('pColour').hidden = false; $('bClean').hidden = false;
        document.querySelectorAll('.needs-file').forEach((e) => { e.disabled = false; });
        S.busy = false; S.want = ''; request(); return;
      }
      if (m.id !== S.seq) return;                  // an older answer: a newer one is on its way
      if (m.quick) {         // a draft while a slider moves: the drawing only; the G-code and the numbers follow when it rests
        glFree(S.mud); S.mud = m.mud; S.busy = false; draw(!!S.drag);
        if (S.want) { const w = S.want; S.want = ''; request(w === 'quick'); } else { clearTimeout(S.rest); S.rest = setTimeout(() => request(), 220); }
        return;
      }
      glFree(S.mud); S.mud = m.mud; S.text = m.text; S.rep = m.rep; S.busy = false;
      const note = S.notes.join('; ');
      say(m.inside ? '' : 'warn', m.inside ? (note ? 'Read as ' + (S.slicer || 'plain G-code') + ': ' + note + '.' : '') : 'The muddle takes moves off the bed. Lower the shift or the jitter before printing.');
      numbers(); status(); draw();
      if (S.want) { const w = S.want; S.want = ''; request(w === 'quick'); }
    };
    worker.onerror = (e) => { S.busy = false; say('warn', 'The muddler stopped: ' + (e.message || 'unknown error')); status(); };
  }
  function open(name, text) {
    S.name = name; S.show = 'mud'; glFree(S.clean); glFree(S.mud); S.clean = S.mud = null; S.sl = null; S.slicer = ''; S.notes = []; S.text = ''; S.rep = null; S.busy = true; say('', ''); numbers(); status(); draw();
    start(); worker.postMessage({ id: ++S.seq, text });
  }
  function opts() {
    const seed = Math.max(1, Math.min(2147483646, Math.round(+$('mSeed').value) || 7)), prog = $('mProg').checked;
    return { name: S.name, jitter: +$('mJitter').value, shift: +$('mShift').value, reach: +$('mReach').value, seed, direction: $('mDir').value,
      extrude: $('mExtrude').value, skirt: $('mSkirt').checked, ramp: prog ? S.pts.map((q) => [q[0], q[1]]) : [] };
  }
  function request(quick) {
    labels();
    if (!S.clean) return;
    clearTimeout(S.rest);
    if (S.busy) { S.want = quick === true ? 'quick' : 'full'; return; }
    if (quick === true) S.text = '';      // the saved file would no longer match the drawing
    S.busy = true; status(); worker.postMessage({ id: ++S.seq, opts: opts(), quick: quick === true });
  }

  // ---------- words and numbers ----------
  function labels() {
    const prog = $('mProg').checked, j = +$('mJitter').value, hi = prog ? Math.max(0, ...S.pts.map((q) => q[1])) : j, sh = +$('mShift').value;
    $('mJitterOut').textContent = fmt(j, 2) + '%';
    $('mJitter').closest('.field').hidden = prog; $('mPtsField').hidden = !prog;
    for (const row of $('mPts').children) row.querySelector('output').textContent = fmt(+row.querySelector('input[type=range]').value, 2) + '%';
    $('mShiftOut').textContent = fmt(sh, 1) + 'mm'; $('mReachOut').textContent = fmt(+$('mReach').value, 1);
    $('mShiftHint').textContent = hi > 0 ? 'At ' + (prog ? 'the highest' : 'this') + ' jitter, moves slide up to ' + fmt(sh * hi, 2) + 'mm.' : 'At 0 jitter nothing moves.';
    $('layOut').textContent = S.layers ? 'layer ' + $('lay').value + ' of ' + S.layers : '';
    for (const r of document.querySelectorAll('.bench input[type=range]')) r.style.setProperty('--p', ((r.value - r.min) / ((r.max - r.min) || 1) * 100).toFixed(1) + '%');
  }
  function status() {
    const r = $('readout'); r.classList.toggle('busy', S.busy);
    const state = S.busy ? (S.clean ? 'MUDDLING' : 'READING') : S.clean ? 'READY' : 'NO FILE';
    const b = bead();
    $('readText').textContent = state + (S.clean ? '\n' + S.name + '\n' + S.moves.toLocaleString('en') + ' moves · ' + (S.show === 'mud' ? 'muddled' : 'clean  ')   /* same width, so the label keeps its size */
     
      + (S.slicer ? '\n' + S.slicer : '') + (b ? '\nbead ' + mm(b.w) + ' × ' + mm(b.h) + 'mm' : '') : '');
    $('bSave').disabled = !S.text || S.busy;
    if (share) share.refresh();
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
  const FILAMENT = { grey: '#a0988c', clay: '#b4593a', oak: '#c79a5b', white: '#ece8e1' };
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), mix = (c, to, t) => '#' + hex(c).map((v, i) => Math.round(v + (to[i] - v) * t).toString(16).padStart(2, '0')).join('');
  function beadColours() {   // Reel Studio's flat bands, from the filament: a shadow, the body, and a highlight
    const body = FILAMENT[S.colour] || FILAMENT.clay; return { shadow: mix(body, [20, 18, 16], 0.55), body, lit: mix(body, [255, 255, 255], 0.72) };
  }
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
    if (!S.sl) return null;
    const w = $('pNozzle').value === 'as' ? S.sl.width : +$('pNozzle').value + 0.02, h = $('pLayer').value === 'as' ? S.sl.layer : +$('pLayer').value;
    return { w, h, every: Math.max(1, Math.round(h / S.sl.layer)) };
  }
  // The three flat bands of a bead, as [colour, width, offset down]. Layers are drawn bottom up, so from the side each one
  // covers the top of the one below: only a strip along the bottom of a bead stays in view. The shadow and the highlight are
  // sized and placed inside that strip, so the print keeps the same tones from above and from the side.
  // Where each layer starts among the moves, and how far it steps sideways from the layer below (0 on a straight wall, more
  // on a slope): on a slope more of each bead stays in view.
  function layersOf(P) {
    if (P.at) return; P.at = [0]; for (let i = 1; i < P.n; i++) if (P.lay[i] !== P.lay[i - 1]) P.at.push(i); P.at.push(P.n);
    const half = [], a = P.xyz; P.step = [];
    for (let s = 0; s + 1 < P.at.length; s++) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let i = P.at[s]; i < P.at[s + 1]; i++) { const x = a[i * 5 + 2], y = a[i * 5 + 3]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      half.push((x1 - x0 + y1 - y0) / 4); P.step.push(s ? Math.min(3, Math.abs(half[s] - half[s - 1])) : 0);
    }
    for (let s = 1; s + 1 < P.step.length; s++) P.step[s] = (P.step[s] + P.step[s + 1]) / 2;   // evened out between neighbours
    if (P.step.length > 1) P.step[0] = P.step[1];
  }
  function bandsOf(B, k, sp, cp, step, q) {   // q: how much finer than the screen the picture is painted (2 on the graphics card, else 1)
    q = q || 1;
    const bw = Math.max(1, k * Math.hypot(B.h * sp, B.w * cp)), pitch = k * (S.sl.layer * B.every * sp + (step || 0) * B.every * cp);   // a bead's thickness on screen, and the step between layers
    const vis = Math.min(bw, Math.max(pitch, bw * cp * cp)), e = 0.14 * vis, C = beadColours();
    // From far off a bead is two or three pixels thick, and its shadow line can't get thinner than the screen draws it: it
    // would take over and the print would go dark. So the shadow is lightened there by as much as it is over-drawn, and
    // the print keeps the tone it has close up while each strand keeps its edge.
    const thin = 0.9 / q, over = Math.max(0, Math.min(1, 1 - e / thin)), S0 = hex(C.shadow), B0 = hex(C.body), L0 = hex(C.lit);
    const fs = Math.min(0.55, Math.max(e, thin) / Math.max(vis, 1)), avg = B0.map((b, i) => 0.14 * S0[i] + 0.22 * L0[i] + 0.64 * b);
    const body = over ? '#' + B0.map((b, i) => Math.round(Math.max(b, Math.min(b + (L0[i] - b) * 0.45, (avg[i] - fs * S0[i] - 0.22 * L0[i]) / (1 - fs - 0.22)))).toString(16).padStart(2, '0')).join('') : C.body;
    // Moire: where layers stack closer than about three pixels (a wall seen from the side, from far off), dark and light
    // lines that fine beat against the screen's own grid and draw false rings. So their contrast fades out as they get that
    // close, down to a faint trace of each bead's edge. Painted at twice the screen's fineness and shrunk, lines can be
    // nearly twice as close before that happens, and the trace that is left is too weak to draw rings.
    const lo = 1.5 - 0.6 * (q - 1), hi = 3.2 - 1.1 * (q - 1), c = Math.max(0, Math.min(1, (vis - lo) / (hi - lo))), cc = Math.max(0.2, c * c * (3 - 2 * c));
    const tone = (col) => '#' + hex(col).map((v, i) => Math.round(avg[i] + (v - avg[i]) * cc).toString(16).padStart(2, '0')).join('');
    const out = [[tone(C.shadow), bw, 0], [tone(body), bw - e, -e / 2], [tone(C.lit), 0.22 * vis, bw / 2 - e - 0.55 * (vis - e)]];
    out.plain = 1 - cc;      // how far the strands have faded: a plain wall is shaded by height instead, so it keeps its form
    return out;
  }
  const nth = (k) => k === 2 ? 'second' : k === 3 ? 'third' : k + 'th';
  function beadWords() {
    const b = bead(), on = !!b; $('pNozzle').disabled = $('pLayer').disabled = !on;

    let t = '';
    if (on && ($('pNozzle').value !== 'as' || $('pLayer').value !== 'as')) {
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
    S.cx = (x0 + x1) / 2; S.cy = (y0 + y1) / 2; S.cz = (z0 + z1) / 2; S.r = Math.max(1, Math.hypot(x1 - x0, y1 - y0) / 2 * 0.75, (z1 - z0) / 2); S.zoom = 1; S.px = S.py = 0; S.refit = true;
    const step = Math.max(x1 - x0, y1 - y0) > 400 ? 50 : 10, gx0 = Math.floor(x0 / step - 1) * step, gx1 = Math.ceil(x1 / step + 1) * step, gy0 = Math.floor(y0 / step - 1) * step, gy1 = Math.ceil(y1 / step + 1) * step, g = [];
    for (let x = gx0; x <= gx1 + 1e-6; x += step) g.push(x, gy0, x, gy1, z0); for (let y = gy0; y <= gy1 + 1e-6; y += step) g.push(gx0, y, gx1, y, z0);
    if (G && S.bedBuf) { G.gl.deleteBuffer(S.bedBuf); S.bedBuf = null; } S.bed = new Float32Array(g);
  }
  function frame(W, H) {     // on opening a file: the print, as it stands at this angle, fills 80% of the stage and sits in its middle
    if (!S.refit || !S.clean) return; S.refit = false;
    // measured on the moves themselves, turned as they are now; the odd few far from the rest (a purge line) don't count
    const cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), cp = Math.cos(S.pitch), sp = Math.sin(S.pitch), a = S.clean.xyz, n = S.clean.n;
    const step = Math.max(1, Math.floor(n / 30000)), m = Math.ceil(n / step), U = new Float32Array(m), V = new Float32Array(m);
    for (let i = 0, j = 0; i < n; i += step, j++) { const x = a[i * 5 + 2] - S.cx, y = a[i * 5 + 3] - S.cy, z = a[i * 5 + 4] - S.cz; U[j] = x * cy - y * sy; V[j] = z * sp + (x * sy + y * cy) * cp; }
    U.sort(); V.sort(); const lo = Math.floor(m * 0.001), hi = Math.min(m - 1, Math.ceil(m * 0.999)), u0 = U[lo], u1 = U[hi], v0 = V[lo], v1 = V[hi];
    S.zoom = 0.8 * Math.min(W / Math.max(u1 - u0, 1e-3), H / Math.max(v1 - v0, 1e-3)) / (Math.min(W, H) * 0.44 / S.r); S.px = (u0 + u1) / 2; S.py = (v0 + v1) / 2;
  }
  function size() {
    if (S.shot) { const [w, h] = S.shot; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } return Math.max(1, Math.max(w, h) / 900); }   // a still for the Instagram image
    const d = Math.min(2, window.devicePixelRatio || 1), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return d;
  }
  // On the graphics card every move is one instance of a small quad: the card turns, places and widens it, and rounds its
  // ends, so turning the print costs a few draw calls instead of a hundred thousand strokes.
  function glStart(c) {
    let gl = null; try { gl = c.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true }); } catch (e) { /* no WebGL: the 2D canvas draws instead */ }
    if (!gl) return null;
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null; };
    const vs = sh(gl.VERTEX_SHADER, `#version 300 es
      layout(location=0) in vec2 corner; layout(location=1) in vec4 ab; layout(location=2) in float z;
      uniform vec4 rot; uniform vec3 mid; uniform vec4 view; uniform vec3 stroke;   // rot: cos/sin of yaw, cos/sin of pitch; view: x0, y0, scale, -; stroke: half width, y offset, -
      uniform vec2 size; uniform vec3 lamp; out vec2 vp; out vec2 va; out vec2 vb; out float lit;   // lamp: its direction across the bed as seen now, and its strength
      vec2 proj(vec2 p) { vec2 q = p - mid.xy; return vec2(view.x + (q.x * rot.x - q.y * rot.y) * view.z, view.y - ((z - mid.z) * rot.w + (q.x * rot.y + q.y * rot.x) * rot.z) * view.z + stroke.y); }
      void main() {
        va = proj(ab.xy); vb = proj(ab.zw); vec2 d = vb - va; float L = length(d); d = L > 1e-4 ? d / L : vec2(1.0, 0.0);
        float hw = stroke.x + 1.0; vp = mix(va, vb, corner.x) + d * (corner.x * 2.0 - 1.0) * hw + vec2(-d.y, d.x) * corner.y * hw;
        vec2 m = ab.zw - ab.xy, t = vec2(m.x * rot.x - m.y * rot.y, m.x * rot.y + m.y * rot.x); float n = length(t);   // the move, turned with the view
        lit = 1.0 + lamp.z * (2.0 * (n > 1e-5 ? abs(t.x * lamp.y - t.y * lamp.x) / n : 0.5) - 1.1);                   // a wall facing the lamp is lighter, one edge-on to it darker
        gl_Position = vec4(vp.x / size.x * 2.0 - 1.0, 1.0 - vp.y / size.y * 2.0, 0.0, 1.0);
      }`);
    const fs = sh(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float; in vec2 vp; in vec2 va; in vec2 vb; in float lit; uniform vec3 stroke; uniform vec4 colour; out vec4 o;
      void main() {
        vec2 d = vb - va, q = vp - va; float t = clamp(dot(q, d) / max(dot(d, d), 1e-6), 0.0, 1.0);
        float a = clamp(stroke.x - length(q - d * t) + 0.5, 0.0, 1.0) * colour.a; if (a <= 0.0) discard; o = vec4(min(colour.rgb * lit, 1.0) * a, a);
      }`);
    if (!vs || !fs) return null;
    const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    // a second, tiny program lays a finished picture over the stage at a given strength: the faded beads while turning
    const bv = sh(gl.VERTEX_SHADER, `#version 300 es
      layout(location=0) in vec2 corner; out vec2 uv; void main() { uv = vec2(corner.x, corner.y * 0.5 + 0.5); gl_Position = vec4(corner.x * 2.0 - 1.0, corner.y, 0.0, 1.0); }`);
    const bf = sh(gl.FRAGMENT_SHADER, `#version 300 es
      precision mediump float; in vec2 uv; uniform sampler2D pic; uniform float strength; uniform vec3 soft; out vec4 o;
      // soft: how far the picture goes out of focus at its top and bottom (across, up), and the height that stays sharp.
      // A print too fine to show its beads is seen as through a tilted lens, sharp in a band across its middle.
      void main() {
        float d = smoothstep(0.1, 0.5, abs(uv.y - soft.z)); vec2 r = soft.xy * d;
        if (r.y <= 0.0) { o = texture(pic, uv) * strength; return; }
        vec4 c = texture(pic, uv) * 2.0;
        for (int i = 0; i < 12; i++) { float a = float(i) * 2.399963, q = sqrt((float(i) + 0.5) / 12.0); c += texture(pic, uv + r * q * vec2(cos(a), sin(a))); }
        o = c / 14.0 * strength; }`);
    const lay = gl.createProgram(); if (bv && bf) { gl.attachShader(lay, bv); gl.attachShader(lay, bf); gl.linkProgram(lay); }
    const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const u = {}; for (const n of ['rot', 'mid', 'view', 'stroke', 'size', 'colour', 'lamp']) u[n] = gl.getUniformLocation(pr, n);
    c.addEventListener('webglcontextlost', (e) => e.preventDefault()); c.addEventListener('webglcontextrestored', () => location.reload());
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE), fine = (W, H) => (W * 2 <= maxTex && H * 2 <= maxTex && W * H * 4 <= 24e6) ? 2 : (W * 1.5 <= maxTex && H * 1.5 <= maxTex && W * H * 2.25 <= 24e6) ? 1.5 : 1;
    return { gl, pr, quad, u, lay, fine, layU: gl.getUniformLocation(lay, 'strength'), softU: gl.getUniformLocation(lay, 'soft'), fbo: gl.createFramebuffer(), tex: gl.createTexture(), tw: 0, th: 0 };
  }
  function glBuffer(P) {     // a file's moves, handed to the card once
    const gl = G.gl; P.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, P.buf); gl.bufferData(gl.ARRAY_BUFFER, P.xyz, gl.STATIC_DRAW);
    layersOf(P);
  }
  function glFree(P) { if (G && P && P.buf) { G.gl.deleteBuffer(P.buf); P.buf = null; } }
  const rgb = (hex, a) => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255, a];
  function glPaint(moving) {
    const d = size(), W = cv.width, H = cv.height, gl = G.gl, u = G.u; frame(W, H); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const P = S.show === 'mud' && S.mud ? S.mud : S.clean; if (!P || !P.n) return;
    if (!P.buf) glBuffer(P);
    const top = +$('lay').value - 1, k = Math.min(W, H) * 0.44 / S.r * S.zoom, sp = Math.sin(S.pitch), cp = Math.cos(S.pitch), B = bead();
    gl.useProgram(G.pr); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform4f(u.rot, Math.cos(S.yaw), Math.sin(S.yaw), cp, sp); gl.uniform3f(u.mid, S.cx, S.cy, S.cz); gl.uniform4f(u.view, W / 2 - S.px * k, H / 2 + S.py * k, k, 0); gl.uniform2f(u.size, W, H); gl.uniform3f(u.lamp, 0, 1, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, G.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, P.buf); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); gl.vertexAttribDivisor(1, 1); gl.vertexAttribDivisor(2, 1);
    if (S.bed) {             // the bed under the print: a ruled mat, a square every 10mm
      if (!S.bedBuf) { S.bedBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, S.bedBuf); gl.bufferData(gl.ARRAY_BUFFER, S.bed, gl.STATIC_DRAW); }
      gl.bindBuffer(gl.ARRAY_BUFFER, S.bedBuf); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 20, 16);
      const c = [38 / 255, 36 / 255, 34 / 255];
      gl.uniform3f(u.stroke, 0.5 * d, 0, 0); gl.uniform4f(u.colour, c[0], c[1], c[2], 0.13); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, S.bed.length / 5);
      gl.bindBuffer(gl.ARRAY_BUFFER, P.buf);
    }
    const run = (i0, i1) => { if (i1 <= i0) return; gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 20, i0 * 20); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 20, i0 * 20 + 16); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, i1 - i0); };
    let last = 0; while (last + 1 < P.at.length && P.lay[P.at[last]] <= top) last++;      // the layers up to the slider
    const lines = () => {    // the toolpath as a line drawing: many moves get finer, lighter lines, so it stays a drawing
      const dense = Math.min(1, 9000 / P.n * Math.sqrt(S.zoom)), c = [38 / 255, 36 / 255, 34 / 255];
      gl.uniform3f(u.stroke, (0.35 + 0.35 * dense) * d / 2, 0, 0); gl.uniform4f(u.colour, c[0], c[1], c[2], 0.1 + 0.6 * dense); run(0, P.at[last]);
    };
    if (!B) { lines(); return; }
    // beads: a layer at a time, bottom up, each as three flat bands (shadow, body, highlight). While the print is being
    // turned or moved they fade to a fifth, and the toolpath shows through them.
    // A still picture is painted on a sheet twice as fine as the screen and shrunk onto it, which keeps close-set lines from
    // beating against the pixels. While turning, the sheet is half size and without the highlight: a sixth of the painting.
    const q = G.fine(W, H), sc = moving ? 0.5 : q, tw = Math.round(W * sc), th = Math.round(H * sc), sheet = true; let plainSum = 0, plainN = 0;
    const nLay = Math.max(1, P.lay[P.n - 1]), made = new Map();
    const bandsAt = (s) => { const key = Math.round(P.step[s] * 20); let b = made.get(key); if (!b) { const raw = bandsOf(B, k, sp, cp, key / 20, q); b = raw.map(([c, w, off]) => [rgb(c, 1), w * sc, off * sc]); if (moving) b.length = 2; b.plain = raw.plain; made.set(key, b); } return b; };
    if (sheet) {
      gl.bindTexture(gl.TEXTURE_2D, G.tex);
      if (G.tw !== tw || G.th !== th) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); G.tw = tw; G.th = th; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, G.tex, 0); gl.viewport(0, 0, tw, th); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(u.view, (W / 2 - S.px * k) * sc, (H / 2 + S.py * k) * sc, k * sc, 0); gl.uniform2f(u.size, tw, th);
    }
    for (let s = 0; s < last; s++) {
      if (P.lay[P.at[s]] % B.every) continue;
      const bands = bandsAt(s); plainSum += bands.plain; plainN++; const f = 1 + bands.plain * 0.1 * (P.lay[P.at[s]] / nLay - 0.55);   // a little darker low down, lighter at the top
      gl.uniform3f(u.lamp, -0.57, 0.82, 0.07 + 0.17 * bands.plain);   // a lamp from the front left: a plain wall leans on it for its roundness, a wall of strands only a little
      for (const [c, w, off] of bands) { gl.uniform3f(u.stroke, w / 2, off, 0); gl.uniform4f(u.colour, Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f), c[3]); run(P.at[s], P.at[s + 1]); }
    }
    gl.uniform3f(u.lamp, 0, 1, 0);
    if (sheet) {             // the sheet, laid over the stage: whole when still, at a fifth while turning, with the toolpath over it
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(G.lay); gl.uniform1f(G.layU, moving ? 0.2 : 1);
      const pl = plainN ? plainSum / plainN : 0, t = moving ? 0 : Math.max(0, Math.min(1, (pl - 0.35) / 0.4)), soft = t * t * (3 - 2 * t) * 0.016;   // only a print whose beads are too fine to show
      gl.uniform3f(G.softU, soft * H / W, soft, 0.5 - S.py * k / H); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.useProgram(G.pr); gl.uniform4f(u.view, W / 2 - S.px * k, H / 2 + S.py * k, k, 0); gl.uniform2f(u.size, W, H);
    }
    if (moving) lines();
  }
  let raf = 0;
  function draw(rough) { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => paint(rough)); }
  function paint(rough) {
    if (G) return glPaint(rough);
    const d = size(), W = cv.width, H = cv.height; frame(W, H); ctx.clearRect(0, 0, W, H);
    const P = S.show === 'mud' && S.mud ? S.mud : S.clean; if (!P) return;
    const a = P.xyz, lay = P.lay, top = +$('lay').value - 1, k = Math.min(W, H) * 0.44 / S.r * S.zoom;
    const cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), cp = Math.cos(S.pitch), sp = Math.sin(S.pitch);
    const X0 = W / 2 - S.px * k, Y0 = H / 2 + S.py * k, B = bead();
    if (B && !rough) {   // beads: a layer at a time, bottom up, each as three flat bands (shadow, body, highlight)
      layersOf(P);
      ctx.lineCap = ctx.lineJoin = 'round';
      for (let s = 0; s + 1 < P.at.length; s++) {
        const i0 = P.at[s], i1 = P.at[s + 1], L = lay[i0]; if (L > top) break; if (L % B.every) continue;
        const bands = bandsOf(B, k, sp, cp, P.step[s]);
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
    ctx.lineWidth = (0.35 + 0.35 * dense) * d; ctx.strokeStyle = 'rgba(' + '38,36,34,' + (0.22 + 0.5 * dense).toFixed(3) + ')'; ctx.lineCap = 'round';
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
    S.zoom = Math.max(0.2, Math.min(200, S.zoom * f)); const k1 = base * S.zoom;
    S.px = ux - ((e.clientX - r.left) * d - cv.width / 2) / k1; S.py = uy + ((e.clientY - r.top) * d - cv.height / 2) / k1;
  }
  const touch = new Map(); let pinch = 0;
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); touch.set(e.pointerId, e); pinch = 0; S.drag = touch.size === 1 ? { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.button === 1 || e.shiftKey } : null; });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('dblclick', () => { S.refit = true; draw(); });
  function pan(dx, dy) { const r = cv.getBoundingClientRect(), k = Math.min(cv.width, cv.height) * 0.44 / S.r * S.zoom / (cv.width / r.width); S.px -= dx / k; S.py += dy / k; }
  cv.addEventListener('pointermove', (e) => {
    if (!touch.has(e.pointerId)) return; touch.set(e.pointerId, e);
    if (touch.size === 2 && S.clean) {
      const [p, q] = [...touch.values()], dist = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY) || 1;
      const mx = (p.clientX + q.clientX) / 2, my = (p.clientY + q.clientY) / 2;
      if (pinch) { pan(mx - pinch.x, my - pinch.y); zoomAt({ clientX: mx, clientY: my }, dist / pinch.d); }   // two fingers: move and zoom
      pinch = { d: dist, x: mx, y: my }; draw(true); return;
    }
    if (!S.drag) return;
    if (S.drag.pan) pan(e.clientX - S.drag.x, e.clientY - S.drag.y);
    else { S.yaw += (e.clientX - S.drag.x) * 0.01; S.pitch = Math.max(0.05, Math.min(1.5, S.pitch - (e.clientY - S.drag.y) * 0.01)); }
    S.drag = { x: e.clientX, y: e.clientY, pan: S.drag.pan }; draw(true);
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
          if (G[m] & 4) e += I[de + q++];
          if ((G[m] & 4) && (G[m] & 3)) out.push('G1' + xy + ' E' + (e / 1000).toFixed(3) + '\n');
          else out.push('G0' + xy + '\n' + ((G[m] & 4) ? 'G92 E' + (e / 1000).toFixed(3) + '\n' : ''));   // a travel that carries an E: the plastic went elsewhere, so only the counter moves
        }
      }
      open('bowl.gcode', out.join(''));
    } catch (err) { S.busy = false; status(); say('warn', 'Couldn’t load the bowl: ' + (err.message || err)); }
  });
  $('bSave').addEventListener('click', async () => {
    if (!S.text) return;
    if (window.YAShare && !(await YAShare.credit())) return;   // the credit ask, before the file
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([S.text], { type: 'text/plain' }));
    a.download = S.name.replace(/\.(gcode|gco|g)$/i, '') + ' muddled ' + tag() + '.gcode';   // named as the skill names it
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });

  // ---------- the Instagram image (/tools/share.js) ----------
  function still(w, h) {     // the print at its current angle, drawn w × h and framed to fill 80% of it, copied before the browser clears it
    const k = Math.min(1, 2400 / Math.max(w, h)), keep = { zoom: S.zoom, px: S.px, py: S.py };
    S.shot = [Math.round(w * k), Math.round(h * k)]; S.refit = true;
    try { paint(false); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); return c; }
    finally { S.shot = null; S.refit = false; Object.assign(S, keep); draw(); }
  }
  const tag = () => { const m = S.rep; return (m.ramp ? m.ramp.split(' ').map((q) => 'L' + q.replace(':', 'j')).join(' ') : 'j' + m.jitter_pct) + ' s' + m.seed; };
  share = window.YAShare ? YAShare.attach({
    tool: 'G-code muddler', url: 'yardenamir.com/tools/muddler', button: $('bReset').parentNode,
    ready: () => !!S.text && !S.busy, picture: still,
    title: () => S.name.replace(/\.(gcode|gco|g)$/i, '') + ', muddled',
    details: () => {
      const p = $('mProg').checked && S.pts.length ? 'Jitter ' + S.pts.map((q) => fmt(q[1], 2) + '%').join(' to ') : 'Jitter ' + fmt($('mJitter').value, 2) + '%';
      return [p, 'Shift ' + fmt($('mShift').value, 1) + 'mm', 'Reach ' + fmt($('mReach').value, 1), 'Seed ' + $('mSeed').value, S.moves.toLocaleString('en') + ' moves'];
    },
    file: () => S.name.replace(/\.(gcode|gco|g)$/i, '') + ' muddled ' + tag(),
  }) : null;

  // ---------- the controls ----------
  function set(p) {
    $('mJitter').value = p.jitter; S.pts = []; $('mShift').value = p.shift; $('mReach').value = p.reach; $('mSeed').value = p.seed;
    $('mDir').value = p.dir; $('mExtrude').value = p.extrude; $('mSkirt').checked = p.skirt; $('mProg').checked = p.prog; labels();
  }
  const soon = () => { labels(); request(true); };
  ['mJitter', 'mShift', 'mReach'].forEach((id) => $(id).addEventListener('input', soon));
  ['mSeed', 'mDir', 'mExtrude', 'mSkirt'].forEach((id) => $(id).addEventListener('change', () => request()));
  // ---------- progressive: the jitter at chosen layers, changing evenly between them (the skill's --ramp) ----------
  function ptsDraw() {      // two points only on the site: the first layer and the top layer
    const box = $('mPts'); box.textContent = ''; box.className = 'grid2';   // side by side, in the jitter slider's place, so nothing below moves
    S.pts.forEach((q, i) => {
      const row = document.createElement('label'); row.className = 'field';
      row.innerHTML = '<span><span>' + (i ? 'Top' : 'First') + '</span> <output></output></span><input type="range" min="0" max="1" step="0.01">'
        + '<p class="hint">' + (i ? 'The jitter at the top layer. The layers between change evenly.' : 'The jitter at the first layer. 0 is a clean first layer.') + '</p>';
      const J = row.querySelector('input'); J.value = q[1];
      J.addEventListener('input', () => { q[1] = +J.value; labels(); request(true); });
      box.appendChild(row);
    });
    labels();
  }
  function ptsFit() {      // a new file: the second point sits on its top layer
    if (S.pts.length) { S.pts[0][0] = 1; S.pts[S.pts.length - 1][0] = Math.max(2, S.layers); }
  }
  $('mProg').addEventListener('change', () => {   // on: a clean first layer, rising to the jitter that was set; off: the higher of the two everywhere
    if ($('mProg').checked) S.pts = [[1, 0], [Math.max(2, S.layers), +$('mJitter').value]]; else if (S.pts.length) $('mJitter').value = Math.max(...S.pts.map((q) => q[1]));
    ptsDraw(); request();
  });

  // ---------- arcs: asked about before any is converted, with the skill's two settings ----------
  const arcSet = () => ({ tol: +$('arcTol').value, len: +$('arcLen').value >= 5 ? Infinity : +$('arcLen').value });
  function arcLabels() {
    const p = arcSet(), f = S.arcFound; $('arcTolOut').textContent = p.tol.toFixed(3) + 'mm'; $('arcLenOut').textContent = p.len === Infinity ? 'no limit' : fmt(p.len, 2) + 'mm';
    for (const r of $('arcs').querySelectorAll('input[type=range]')) r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100).toFixed(1) + '%');
    if (!f) return;
    const lens = []; let moves = 0;
    for (let i = 0; i < f.length; i += 2) {     // as the engine splits them
      const k = Math.max(1, Math.ceil(f[i + 1] / Math.min(f[i] > p.tol ? 2 * Math.acos(1 - p.tol / f[i]) : Math.PI / 2, p.len / f[i]) - 1e-6)); moves += k; lens.push([f[i] * f[i + 1] / k, k]);
    }
    lens.sort((a, b) => a[0] - b[0]); let half = moves / 2, typical = 0; for (const [l, k] of lens) { typical = l; half -= k; if (half <= 0) break; }
    $('arcStat').textContent = moves.toLocaleString('en') + ' straight moves, typically ' + fmt(typical, 2) + 'mm long.';
  }
  function arcShow() {
    const n = S.arcFound.length / 2;
    $('arcWhy').textContent = S.name + ' draws its curves with ' + n.toLocaleString('en') + ' arc move' + (n === 1 ? '' : 's') + '. The muddler shuffles straight moves, so the arcs have to be converted first.';
    $('arcTol').value = 0.006; $('arcLen').value = 5; $('arcGo').disabled = false; $('drop').hidden = true; $('bOther').hidden = $('pColour').hidden = $('bClean').hidden = true; $('arcs').hidden = false; arcLabels(); $('arcGo').focus();
  }
  $('arcTol').addEventListener('input', arcLabels); $('arcLen').addEventListener('input', arcLabels);
  $('arcs').addEventListener('submit', (e) => {
    e.preventDefault(); if (!S.arcFound || S.busy) return;
    S.busy = true; $('arcGo').disabled = true; $('arcStat').textContent = 'Converting…'; status(); worker.postMessage({ id: ++S.seq, arc: arcSet() });
  });
  $('arcCancel').addEventListener('click', () => {      // nothing is converted and nothing is kept: back to the empty bench
    if (worker) worker.terminate(); worker = null; S.arcFound = null; S.name = ''; S.busy = false; $('arcs').hidden = true; $('drop').hidden = false; status();
  });
  $('mSeedNew').addEventListener('click', () => { $('mSeed').value = 1 + Math.floor(Math.random() * 99998); request(); });
  $('bReset').addEventListener('click', () => { set(SITE); request(); });
  $('lay').addEventListener('input', () => { labels(); draw(); });
  // the Clean button: the clean print shows only while it is held down
  const hold = (on) => { const v = on ? 'clean' : 'mud'; if (S.show === v) return; S.show = v; $('bClean').classList.toggle('held', on); status(); draw(); };
  $('bClean').addEventListener('pointerdown', (e) => { e.preventDefault(); $('bClean').setPointerCapture(e.pointerId); hold(true); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) $('bClean').addEventListener(n, () => hold(false));
  $('bClean').addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true); } });
  $('bClean').addEventListener('keyup', () => hold(false));
  $('bClean').addEventListener('contextmenu', (e) => e.preventDefault());
  const shade = (b) => { if (!b) return; S.colour = b.dataset.c; for (const x of $('pColour').children) { x.setAttribute('aria-checked', x === b); x.tabIndex = x === b ? 0 : -1; } draw(); };
  $('pColour').addEventListener('click', (e) => shade(e.target.closest('button')));
  $('pColour').addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault();
    const all = [...$('pColour').children], n = all[(all.indexOf(document.activeElement) + d + all.length) % all.length]; n.focus(); shade(n); });
  for (const x of $('pColour').children) x.tabIndex = x.getAttribute('aria-checked') === 'true' ? 0 : -1;
  $('pNozzle').addEventListener('change', () => { beadLists(); $('pLayer').value = $('pNozzle').value === 'as' ? 'as' : mm(nozzleOf() / 2); beadWords(); status(); draw(); });
  $('pLayer').addEventListener('change', () => { beadWords(); status(); draw(); });
  set(SITE); beadLists(); beadWords(); status();
})();
