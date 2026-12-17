/* The dovetail encoder's bench: the message is set in the chosen font (dove-text.js), the worker cuts the two boards
   around it (dove-worker.js, dove-engine.js), and the joint is drawn on the graphics card, to turn, pull apart, and
   save as two STLs. Nothing leaves the browser. */
import opentype from './lib/opentype.module.js';
import { DEF } from './dove-engine.js?v=1';
import { letters } from './dove-text.js?v=1';

const $ = (id) => document.getElementById(id);
const KEYS = ['mode', 'font', 'weight', 'text', 'size', 'track', 'stretch', 'lift', 'tails', 'bottom', 'top', 'curveL', 'curveR', 'blind', 'L', 'W', 'T1', 'T2', 'angle', 'clear'];
const PAIRS = {   // upright, base, ground
  photo: [[0.93, 0.91, 0.88], [0.80, 0.22, 0.15], [0x3d / 255, 0x3b / 255, 0x38 / 255]],
  render: [[0.36, 0.5, 0.75], [0.39, 0.7, 0.36], [1, 1, 1]],
  wood: [[0.86, 0.71, 0.48], [0.42, 0.29, 0.2], [1, 1, 1]],
  clay: [[0.71, 0.35, 0.23], [0.93, 0.91, 0.88], [0x3d / 255, 0x3b / 255, 0x38 / 255]],
};
const S = { m: null, seq: 0, pair: 'photo', yaw: 0.4, tilt: 0.36, zoom: 1, px: 0, py: 0, drag: null, apart: 0, goal: 0, warn: '' };
const cv = $('cv');

// ---------- settings ----------
function opts() {
  const o = {};
  for (const k of KEYS) { const el = $('d_' + k); o[k] = el.type === 'range' ? +el.value : el.value; }
  o.text = o.text.replace(/\s+/g, ' ').trim();
  const ws = $('d_font').selectedOptions[0].dataset.w.split(',');
  o.wt = o.weight === 'heavy' ? ws[ws.length - 1] : ws[0];
  return o;
}
function reset() {
  for (const k of KEYS) { const el = $('d_' + k); if (k in DEF) el.value = DEF[k]; }
  $('d_font').value = 'rubik'; $('d_weight').value = 'heavy';
  outs();
}
const mm = (x) => (Math.round(x * 100) / 100) + 'mm';
function outs() {
  const o = opts(), put = (k, s) => { const el = $('d_' + k + 'Out'); if (el) el.textContent = s; };
  put('size', mm(o.size)); put('track', mm(o.track)); put('stretch', o.stretch + '×'); put('lift', mm(o.lift));
  put('tails', o.tails); put('bottom', Math.round(o.bottom * 100) + '%'); put('top', Math.round(o.top * 100) + '%');
  put('curveL', mm(o.curveL)); put('curveR', mm(o.curveR)); put('blind', o.blind ? mm(o.blind) : 'through');
  put('L', mm(o.L)); put('W', mm(o.W)); put('T1', mm(o.T1)); put('T2', mm(o.T2)); put('angle', o.angle + '°'); put('clear', o.clear ? mm(o.clear) : 'none');
  const tails = o.mode === 'tails';
  for (const el of document.querySelectorAll('.for-text')) el.hidden = tails;
  for (const el of document.querySelectorAll('.for-tails')) el.hidden = !tails;
  $('d_weight').disabled = $('d_font').selectedOptions[0].dataset.w.indexOf(',') < 0;
  for (const r of document.querySelectorAll('.bench input[type=range]')) r.style.setProperty('--p', ((r.value - r.min) / ((r.max - r.min) || 1) * 100).toFixed(1) + '%');
}

// ---------- fonts: kept on this site, read once ----------
const fonts = {};
function font(file) {
  if (!fonts[file]) fonts[file] = fetch('fonts/' + file + '.ttf').then((r) => r.arrayBuffer()).then((b) => {
    // the same file shows the words in their box
    try { const ff = new FontFace('dove-' + file, b.slice(0)); document.fonts.add(ff); ff.load(); } catch (e) { /* the box keeps the site's font */ }
    return opentype.parse(b);
  });
  return fonts[file];
}

// ---------- cutting, in the worker; only the newest request counts ----------
const worker = new Worker(new URL('dove-worker.js?v=1', import.meta.url), { type: 'module' });
let busy = false, queued = null;
async function make() {
  const seq = ++S.seq, o = opts();
  let polys = null, info = null;
  if (o.mode !== 'tails') {
    if (o.text) {
      const f = await font(o.font + '-' + o.wt);
      if (seq !== S.seq) return;
      info = letters(f, o); polys = info.polys;
      $('d_text').style.fontFamily = '"dove-' + o.font + '-' + o.wt + '", var(--mono)';
    } else polys = [];
  }
  queued = { seq, o, polys, info };
  $('readout').classList.add('busy');
  pump();
}
function pump() {
  if (busy || !queued) return;
  busy = true; const q = queued; queued = null; S.asked = q;
  worker.postMessage({ seq: q.seq, o: q.o, polys: q.polys });
}
worker.onmessage = (ev) => {
  const m = ev.data;
  if (m.saved) { busy = false; saved(m); pump(); return; }
  busy = false;
  if (m.error) { S.warn = 'This one could not be cut (' + m.error + '). Try other settings.'; report(); pump(); return; }
  if (m.seq === S.seq || !queued) {
    const first = !S.m;
    m.info = S.asked && S.asked.seq === m.seq ? S.asked.info : null;
    S.m = m; upload(m);
    if (first) fit();
    report(); draw();
  }
  pump();
};
let timer = 0;
function later(now) { clearTimeout(timer); timer = setTimeout(make, now ? 0 : 30); }

// ---------- what came out ----------
function report() {
  const m = S.m;
  if (!queued && !busy) $('readout').classList.remove('busy');
  if (!m) { const msg = $('msg'); msg.hidden = !S.warn; msg.className = 'msg warn'; msg.textContent = S.warn; return; }
  const o = m.o, sz = (b) => [0, 1, 2].map((i) => Math.round((b[1][i] - b[0][i]) * 10) / 10).join(' × ');
  $('readText').textContent = (o.mode === 'tails' ? Math.round(o.tails) + ' TAILS' : o.text ? '“\u2068' + o.text.toUpperCase() + '\u2069”' : 'NO MESSAGE') + ' · ' + o.angle + '°';
  const rows = [['Base', sz(m.box.base) + 'mm'], ['Upright', sz(m.box.up) + 'mm'],
    [o.mode === 'tails' ? 'Tails' : 'Letters', m.ext ? (m.ext.s1 - m.ext.s0).toFixed(1) + ' × ' + (Math.min(m.ext.t1, o.T1) - Math.max(m.ext.t0, 0)).toFixed(1) + 'mm' : 'none'],
    ['Plastic', Math.round((m.baseVol + m.upVol) / 1000) + 'cm³ for the two']];
  $('numbers').querySelector('tbody').innerHTML = rows.map(([a, b]) => '<tr><td>' + a + '</td><td>' + b + '</td></tr>').join('');
  $('numbers').hidden = false;
  // warnings: past the ends of the joint, letters that would fall out, letters that never reach the base
  const w = [];
  if (m.ext && (m.ext.s0 < -0.01 || m.ext.s1 > o.W + 0.01)) w.push('The message runs past the ends of the joint: make the letters smaller, the spacing tighter, or the boards wider.');
  if (m.upParts > 1) w.push((m.upParts - 1) + (m.upParts > 2 ? ' pieces don’t' : ' piece doesn’t') + ' reach the upright and would fall out: raise the letters into the upright.');
  if (m.ext && o.mode !== 'tails' && m.ext.t0 > o.T1) w.push('The letters sit above the base, so they join nothing: lower them.');
  if (m.baseParts > 1) w.push('The base comes apart in ' + m.baseParts + ' pieces.');
  S.warn = w.join(' ');
  const msg = $('msg'); msg.hidden = !S.warn; msg.className = 'msg warn'; msg.textContent = S.warn;
  for (const b of ['bSave', 'bBase', 'bUp']) $(b).disabled = !!saving;
}

// ---------- drawing ----------
const gl = cv.getContext('webgl2', { antialias: true });
let prog = null;
const mesh = { base: null, up: null };
if (gl) {
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
  prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, `#version 300 es
    in vec3 p; in vec3 n; uniform mat4 M; uniform vec3 T; out vec3 vn; out vec3 vp;
    void main(){ vn = n; vp = p + T; gl_Position = M * vec4(p + T, 1.0); }`));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float; in vec3 vn; in vec3 vp; uniform vec3 C; uniform vec3 E; out vec4 o;
    void main(){
      vec3 n = normalize(vn), V = normalize(E - vp), L = normalize(vec3(0.55, -0.35, 0.75)), L2 = normalize(vec3(-0.6, 0.5, 0.2));
      float d = max(dot(n, L), 0.0), d2 = max(dot(n, L2), 0.0) * 0.25, sky = 0.5 + 0.5 * n.z;
      float sp = pow(max(dot(reflect(-L, n), V), 0.0), 30.0) * 0.12;
      vec3 c = C * (0.36 + 0.2 * sky + 0.58 * d + d2) + sp;
      o = vec4(pow(c, vec3(0.95)), 1.0);
    }`));
  gl.bindAttribLocation(prog, 0, 'p'); gl.bindAttribLocation(prog, 1, 'n');
  gl.linkProgram(prog);
} else {
  $('readText').textContent = 'THIS BROWSER CAN’T DRAW IN 3D';
}
function part(t, old) {
  const vao = old ? old.vao : gl.createVertexArray(), b = old ? old.b : [gl.createBuffer(), gl.createBuffer()];
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, b[0]); gl.bufferData(gl.ARRAY_BUFFER, t.v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, b[1]); gl.bufferData(gl.ARRAY_BUFFER, t.nr, gl.STATIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  return { vao, b, k: t.v.length / 3 };
}
function upload(m) { if (!gl) return; mesh.base = part(m.base, mesh.base); mesh.up = part(m.up, mesh.up); }
function fit() { S.yaw = 0.4; S.tilt = 0.36; S.zoom = 1; S.px = S.py = 0; }

// a camera around the joint's middle: yaw about the vertical (0 looks at the upright's outer face), tilt above the horizon
function matrix(w, h) {
  const m = S.m, b = m.box, lo = [0, 1, 2].map((i) => Math.min(b.base[0][i], b.up[0][i])), hi = [0, 1, 2].map((i) => Math.max(b.base[1][i], b.up[1][i]));
  const R0 = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
  const ct = Math.cos(S.tilt), st = Math.sin(S.tilt), back = [Math.cos(S.yaw) * ct, -Math.sin(S.yaw) * ct, st];
  const R = [Math.sin(S.yaw), Math.cos(S.yaw), 0], up = [-Math.cos(S.yaw) * st, Math.sin(S.yaw) * st, ct];
  const tgt = [(lo[0] + hi[0]) / 2 + R[0] * S.px + up[0] * S.py, (lo[1] + hi[1]) / 2 + R[1] * S.px + up[1] * S.py, (lo[2] + hi[2]) / 2 + up[2] * S.py];
  const fov = 0.5, dist = R0 * 1.25 / Math.tan(fov / 2) / S.zoom * Math.max(1, h / w);
  const eye = [tgt[0] + back[0] * dist, tgt[1] + back[1] * dist, tgt[2] + back[2] * dist]; S.eye = eye;
  const V = [R[0], up[0], back[0], 0, R[1], up[1], back[1], 0, R[2], up[2], back[2], 0,
    -(R[0] * eye[0] + R[1] * eye[1] + R[2] * eye[2]), -(up[0] * eye[0] + up[1] * eye[1] + up[2] * eye[2]), -(back[0] * eye[0] + back[1] * eye[1] + back[2] * eye[2]), 1];
  const f = 1 / Math.tan(fov / 2), near = dist * 0.05, far = dist * 4, asp = w / h;
  const P = [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0];
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += P[k * 4 + r] * V[c * 4 + k]; out[c * 4 + r] = s; }
  S.R0 = R0;
  return out;
}
let frame = 0;
function draw() { if (!frame) frame = requestAnimationFrame(paint); }
function paint() {
  frame = 0;
  if (!gl || !S.m) return;
  // pulling apart: the upright slides out along x, the way it goes in
  if (S.apart !== S.goal) { S.apart += (S.goal - S.apart) * 0.22; if (Math.abs(S.goal - S.apart) < 0.05) S.apart = S.goal; draw(); }
  const dpr = Math.min(3, Math.max(1.5, window.devicePixelRatio || 1)), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const pr = PAIRS[S.pair], bg = pr[2];
  gl.viewport(0, 0, w, h); gl.clearColor(bg[0], bg[1], bg[2], 1); $('stage').classList.toggle('dark', bg[0] + bg[1] + bg[2] < 1.5);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
  gl.useProgram(prog);
  gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'M'), false, matrix(w, h));
  gl.uniform3fv(gl.getUniformLocation(prog, 'E'), S.eye);
  for (const [k, c, t] of [['base', pr[1], [0, 0, 0]], ['up', pr[0], [S.apart, 0, 0]]]) {
    const p = mesh[k]; if (!p) continue;
    gl.bindVertexArray(p.vao);
    gl.uniform3fv(gl.getUniformLocation(prog, 'C'), c); gl.uniform3fv(gl.getUniformLocation(prog, 'T'), t);
    gl.drawArrays(gl.TRIANGLES, 0, p.k);
  }
}
window.addEventListener('resize', draw);

cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); S.drag = { x: e.clientX, y: e.clientY, pan: e.button !== 0 || e.shiftKey }; });
cv.addEventListener('pointermove', (e) => {
  if (!S.drag || !S.m) return;
  const dx = e.clientX - S.drag.x, dy = e.clientY - S.drag.y; S.drag.x = e.clientX; S.drag.y = e.clientY;
  if (S.drag.pan) { const k = S.R0 * 2.5 / S.zoom / cv.clientHeight; S.px -= dx * k; S.py += dy * k; }
  else { S.yaw -= dx * 0.008; S.tilt = Math.max(-1.2, Math.min(1.5, S.tilt + dy * 0.006)); }
  draw();
});
cv.addEventListener('pointerup', () => { S.drag = null; });
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('dblclick', () => { fit(); draw(); });
cv.addEventListener('wheel', (e) => { e.preventDefault(); S.zoom = Math.max(0.4, Math.min(12, S.zoom * Math.exp(-e.deltaY * 0.0015))); draw(); }, { passive: false });
cv.addEventListener('keydown', (e) => {
  const k = { ArrowLeft: [0.08, 0], ArrowRight: [-0.08, 0], ArrowUp: [0, 0.06], ArrowDown: [0, -0.06] }[e.key];
  if (k) { e.preventDefault(); S.yaw += k[0]; S.tilt = Math.max(-1.2, Math.min(1.5, S.tilt + k[1])); draw(); }
  if (e.key === '+' || e.key === '=') { S.zoom *= 1.2; draw(); }
  if (e.key === '-') { S.zoom /= 1.2; draw(); }
});

// hold: the upright slides out of the base
function hold(on) {
  if (!S.m) return;
  $('bApart').classList.toggle('held', on);
  S.goal = on ? S.m.o.T2 * 1.4 + 18 : 0; draw();
}
$('bApart').addEventListener('pointerdown', (e) => { e.preventDefault(); $('bApart').setPointerCapture(e.pointerId); hold(true); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('bApart').addEventListener(ev, () => hold(false));
$('bApart').addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); hold(true); } });
$('bApart').addEventListener('keyup', () => hold(false));
$('bApart').addEventListener('contextmenu', (e) => e.preventDefault());

for (const b of $('dColour').querySelectorAll('button')) b.addEventListener('click', () => {
  for (const x of $('dColour').querySelectorAll('button')) x.setAttribute('aria-checked', x === b ? 'true' : 'false');
  S.pair = b.dataset.c; draw();
});

// ---------- saving: the two halves in one zip, or either alone ----------
let saving = '';
const slug = () => { const o = S.m.o; return (o.mode === 'tails' ? 'tails' : (o.text || 'plain').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')) || 'dovetail'; };
function download(data, name, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u) { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zip(files) {     // stored, not compressed: plain and quick
  const enc = new TextEncoder(), parts = [], dir = []; let off = 0;
  for (const [name, buf] of files) {
    const u = new Uint8Array(buf), nm = enc.encode(name), crc = crc32(u), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 0, true); h.setUint32(14, crc, true); h.setUint32(18, u.length, true); h.setUint32(22, u.length, true); h.setUint16(26, nm.length, true);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, crc, true); c.setUint32(20, u.length, true); c.setUint32(24, u.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    parts.push(h.buffer, nm, u); dir.push(c.buffer, nm); off += 30 + nm.length + u.length;
  }
  const size = dir.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...dir, e.buffer], { type: 'application/zip' });
}
function ask(which) {
  if (!S.m || saving) return;
  saving = which; report();
  $(which === 'both' ? 'bSave' : which === 'base' ? 'bBase' : 'bUp').textContent = 'Making the STL…';
  queued = null; busy = true;
  worker.postMessage({ save: which, name: slug() });
}
function saved(m) {
  const n = 'dovetail-' + slug(), f = m.files;
  if (m.saved === 'both') download(zip([[n + '-base.stl', f.base], [n + '-upright.stl', f.up]]), n + '.zip', 'application/zip');
  else if (m.saved === 'base') download(f.base, n + '-base.stl', 'model/stl');
  else download(f.up, n + '-upright.stl', 'model/stl');
  saving = ''; $('bSave').textContent = 'Save both halves'; $('bBase').textContent = 'Base only'; $('bUp').textContent = 'Upright only';
  report();
}
$('bSave').addEventListener('click', () => ask('both'));
$('bBase').addEventListener('click', () => ask('base'));
$('bUp').addEventListener('click', () => ask('up'));
$('bReset').addEventListener('click', () => { reset(); fit(); later(true); });

for (const k of KEYS) {
  const el = $('d_' + k);
  el.addEventListener('input', () => { outs(); later(false); });
  el.addEventListener('change', () => { outs(); later(true); });
}
$('d_text').addEventListener('input', () => { $('d_text').dir = /[\u0590-\u05ff]/.test($('d_text').value) ? 'rtl' : 'ltr'; });
reset();
make();
