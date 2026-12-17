/* The dovetail encoder's bench: the message is set in the chosen font (dove-text.js), the worker cuts the two boards
   around it (dove-worker.js, dove-engine.js), and the joint is drawn on the graphics card, to turn, pull apart, and
   save as two STLs. Nothing leaves the browser. */
import opentype from './lib/opentype.module.js';
import { DEF } from './dove-engine.js?v=4';
import { letters, traced, installed } from './dove-text.js?v=3';

const $ = (id) => document.getElementById(id);
const KEYS = ['font', 'fontName', 'weight', 'text', 'size', 'track', 'stretch', 'lift', 'L', 'W', 'T1', 'T2', 'angle', 'clear', 'grain'];
// the design system's materials (tokens.json): birch, oak, terracotta, ink and white; the upright's, then the base's.
// The ground is the system's white surface.
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255);
const PAIRS = { birch: [hex('#f1e9dc'), hex('#b4593a')], oak: [hex('#c79a5b'), hex('#262422')], white: [hex('#ffffff'), hex('#c79a5b')], terracotta: [hex('#b4593a'), hex('#f1e9dc')] };
const S = { m: null, seq: 0, pair: 'birch', yaw: 0.4, tilt: 0.36, zoom: 1, px: 0, py: 0, drag: null, apart: 0, goal: 0, warn: '', fixes: 0 };
const cv = $('cv');

// ---------- settings ----------
function opts() {
  const o = {};
  for (const k of KEYS) { const el = $('d_' + k); o[k] = el.type === 'range' ? +el.value : el.value; }
  o.text = o.text.replace(/\s+/g, ' ').trim();
  if (o.font === '__other') o.font = o.fontName.trim() || 'Rubik';
  o.wt = o.weight === 'heavy' ? 700 : 400;
  return o;
}
function reset() {
  for (const k of KEYS) { const el = $('d_' + k); if (k in DEF) el.value = DEF[k]; }
  $('d_font').value = 'Rubik'; $('d_weight').value = 'heavy';
  S.lastKey = null; outs();
}
const mm = (x) => (Math.round(x * 100) / 100) + 'mm';
function outs() {
  const o = opts(), put = (k, s) => { const el = $('d_' + k + 'Out'); if (el) el.textContent = s; };
  put('size', mm(o.size)); put('track', mm(o.track)); put('stretch', o.stretch + '×'); put('lift', mm(o.lift));
  put('L', mm(o.L)); put('W', mm(o.W)); put('T1', mm(o.T1)); put('T2', mm(o.T2)); put('angle', o.angle + '°'); put('clear', o.clear ? mm(o.clear) : 'none'); put('grain', o.grain ? mm(o.grain) + ' deep' : 'smooth');
  $('d_fontNameField').hidden = $('d_font').value !== '__other';
  for (const r of document.querySelectorAll('.bench input[type=range]')) r.style.setProperty('--p', ((r.value - r.min) / ((r.max - r.min) || 1) * 100).toFixed(1) + '%');
}

// ---------- fonts: Rubik, the file's, kept on this site and read for its outlines; any other is the visitor's own ----------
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
const worker = new Worker(new URL('dove-worker.js?v=4', import.meta.url), { type: 'module' });
let busy = false, queued = null;
async function make() {
  const seq = ++S.seq, o = opts();
  let polys = [], info = null;
  if (o.text) {
    // the letters' outlines only change with the font, the words, the size and the spacing: the boards, the lift and
    // the stretch just move them, so a slider there reuses the last drawing (tracing a font is the costly part)
    const key = [o.font, o.wt, o.text, o.size, o.track].join('|');
    if (key === S.inkKey) info = S.ink;
    else {
      S.fontWarn = '';
    if (o.font === 'Rubik') {
      const f = await font('rubik-' + o.wt);
      if (seq !== S.seq) return;
      info = letters(f, o);
      $('d_text').style.fontFamily = '"dove-rubik-' + o.wt + '", var(--mono)';
    } else {
      try { await document.fonts.load(o.wt + ' 40px "' + o.font + '"', o.text); } catch (e) { /* drawn in a stand-in */ }
      if (seq !== S.seq) return;
      if (!installed(o.font)) S.fontWarn = '“' + o.font + '” isn’t on this computer, so a stand-in font is used.';
      info = traced(o.font, o.wt, o);
      $('d_text').style.fontFamily = '"' + o.font + '", var(--mono)';
    }
      info.o = o; S.inkKey = key; S.ink = info;
    }
    const r = info.o, dw = (o.W - r.W) / 2;
    polys = info.polys.map((p) => p.map(([a, t]) => [a + dw, ((t - r.T1) / r.stretch - r.lift + o.lift) * o.stretch + o.T1]));
    o.fill = info.fill || 'NonZero';
    // the letters stay inside the boards: a setting that would push them out stops at the last value that still fits
    if (!model(o, polys)(o)) { if (S.fixes++ < 3) { stop(o, polys); return make(); } }
  }
  S.fixes = 0; S.good = Object.fromEntries(KEYS.map((k) => [k, $('d_' + k).value]));
  $('d_text').style.fontWeight = o.wt;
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
// one cut per frame at most while a slider moves (no waiting for it to rest); the worker drops all but the newest
let pend = 0;
function later() { if (!pend) pend = requestAnimationFrame(() => { pend = 0; make(); }); }

// ---------- keeping the letters inside the boards ----------
// The letters must stay 1mm in from the ends of the joint, keep 1mm of base under them, reach up into the upright,
// and reach down into the base. A model from the letters just drawn says how width and depth follow the settings
// (width grows with size and spacing, depth with size and stretch), so a slider can be stopped without redrawing.
const EDGE = 1, FLOOR = 1;
function model(o, polys) {
  let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9;
  for (const p of polys) for (const [a, t] of p) { if (a < s0) s0 = a; if (a > s1) s1 = a; if (t < t0) t0 = t; if (t > t1) t1 = t; }
  const gaps = Math.max(0, [...o.text].length - 1), ink = s1 - s0 - o.track * gaps;
  const rb = (t0 - o.T1) / o.stretch - o.lift, rt = (t1 - o.T1) / o.stretch - o.lift;
  return (q) => {
    const k = q.size / o.size, b = q.T1 + (rb * k + q.lift) * q.stretch, t = q.T1 + (rt * k + q.lift) * q.stretch;
    return ink * k + q.track * gaps <= q.W - 2 * EDGE + 1e-6 && b >= FLOOR - 1e-6 && b <= q.T1 - 0.5 && t >= q.T1 + 0.3;
  };
}
function stop(o, polys) {
  const ok = model(o, polys), key = S.lastKey, good = S.good;
  // walk the slider back from where it was pushed, a step at a time, to the first value that fits
  const walk = (k, to) => {
    const el = $('d_' + k), st = +el.step || 1, v = +el.value, dir = Math.sign(to - v) || -1;
    for (let i = 1; i < 5000; i++) {
      const x = +(v + dir * st * i).toFixed(4);
      if (x < +el.min - 1e-9 || x > +el.max + 1e-9) break;
      if (ok({ ...o, [k]: x })) { el.value = x; return true; }
      if (dir > 0 ? x >= to : x <= to) break;
    }
    return false;
  };
  const range = key && $('d_' + key).type === 'range';
  if (range && good && walk(key, +good[key])) return outs();
  // a new font, weight or start: smaller letters
  if (!range && key !== 'text' && walk('size', 2)) return outs();
  // typing past the end, or nothing else helps: the last setting that fitted
  if (good && key) {
    const el = $('d_' + key), at = el.selectionStart;
    el.value = good[key];
    if (key === 'text' && at != null) el.setSelectionRange(Math.max(0, at - 1), Math.max(0, at - 1));
  }
  outs();
}

// ---------- what came out ----------
function report() {
  const m = S.m;
  if (!queued && !busy) $('readout').classList.remove('busy');
  if (!m) { const msg = $('msg'); msg.hidden = !S.warn; msg.textContent = S.warn; return; }
  const o = m.o, sz = (b) => [0, 1, 2].map((i) => Math.round((b[1][i] - b[0][i]) * 10) / 10).join(' × ');
  $('readText').textContent = (o.text ? '“\u2068' + o.text.toUpperCase() + '\u2069”' : 'NO MESSAGE') + ' · ' + o.angle + '°';
  const rows = [['Base', sz(m.box.base) + 'mm'], ['Upright', sz(m.box.up) + 'mm'],
    ['Letters', m.ext ? (m.ext.s1 - m.ext.s0).toFixed(1) + ' × ' + (Math.min(m.ext.t1, o.T1) - Math.max(m.ext.t0, 0)).toFixed(1) + 'mm' : 'none'],
    ['Plastic', Math.round((m.baseVol + m.upVol) / 1000) + 'cm³ for the two']];
  $('numbers').querySelector('tbody').innerHTML = rows.map(([a, b]) => '<tr><td>' + a + '</td><td>' + b + '</td></tr>').join('');
  $('numbers').hidden = false;
  // warnings: past the ends of the joint, letters that would fall out, letters that never reach the base
  const w = S.fontWarn ? [S.fontWarn] : [];
  if (m.upParts > 1) w.push((m.upParts - 1) + (m.upParts > 2 ? ' pieces don’t' : ' piece doesn’t') + ' reach the upright and would fall out: raise the letters into the upright.');
  if (m.baseParts > 1) w.push('The base comes apart in ' + m.baseParts + ' pieces.');
  S.warn = w.join(' ');
  const msg = $('msg'); msg.hidden = !S.warn; msg.textContent = S.warn;
  for (const b of ['bSave', 'bBase', 'bUp']) $(b).disabled = !!saving;
}

// ---------- drawing ----------
const gl = cv.getContext('webgl2', { antialias: true });
let prog = null; const U = {};
const mesh = { base: null, up: null };
if (gl) {
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
  prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, `#version 300 es
    in vec3 p; in vec3 n; uniform mat4 M; uniform vec3 T; out vec3 vn; out vec3 vp; out vec3 vo;
    void main(){ vn = n; vo = p; vp = p + T; gl_Position = M * vec4(p + T, 1.0); }`));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float; in vec3 vn; in vec3 vp; in vec3 vo; uniform vec3 C; uniform vec3 E; out vec4 o;
    uniform vec3 Nf; uniform vec3 Ug; uniform vec2 F; uniform float G;   // grained face: its normal, the grain's direction, (face, base top), depth
    float gr(float u, float w) {                                         // the engine's grain(), line for line
      float v = w + 1.6 * sin(u * 0.045 + w * 0.03) + 0.7 * sin(u * 0.11 - w * 0.07 + 1.3) + 0.25 * sin(u * 0.31 + 2.1);
      float r = v / (2.3 + 0.6 * sin(w * 0.09 + 0.5)), f = fract(r) - 0.5;
      return exp(-(f * f) / 0.018);
    }
    void main(){
      vec3 n = normalize(vn);
      float ao = 1.0;
      // the grain pressed into the face, drawn as light and shade; it fades where its lines would be finer than pixels
      if (G > 0.0 && dot(n, Nf) > 0.9 && dot(vo, Nf) > F.x - 0.02 && vo.z > F.y - 0.02) {
        float u = dot(vo, Ug), w = vo.y, e = 0.03, g = gr(u, w);
        float fade = 1.0 - smoothstep(0.12, 0.45, fwidth(w) / 2.3);
        float dw = (gr(u, w + e) - gr(u, w - e)) / (2.0 * e), du = (gr(u + e, w) - gr(u - e, w)) / (2.0 * e);
        n = normalize(n + fade * 0.6 * G * (dw * vec3(0.0, 1.0, 0.0) + du * Ug));
        ao = 1.0 - fade * min(G / 0.3, 1.5) * 0.16 * g;
      }
      vec3 V = normalize(E - vp), L = normalize(vec3(0.55, -0.35, 0.75)), L2 = normalize(vec3(-0.6, 0.5, 0.2));
      float d = max(dot(n, L), 0.0), d2 = max(dot(n, L2), 0.0) * 0.25, sky = 0.5 + 0.5 * n.z;
      float sp = pow(max(dot(reflect(-L, n), V), 0.0), 30.0) * 0.12;
      vec3 c = (C * (0.36 + 0.2 * sky + 0.58 * d + d2) + sp) * ao;
      o = vec4(pow(c, vec3(0.95)), 1.0);
    }`));
  gl.bindAttribLocation(prog, 0, 'p'); gl.bindAttribLocation(prog, 1, 'n');
  gl.linkProgram(prog);
  for (const u of ['M', 'E', 'C', 'T', 'Nf', 'Ug', 'F', 'G']) U[u] = gl.getUniformLocation(prog, u);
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
  // one fixed resolution (the screen's, at least 1.25 and at most 2 a point): resizing the canvas when a drag starts
  // and ends made the picture hitch
  const sys = window.devicePixelRatio || 1, dpr = Math.min(2, Math.max(1.25, sys)), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const pr = PAIRS[S.pair];
  gl.viewport(0, 0, w, h); gl.clearColor(1, 1, 1, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
  gl.useProgram(prog);
  gl.uniformMatrix4fv(U.M, false, matrix(w, h));
  gl.uniform3fv(U.E, S.eye);
  const o = S.m.o, n = S.m.n, th = o.angle * Math.PI / 180, face = S.m.face;
  gl.uniform1f(U.G, o.grain || 0);
  for (const [k, c, t] of [['base', pr[1], [0, 0, 0]], ['up', pr[0], [S.apart, 0, 0]]]) {
    const p = mesh[k]; if (!p) continue;
    gl.bindVertexArray(p.vao);
    gl.uniform3fv(U.C, c); gl.uniform3fv(U.T, t);
    if (k === 'base') { gl.uniform3f(U.Nf, 0, 0, 1); gl.uniform3f(U.Ug, 1, 0, 0); gl.uniform2f(U.F, o.T1, -1e9); }
    else { gl.uniform3f(U.Nf, n[0], 0, n[2]); gl.uniform3f(U.Ug, -Math.cos(th), 0, Math.sin(th)); gl.uniform2f(U.F, face, o.T1 + 0.04); }
    gl.drawArrays(gl.TRIANGLES, 0, p.k);
  }
}
window.addEventListener('resize', draw);

cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); S.drag = { x: e.clientX, y: e.clientY, pan: e.button !== 0 || e.shiftKey }; });
cv.addEventListener('pointermove', (e) => {
  if (!S.drag || !S.m) return;
  const dx = e.clientX - S.drag.x, dy = e.clientY - S.drag.y; S.drag.x = e.clientX; S.drag.y = e.clientY;
  if (S.drag.pan) { const k = S.R0 * 2.5 / S.zoom / cv.clientHeight; S.px -= dx * k; S.py += dy * k; }
  else { S.yaw += dx * 0.008; S.tilt = Math.max(-1.2, Math.min(1.5, S.tilt + dy * 0.006)); }
  draw();
});
cv.addEventListener('pointerup', () => { S.drag = null; });
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('dblclick', () => { fit(); draw(); });
cv.addEventListener('wheel', (e) => { e.preventDefault(); S.zoom = Math.max(0.4, Math.min(12, S.zoom * Math.exp(-e.deltaY * 0.0015))); draw(); }, { passive: false });
cv.addEventListener('keydown', (e) => {
  const k = { ArrowLeft: [-0.08, 0], ArrowRight: [0.08, 0], ArrowUp: [0, 0.06], ArrowDown: [0, -0.06] }[e.key];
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
const slug = () => (S.m.o.text || 'plain').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'dovetail';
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
$('bReset').addEventListener('click', () => { reset(); fit(); later(); });

for (const k of KEYS) {
  const el = $('d_' + k);
  el.addEventListener('input', () => { S.lastKey = k; outs(); later(); });
  el.addEventListener('change', () => { S.lastKey = k; outs(); later(); });
}
// the fonts on this computer, in the menu from the start. Where the browser can list them (Chrome and Edge) and the
// visitor has said yes before, all of them; otherwise the common ones that are installed, found by measuring, with a
// link to list the rest (the browser asks once).
const COMMON = ['Arial', 'Arial Black', 'Arial Narrow', 'Arial Rounded MT Bold', 'Bahnschrift', 'Bookman Old Style', 'Calibri', 'Cambria', 'Candara',
  'Century Gothic', 'Comic Sans MS', 'Consolas', 'Constantia', 'Corbel', 'Courier New', 'Franklin Gothic Medium', 'Gabriola', 'Garamond', 'Georgia',
  'Gill Sans MT', 'Impact', 'Ink Free', 'Lucida Console', 'Lucida Sans Unicode', 'Palatino Linotype', 'Segoe Print', 'Segoe Script', 'Segoe UI',
  'Segoe UI Black', 'Sitka Text', 'Sylfaen', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana', 'Rockwell', 'Stencil', 'Haettenschweiler',
  'Agency FB', 'Bauhaus 93', 'Broadway', 'Cooper Black', 'Copperplate Gothic Bold', 'Elephant', 'Engravers MT', 'Eras Bold ITC', 'Felix Titling',
  'Footlight MT Light', 'Gill Sans Ultra Bold', 'Goudy Old Style', 'Harlow Solid Italic', 'Jokerman', 'Juice ITC', 'Magneto', 'Matura MT Script Capitals',
  'OCR A Extended', 'Onyx', 'Playbill', 'Poor Richard', 'Ravie', 'Showcard Gothic', 'Snap ITC', 'Tw Cen MT', 'Wide Latin',
  'David', 'David Libre', 'FrankRuehl', 'Frank Ruhl Libre', 'Miriam', 'Miriam Fixed', 'Narkisim', 'Gisha', 'Levenim MT', 'Aharoni', 'Guttman Yad',
  'Guttman Yad-Brush', 'Rod', 'Ebrima', 'Assistant', 'Heebo', 'Alef', 'Secular One', 'Suez One', 'Varela Round', 'Noto Sans Hebrew', 'Noto Serif Hebrew',
  'Arial Hebrew', 'Raanana', 'Corsiva Hebrew', 'New Peninim MT', 'Lucida Grande',
  'American Typewriter', 'Avenir', 'Avenir Next', 'Avenir Next Condensed', 'Baskerville', 'Big Caslon', 'Chalkboard', 'Chalkduster', 'Cochin', 'Copperplate',
  'Didot', 'Futura', 'Geneva', 'Gill Sans', 'Helvetica', 'Helvetica Neue', 'Herculanum', 'Hoefler Text', 'Marker Felt', 'Menlo', 'Monaco', 'Noteworthy',
  'Optima', 'Palatino', 'Papyrus', 'Phosphate', 'Rockwell', 'Savoye LET', 'SignPainter', 'Skia', 'Snell Roundhand', 'Trattatello', 'Zapfino', 'SF Pro', 'New York',
  'DejaVu Sans', 'DejaVu Serif', 'DejaVu Sans Mono', 'Liberation Sans', 'Liberation Serif', 'Liberation Mono', 'Ubuntu', 'Cantarell', 'Noto Sans', 'Noto Serif',
  'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Source Sans Pro', 'Source Serif Pro', 'Fira Sans', 'Inter', 'IBM Plex Sans', 'IBM Plex Serif', 'IBM Plex Mono',
  'Carlito', 'Caladea', 'FreeSans', 'FreeSerif', 'FreeMono', 'Nimbus Sans', 'URW Gothic', 'Bitstream Charter'];
function fillFonts(fams) {
  const g = $('d_fontsHere'), was = $('d_font').value; g.textContent = '';
  for (const f of fams) { const op = document.createElement('option'); op.value = op.textContent = f; g.appendChild(op); }
  if ([...$('d_font').options].some((x) => x.value === was)) $('d_font').value = was;
}
async function listAll() {
  const fams = [...new Set((await window.queryLocalFonts()).map((f) => f.family))].sort((a, b) => a.localeCompare(b));
  if (fams.length) { fillFonts(fams); $('d_fontsLoad').hidden = true; }
}
(async () => {
  fillFonts([...new Set(COMMON)].filter(installed).sort((a, b) => a.localeCompare(b)));
  if (!('queryLocalFonts' in window)) return;
  let st = 'prompt';
  try { st = (await navigator.permissions.query({ name: 'local-fonts' })).state; } catch (e) { /* unknown: offer the link */ }
  if (st === 'granted') { try { await listAll(); } catch (e) { /* keep the common ones */ } }
  else if (st !== 'denied') $('d_fontsLoad').hidden = false;
})();
$('d_fontsLoad').addEventListener('click', async () => {
  try { await listAll(); $('d_font').focus(); } catch (e) { $('d_fontsLoad').hidden = true; }
});
$('d_text').addEventListener('input', () => { $('d_text').dir = /[\u0590-\u05ff]/.test($('d_text').value) ? 'rtl' : 'ltr'; });
reset();
make();
