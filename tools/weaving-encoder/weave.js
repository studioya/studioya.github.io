/* The weaving encoder's bench: the message is set on a canvas, the engine (weave-engine.js) weaves around it, and the
   result is drawn on the graphics card, to turn and save as an STL or as a weaving draft. Nothing leaves the browser. */
(() => {
  const $ = (id) => document.getElementById(id);
  const E = window.WeaveEngine;
  const KEYS = ['text', 'size', 'angle', 'font', 'weight', 'float', 'L', 'D', 'gap', 'flat', 'wave', 'bump', 'drift', 'seed'];
  const S = { m: null, plain: null, held: false, colour: 'pine', yaw: 0, tilt: 0.55, zoom: 1, px: 0, py: 0, drag: null, warn: '', seq: 0 };
  const COL = { pine: [0.86, 0.71, 0.48], oak: [0.78, 0.6, 0.36], clay: [0.71, 0.35, 0.23], white: [0.93, 0.91, 0.88] };
  const cv = $('cv');

  // ---------- settings ----------
  function opts() {
    const o = {};
    for (const k of KEYS) {
      const el = $('w_' + k);
      o[k] = el.type === 'checkbox' ? el.checked : (el.type === 'range' || el.type === 'number') ? +el.value : el.value;
    }
    o.text = o.text.trim();
    const ws = $('w_font').selectedOptions[0].dataset.w.split(',');   // the font's weights: regular, and the heaviest
    o.wt = +(o.weight === 'heavy' ? ws[ws.length - 1] : ws[0]);
    return o;
  }
  function reset() {
    for (const k of KEYS) {
      const el = $('w_' + k), v = E.DEF[k];
      if (el.type === 'checkbox') el.checked = v; else el.value = v;
    }
    outs();
  }
  function outs() {
    const o = opts(), c = E.counts(o);
    const put = (k, s) => { const el = $('w_' + k + 'Out'); if (el) el.textContent = s; };
    put('size', o.size + 'mm'); put('angle', o.angle + '°'); put('L', o.L + 'mm'); put('D', o.D + 'mm'); put('gap', o.gap + 'mm');
    put('flat', (o.D / o.flat).toFixed(1) + 'mm thick'); put('wave', '±' + o.wave + 'mm'); put('bump', o.bump ? o.bump + 'mm' : 'sharp');
    put('drift', o.drift ? '±' + o.drift + 'mm' : 'off');
    put('L', o.L + 'mm, ' + (c.n - 2) + ' strands');
    $('w_weight').disabled = $('w_font').selectedOptions[0].dataset.w.indexOf(',') < 0;
    fontIn(o.font).then(() => { $('w_text').style.fontFamily = '"' + o.font + '", "IBM Plex Sans Hebrew", sans-serif'; $('w_text').style.fontWeight = o.wt; });
    $('w_seedField').hidden = !o.drift;
    for (const r of document.querySelectorAll('.bench input[type=range]')) r.style.setProperty('--p', ((r.value - r.min) / ((r.max - r.min) || 1) * 100).toFixed(1) + '%');
  }

  // a Google Font's stylesheet, added to the page the first time the font is chosen
  const fontsIn = {};
  function fontIn(name) {
    if (!fontsIn[name]) fontsIn[name] = new Promise((done) => {
      const opt = [...$('w_font').options].find((x) => x.value === name), ws = opt ? opt.dataset.w.split(',') : ['400'];
      const l = document.createElement('link'); l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=' + name.replace(/ /g, '+') + (ws.length > 1 ? ':wght@' + ws.join(';') : '') + '&display=swap';
      l.onload = l.onerror = () => done(); document.head.appendChild(l);
    });
    return fontsIn[name];
  }

  // ---------- the message, set on a canvas: mask.a is the letters' alpha, one byte a pixel ----------
  const tc = document.createElement('canvas'), tx = tc.getContext('2d', { willReadFrequently: true });
  let inkKey = '', inkMask = null;
  async function inker(o) {
    if (!o.text) { S.warn = ''; return null; }
    const c = E.counts(o), key = [o.text, o.size, o.angle, o.font, o.wt, o.L, c.n].join('|');
    if (key === inkKey) return inkMask;                      // the letters only change with these
    const fam = '"' + o.font + '", "IBM Plex Sans Hebrew", sans-serif', sc = Math.min(3, 1500 / o.L);
    await fontIn(o.font);
    try { await document.fonts.load(o.wt + ' 100px "' + o.font + '"', o.text); } catch (e) { /* the fallback font draws instead */ }
    const W = Math.ceil(o.L * sc);
    tc.width = tc.height = W;
    tx.setTransform(1, 0, 0, 1, 0, 0); tx.clearRect(0, 0, W, W);
    const cx = o.L / 2, cy = (c.n - 1) * c.s / 2, a = o.angle * Math.PI / 180;
    tx.translate(cx * sc, (o.L - cy) * sc); tx.rotate(-a);
    tx.font = o.wt + ' ' + (o.size / 0.7 * sc) + 'px ' + fam; tx.textAlign = 'center'; tx.textBaseline = 'alphabetic'; tx.fillStyle = '#000';
    tx.fillText(o.text, 0, o.size * sc / 2);
    // does the message fit? the corners of the letters' own box, turned, must stay on the weave (2mm to spare)
    const mt = tx.measureText(o.text), x0 = -mt.actualBoundingBoxLeft / sc, x1 = mt.actualBoundingBoxRight / sc;
    const y0 = (mt.actualBoundingBoxDescent / sc) - o.size / 2, y1 = (mt.actualBoundingBoxAscent / sc) - o.size / 2;
    S.warn = [[x0, -y0], [x1, -y0], [x1, y1], [x0, y1]].some(([u, v]) => {
      const x = cx + u * Math.cos(a) - v * Math.sin(a), y = cy + u * Math.sin(a) + v * Math.cos(a);
      return x < -2 || y < -2 || x > o.L + 2 || y > o.L + 2;
    }) ? 'The message runs past the edge of the weave: make the letters smaller or the weave larger.' : '';
    const px = tx.getImageData(0, 0, W, W).data, al = new Uint8Array(W * W);
    for (let i = 0; i < al.length; i++) al[i] = px[i * 4 + 3];
    inkKey = key; inkMask = { a: al, W, sc, L: o.L };
    return inkMask;
  }

  // ---------- weaving, in the worker; only the newest request counts ----------
  const worker = new Worker('weave-worker.js?v=5');
  let busy = false, queued = null, last = null;
  async function make(rough) {
    const seq = ++S.seq, o = opts(), mask = await inker(o);
    if (seq !== S.seq) return;
    queued = { seq, o, mask, detail: rough ? 5e5 : 1.2e6, rough }; S.mask = mask;
    $('readout').classList.add('busy');
    pump();
  }
  function pump() {
    if (busy || !queued) return;
    busy = true; last = queued; queued = null;
    worker.postMessage(last);
  }
  worker.onmessage = (ev) => {
    busy = false;
    const m = ev.data;
    if (m.stl) { saving = false; $('bSave').textContent = 'Save STL'; save(m.stl, 'handmade-weave-' + slug() + '.stl', 'model/stl'); report(); pump(); return; }
    if (m.plainOf) { S.plain = m; if (S.held) { upload(m); draw(); } pump(); return; }
    if (m.seq === S.seq || !queued) {
      const first = !S.m;
      S.m = m; S.plain = null;
      if (!S.held) upload(m);
      if (first) fit();
      report(); draw();
      if (!m.rough && !queued) { busy = true; worker.postMessage({ seq: m.seq, o: Object.assign({}, m.o, { plain: true }), mask: null, detail: 6e5 }); }
    }
    pump();
  };
  let saving = false;
  const stlMB = (o) => { const n = E.counts(o).n, f = 6.4 * n * n * 3 * 12, d = f <= 6e6 ? { q: 3, segs: 12 } : E.detailFor(Object.assign({}, E.DEF, o), 6e6), t = 6.4 * n * n * d.q * d.segs; return Math.max(1, Math.round((84 + t * 50) / 1048576)); };
  let timer = 0;
  function later(rough) { clearTimeout(timer); timer = setTimeout(() => make(rough), rough ? 16 : 0); }
  function report() {
    const m = S.m, n = m.n - 2;
    if (!queued && !busy) $('readout').classList.remove('busy');
    $('readText').textContent = n + ' × ' + n + ' STRANDS · ' + m.o.L + 'MM' + (m.o.text ? ' · “\u2068' + m.o.text.toUpperCase() + '\u2069”' : '');
    const rows = [['Strands', n + ' warp, ' + n + ' weft'],
      ['Floating', m.pressed ? m.pressed.toLocaleString('en') + ' of ' + (n * n).toLocaleString('en') : 'none'],
      ['STL', 'about ' + stlMB(m.o) + 'MB, ' + (m.zmax - m.zmin).toFixed(1) + 'mm deep']];
    $('numbers').querySelector('tbody').innerHTML = rows.map(([a, b]) => '<tr><td>' + a + '</td><td>' + b + '</td></tr>').join('');
    $('numbers').hidden = false;
    const msg = $('msg');
    msg.hidden = !S.warn; msg.className = 'msg warn'; msg.textContent = S.warn;
    $('bSave').disabled = saving; $('bDraft').disabled = false;
  }

  // ---------- drawing ----------
  const gl = cv.getContext('webgl2', { antialias: true });
  let prog = null, vao = null, nIdx = 0;
  if (gl) {
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, `#version 300 es
      in vec3 p; in vec3 n; uniform mat4 M; out vec3 vn; out vec3 vp;
      void main(){ vn = n; vp = p; gl_Position = M * vec4(p, 1.0); }`));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float; in vec3 vn; in vec3 vp; uniform vec3 C; uniform vec2 Z; uniform vec3 E; out vec4 o;
      void main(){
        vec3 n = normalize(vn), V = normalize(E - vp), L = normalize(vec3(-0.45, 0.55, 0.75));
        float d = max(dot(n, L), 0.0), sky = 0.5 + 0.5 * n.z;
        float occ = mix(0.38, 1.0, smoothstep(Z.x, Z.y, vp.z));               // where a strand dips under another, it is in shade
        float rim = 1.0 - max(dot(n, V), 0.0);                                // each strand's edge darkens, so strands stay apart
        float sp = pow(max(dot(reflect(-L, n), V), 0.0), 24.0) * 0.18;        // a little sheen on the top of each float
        vec3 c = C * (0.30 + 0.24 * sky + 0.70 * d) * occ * (1.0 - 0.45 * rim * rim) + sp * occ;
        o = vec4(pow(c, vec3(0.95)), 1.0);
      }`));
    gl.bindAttribLocation(prog, 0, 'p'); gl.bindAttribLocation(prog, 1, 'n');
    gl.linkProgram(prog);
    vao = gl.createVertexArray();
  } else {
    $('readText').textContent = 'THIS BROWSER CAN’T DRAW IN 3D';
  }
  const buf = gl ? [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()] : [];
  function upload(m) {
    if (!gl) return;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf[0]); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf[1]); gl.bufferData(gl.ARRAY_BUFFER, m.nr, gl.STATIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf[2]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.f, gl.STATIC_DRAW);
    nIdx = m.f.length; S.shown = m;
  }
  function fit() { const a = opts().angle * Math.PI / 180; S.yaw = a; S.tilt = 0.3; S.zoom = 1.1; S.px = S.py = 0; }

  // a camera that looks at the middle of the weave from `tilt` off the vertical, with the message's line across the screen
  function matrix(w, h) {
    const m = S.shown, L = m.o.L, cx = L / 2 + S.px, cy = L / 2 + S.py, cz = 0;
    const R = [Math.cos(S.yaw), Math.sin(S.yaw), 0], Fh = [-Math.sin(S.yaw), Math.cos(S.yaw), 0];
    const ct = Math.cos(S.tilt), st = Math.sin(S.tilt);
    const back = [-Fh[0] * st, -Fh[1] * st, ct];                       // from the target to the eye
    const up = [Fh[0] * ct, Fh[1] * ct, st];
    const fov = 0.5, dist = L * 0.9 / Math.tan(fov / 2) / S.zoom * Math.max(1, h / w);
    const eye = [cx + back[0] * dist, cy + back[1] * dist, cz + back[2] * dist]; S.eye = eye;
    const V = [R[0], up[0], back[0], 0, R[1], up[1], back[1], 0, R[2], up[2], back[2], 0,
      -(R[0] * eye[0] + R[1] * eye[1] + R[2] * eye[2]), -(up[0] * eye[0] + up[1] * eye[1] + up[2] * eye[2]), -(back[0] * eye[0] + back[1] * eye[1] + back[2] * eye[2]), 1];
    const f = 1 / Math.tan(fov / 2), near = dist * 0.05, far = dist * 4, asp = w / h;
    const P = [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0];
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += P[k * 4 + r] * V[c * 4 + k]; out[c * 4 + r] = s; }
    return out;
  }
  // the ground behind the weave: one of two fixed grounds, charcoal behind a light colour, white behind a dark one
  function ground(c) {
    const lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    return lum > 0.42 ? [0x3d / 255, 0x3b / 255, 0x38 / 255] : [1, 1, 1];   // charcoal, or white
  }
  let frame = 0, still = 0;
  function draw() { if (!frame) frame = requestAnimationFrame(paint); }
  function moving() {                                   // while turning or a slider moves, draw at screen size; finer once still
    S.moving = true; clearTimeout(still);
    still = setTimeout(() => { S.moving = false; draw(); }, 180);
  }
  function paint() {
    frame = 0;
    if (!gl || !S.shown) return;
    const dpr = window.devicePixelRatio || 1, d = S.moving ? Math.min(dpr, 1.5) : Math.min(3, Math.max(2, dpr * 1.5)), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h); const bg = ground(COL[S.colour]); gl.clearColor(bg[0], bg[1], bg[2], 1); $('stage').classList.toggle('dark', bg[0] + bg[1] + bg[2] < 1.5); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    gl.useProgram(prog); gl.bindVertexArray(vao);
    const m = S.shown, c = COL[S.colour];
    gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'M'), false, matrix(w, h));
    gl.uniform2f(gl.getUniformLocation(prog, 'Z'), m.zmin, m.zmax);
    gl.uniform3fv(gl.getUniformLocation(prog, 'E'), S.eye);
    const wt = m.warpTris || 0;                                                 // the warp a shade darker than the weft
    gl.uniform3fv(gl.getUniformLocation(prog, 'C'), c.map((x) => x * 0.8));
    gl.drawElements(gl.TRIANGLES, wt * 3, gl.UNSIGNED_INT, 0);
    gl.uniform3fv(gl.getUniformLocation(prog, 'C'), c);
    gl.drawElements(gl.TRIANGLES, nIdx - wt * 3, gl.UNSIGNED_INT, wt * 3 * 4);
  }
  window.addEventListener('resize', draw);

  // turning, moving, zooming
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); S.drag = { x: e.clientX, y: e.clientY, pan: e.button !== 0 || e.shiftKey }; });
  cv.addEventListener('pointermove', (e) => {
    if (!S.drag || !S.shown) return;
    moving();
    const dx = e.clientX - S.drag.x, dy = e.clientY - S.drag.y; S.drag.x = e.clientX; S.drag.y = e.clientY;
    if (S.drag.pan) {
      const k = S.shown.o.L * 1.8 / S.zoom / cv.clientHeight, c = Math.cos(S.yaw), s = Math.sin(S.yaw);
      S.px -= (dx * c + dy * s * 1) * k; S.py -= (dx * s - dy * c) * k;
    } else { S.yaw -= dx * 0.008; S.tilt = Math.max(0, Math.min(1.45, S.tilt - dy * 0.006)); }
    draw();
  });
  cv.addEventListener('pointerup', () => { S.drag = null; });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('dblclick', () => { fit(); draw(); });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); moving(); S.zoom = Math.max(0.5, Math.min(12, S.zoom * Math.exp(-e.deltaY * 0.0015))); draw(); }, { passive: false });
  cv.addEventListener('keydown', (e) => {
    const k = { ArrowLeft: [0.08, 0], ArrowRight: [-0.08, 0], ArrowUp: [0, -0.06], ArrowDown: [0, 0.06] }[e.key];
    if (k) { e.preventDefault(); S.yaw += k[0]; S.tilt = Math.max(0, Math.min(1.45, S.tilt + k[1])); draw(); }
    if (e.key === '+' || e.key === '=') { S.zoom *= 1.2; draw(); }
    if (e.key === '-') { S.zoom /= 1.2; draw(); }
  });

  // hold: the plain weave, without the message
  function hold(on) {
    if (!S.m) return;
    S.held = on; $('bPlain').classList.toggle('held', on);
    if (on) { if (!S.plain) S.plain = E.build(Object.assign({}, S.m.o, { plain: true }), null, 6e5); upload(S.plain); }
    else upload(S.m);
    draw();
  }
  $('bPlain').addEventListener('pointerdown', (e) => { e.preventDefault(); $('bPlain').setPointerCapture(e.pointerId); hold(true); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('bPlain').addEventListener(ev, () => { if (S.held) hold(false); });
  $('bPlain').addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !S.held) { e.preventDefault(); hold(true); } });
  $('bPlain').addEventListener('keyup', () => { if (S.held) hold(false); });
  $('bPlain').addEventListener('contextmenu', (e) => e.preventDefault());

  for (const b of $('wColour').querySelectorAll('button')) b.addEventListener('click', () => {
    for (const x of $('wColour').querySelectorAll('button')) x.setAttribute('aria-checked', x === b ? 'true' : 'false');
    S.colour = b.dataset.c; $('wPick').parentNode.setAttribute('aria-checked', 'false'); draw();
  });
  $('wPick').addEventListener('input', () => {
    const h = $('wPick').value, c = [1, 3, 5].map((i) => Math.pow(parseInt(h.substr(i, 2), 16) / 255, 1));
    COL.own = c; S.colour = 'own';
    for (const x of $('wColour').querySelectorAll('button')) x.setAttribute('aria-checked', 'false');
    $('wPick').parentNode.setAttribute('aria-checked', 'true'); $('wPick').parentNode.style.setProperty('--c', h); draw();
  });

  // ---------- saving ----------
  const slug = () => (S.m.o.text || 'plain').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'weave';
  function save(data, name, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  $('bSave').addEventListener('click', () => {      // the STL is made at full detail, in the worker
    if (!S.m || saving) return;
    saving = true; $('bSave').disabled = true; $('bSave').textContent = 'Making the STL…';
    queued = null; busy = true; worker.postMessage({ seq: S.seq, o: S.m.o, mask: S.mask, stl: true });
  });
  $('bDraft').addEventListener('click', () => { if (S.m) save(E.svg(S.m), 'weaving-draft-' + slug() + '.svg', 'image/svg+xml'); });
  $('bReset').addEventListener('click', () => { reset(); fit(); make(false); });
  $('w_seedNew').addEventListener('click', () => { $('w_seed').value = 1 + Math.floor(Math.random() * 99999); if (!$('w_drift').valueAsNumber) { $('w_drift').value = 0.5; } outs(); make(false); });

  for (const k of KEYS) {
    const el = $('w_' + k);
    el.addEventListener('input', () => { outs(); if (el.type === 'range') moving(); later(el.type === 'range'); });
    el.addEventListener('change', () => { outs(); later(false); });
  }
  reset();
  make(false);
})();
