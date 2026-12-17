/* The dovetail encoder's bench: the message is set in the chosen font (dove-text.js), the worker cuts the two boards
   around it (dove-worker.js, dove-engine.js), and the joint is drawn on the graphics card, to turn, pull apart, and
   save as two STLs. Nothing leaves the browser. */
import opentype from './lib/opentype.module.js';
import { DEF, uprightTop } from './dove-engine.js?v=7';
import { letters, traced, installed } from './dove-text.js?v=6';

const $ = (id) => document.getElementById(id);
const KEYS = ['font', 'weight', 'text', 'size', 'track', 'stretch', 'lift', 'L', 'W', 'T1', 'T2', 'angle', 'clear', 'tex', 'grain', 'layer'];
// the design system's materials (tokens.json): birch, oak, terracotta, ink and white; the upright's, then the base's.
// The ground is the system's white surface.
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255);
// one colour for both pieces (the design system's materials); the border between them is drawn as a darker line
const TONES = { birch: hex('#f1e9dc'), oak: hex('#c79a5b'), white: hex('#ffffff'), terracotta: hex('#b4593a') };
const S = { m: null, seq: 0, pair: 'birch', yaw: 0.4, tilt: 0.36, zoom: 1, px: 0, py: 0, drag: null, apart: 0, goal: 0, warn: '', fixes: 0 };
const cv = $('cv');

// ---------- settings ----------
function opts() {
  const o = {};
  for (const k of KEYS) { const el = $('d_' + k); o[k] = el.type === 'range' ? num(k) : el.type === 'checkbox' ? el.checked : el.value; }
  if (o.tex !== 'wood') o.grain = 0;          // only the wood grain goes into the STLs
  o.text = o.text.replace(/\s+/g, ' ').trim();
  if (o.font === '__upload') o.font = 'Rubik';
  const ws = $('d_font').selectedOptions[0].dataset.w.split(',');   // the font's weights: regular, and the heaviest
  o.wt = +(o.weight === 'heavy' ? ws[ws.length - 1] : ws[0]);
  return o;
}
// a slider's value is the number in the box beside it: the slider moves in steps, the box takes any value in range
const box = (k) => $('d_' + k + 'N');
function num(k) { const v = parseFloat(box(k).value), el = $('d_' + k); return Number.isFinite(v) ? Math.min(+el.max, Math.max(+el.min, v)) : +el.value; }
const tidy = (x) => String(Math.round(x * 1000) / 1000);
const fitBox = (b) => { b.style.width = Math.max(2, b.value.length) + 'ch'; };
function setVal(k, x) { const el = $('d_' + k); el.value = x; if (el.type === 'range') { box(k).value = tidy(+x); fitBox(box(k)); } }
const get = (k) => $('d_' + k).type === 'range' ? num(k) : $('d_' + k).value;
function reset() {
  for (const k of KEYS) if (k in DEF) setVal(k, DEF[k]);
  $('d_font').value = 'Rubik'; $('d_weight').value = 'heavy';
  S.lastKey = null; outs();
}
function outs() {
  const tex = $('d_tex').value; document.querySelector('.texWood').hidden = tex !== 'wood'; document.querySelector('.texPrint').hidden = tex !== 'print';
  $('d_weight').disabled = $('d_font').selectedOptions[0].dataset.w.indexOf(',') < 0;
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
const worker = new Worker(new URL('dove-worker.js?v=7', import.meta.url), { type: 'module' });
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
      await fontIn(o.font, o.text);
      try { await document.fonts.load(o.wt + ' 40px "' + o.font + '"', o.text); } catch (e) { /* drawn in a stand-in */ }
      if (seq !== S.seq) return;
      if (!installed(o.font, o.wt)) S.fontWarn = '“' + o.font + '” didn’t load, so a stand-in font is used.';
      info = traced(o.font, o.wt, o);
      $('d_text').style.fontFamily = '"' + o.font + '", "Noto Sans Hebrew", var(--mono)';
    }
      info.o = o; S.inkKey = key; S.ink = info;
    }
    const r = info.o, dw = (o.W - r.W) / 2;
    polys = info.polys.map((p) => p.map(([a, t]) => [a + dw, ((t - r.T1) / r.stretch - r.lift + o.lift) * o.stretch + o.T1]));
    o.fill = info.fill || 'NonZero';
    // the letters stay inside the boards: a setting that would push them out stops at the last value that still fits
    if (!model(o, polys)(o)) { if (S.fixes++ < 3) { stop(o, polys); return make(); } }
  }
  S.fixes = 0; S.good = Object.fromEntries(KEYS.map((k) => [k, get(k)]));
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
    const el = $('d_' + k), st = +el.step || 1, v = o[k], dir = Math.sign(to - v) || -1;
    for (let i = 1; i < 5000; i++) {
      const x = +(v + dir * st * i).toFixed(4);
      if (x < +el.min - 1e-9 || x > +el.max + 1e-9) break;
      if (ok({ ...o, [k]: x })) { setVal(k, x); return true; }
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
    setVal(key, good[key]);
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
let prog = null, lines = null; const U = {}, UL = {};
const mesh = { base: null, up: null };
if (gl) {
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
  prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, `#version 300 es
    in vec3 p; in vec3 n; uniform mat4 M; uniform vec3 T; out vec3 vn; out vec3 vp; out vec3 vo;
    void main(){ vn = n; vo = p; vp = p + T; gl_Position = M * vec4(p + T, 1.0); }`));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float; in vec3 vn; in vec3 vp; in vec3 vo; uniform vec3 C; uniform vec3 E; out vec4 o;
    // the upright's outer face normal, its grain's direction, (that face, the base's top), groove depth, which piece (0 base,
    // 1 upright), and (width, upright thickness, the upright's top end along its grain)
    uniform vec3 Nf; uniform vec3 Ug; uniform vec2 F; uniform float G; uniform int P; uniform vec3 B;
    uniform int X; uniform float Lh;   // texture: 0 plain, 1 wood, 2 print layers of height Lh
    float gr(float u, float w) {                                         // the engine's grain(), line for line
      float v = w + 1.6 * sin(u * 0.045 + w * 0.03) + 0.7 * sin(u * 0.11 - w * 0.07 + 1.3) + 0.25 * sin(u * 0.31 + 2.1);
      float r = v / (2.3 + 0.6 * sin(w * 0.09 + 0.5)), f = fract(r) - 0.5;
      return exp(-(f * f) / 0.018);
    }
    float rg(float a, float s) {                                         // the engine's rings(), line for line
      float x = a - 0.4 * B.x, y = s + 22.0, r = length(vec2(x, y));
      r += 0.35 * sin(atan(x, y) * 7.0 + 1.1) + 0.2 * sin(r * 0.7);
      float f = fract(r / 2.3) - 0.5;
      return exp(-(f * f) / 0.018);
    }
    float H(int k, float a, float b) { return k == 1 ? gr(a, b) : rg(a, b); }
    void main(){
      vec3 n = normalize(vn);
      float ao = 1.0;
      // the grain pressed into the faces, drawn as light and shade: long grain (1) along the boards, rings (2) on their cut
      // ends, each with the two directions its pattern runs in; it fades where its lines would be finer than pixels
      int k = 0; float a = 0.0, b = 0.0; vec3 A = vec3(0.0), Bd = vec3(0.0, 1.0, 0.0);
      if (X == 1) {
        if (P == 0) {                // the base: its far end prints on the bed, so stays flat
          if (n.z > 0.9 && vo.z > F.y - 0.02) { k = 1; a = vo.x; b = vo.y; A = vec3(1.0, 0.0, 0.0); }
          else if (dot(n, Nf) > 0.9 && dot(vo, Nf) > F.x - 0.02) { k = 2; a = vo.y; b = vo.z; A = vec3(0.0, 1.0, 0.0); Bd = vec3(0.0, 0.0, 1.0); }
        } else {
          if (dot(n, Nf) > 0.9 && dot(vo, Nf) > F.x - 0.02) { k = 1; a = dot(vo, Ug); b = vo.y; A = Ug; }
          else if (dot(n, Ug) > 0.9 && dot(vo, Ug) > B.z - 0.02) { k = 2; a = vo.y; b = dot(vo, Nf) - (F.x - B.y); A = vec3(0.0, 1.0, 0.0); Bd = Nf; }
        }
      }
      if (k > 0) {
        float e = 0.03, g = H(k, a, b);
        float fade = 1.0 - smoothstep(0.12, 0.45, max(fwidth(a), fwidth(b)) / 2.3);
        float db = (H(k, a, b + e) - H(k, a, b - e)) / (2.0 * e), da = (H(k, a + e, b) - H(k, a - e, b)) / (2.0 * e);
        n = normalize(n + fade * 0.6 * G * (db * Bd + da * A));
        ao = 1.0 - fade * min(G / 0.3, 1.5) * 0.16 * g;
      }
      // 3D print layers, as each half lies when printed (the base standing on its far end, the upright on its back): on
      // the walls each layer's edge is a rounded bead Lh tall; the top shows the last layer's lines, 0.42mm wide at 45°
      float an = 0.0; vec3 Tf = vec3(0.0);                               // the satin streak of printed lines, seen from afar
      if (X == 2) {
        vec3 D = P == 0 ? vec3(1.0, 0.0, 0.0) : Nf;                       // the way the print grows
        float dn = dot(n, D), w = 0.0, q = 0.0; vec3 Q = vec3(0.0);
        if (abs(dn) < 0.6) { w = Lh; q = dot(vo, D) - (P == 0 ? 0.0 : F.x - B.y); Q = D; }
        else if (dn > 0.6) { vec3 S = cross(D, vec3(0.0, 1.0, 0.0)); w = 0.42; q = (dot(vo, S) + vo.y) * 0.70710678; Q = normalize(S + vec3(0.0, 1.0, 0.0)); }
        if (w > 0.0) {
          float f = fract(q / w), fade = 1.0 - smoothstep(0.25, 0.6, fwidth(q) / w);
          n = normalize(n - fade * 0.7 * cos(3.14159265 * f) * Q);
          ao = 1.0 - fade * 0.14 * (1.0 - sin(3.14159265 * f));
          an = 1.0 - fade; Tf = normalize(cross(normalize(vn), Q));
        }
      }
      vec3 V = normalize(E - vp), L = normalize(vec3(0.55, -0.35, 0.75)), L2 = normalize(vec3(-0.6, 0.5, 0.2));
      float d = max(dot(n, L), 0.0), d2 = max(dot(n, L2), 0.0) * 0.25, sky = 0.5 + 0.5 * n.z;
      float sp = pow(max(dot(reflect(-L, n), V), 0.0), 30.0) * 0.12;
      if (an > 0.0) { float tl = dot(Tf, normalize(L + V)); sp += an * pow(sqrt(max(0.0, 1.0 - tl * tl)), 48.0) * 0.22; }
      vec3 c = (C * (0.36 + 0.2 * sky + 0.58 * d + d2) + sp) * ao;
      o = vec4(pow(c, vec3(0.95)), 1.0);
    }`));
  gl.bindAttribLocation(prog, 0, 'p'); gl.bindAttribLocation(prog, 1, 'n');
  gl.linkProgram(prog);
  for (const u of ['M', 'E', 'C', 'T', 'Nf', 'Ug', 'F', 'G', 'P', 'B', 'X', 'Lh']) U[u] = gl.getUniformLocation(prog, u);
  // the creases, as lines in a darker shade of the same colour
  lines = gl.createProgram();
  gl.attachShader(lines, sh(gl.VERTEX_SHADER, `#version 300 es
    in vec3 p; uniform mat4 M; uniform vec3 T; void main(){ gl_Position = M * vec4(p + T, 1.0); }`));
  gl.attachShader(lines, sh(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float; uniform vec3 C; out vec4 o; void main(){ o = vec4(C, 1.0); }`));
  gl.bindAttribLocation(lines, 0, 'p'); gl.linkProgram(lines);
  for (const u of ['M', 'C', 'T']) UL[u] = gl.getUniformLocation(lines, u);
} else {
  $('readText').textContent = 'THIS BROWSER CAN’T DRAW IN 3D';
}
function part(t, old) {
  const vao = old ? old.vao : gl.createVertexArray(), b = old ? old.b : [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()];
  const lv = old ? old.lv : gl.createVertexArray();
  gl.bindVertexArray(lv);
  gl.bindBuffer(gl.ARRAY_BUFFER, b[2]); gl.bufferData(gl.ARRAY_BUFFER, t.e, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, b[0]); gl.bufferData(gl.ARRAY_BUFFER, t.v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, b[1]); gl.bufferData(gl.ARRAY_BUFFER, t.nr, gl.STATIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  return { vao, b, k: t.v.length / 3, lv, le: t.e.length / 3 };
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
  const tone = TONES[S.pair], ink = tone.map((c) => c * 0.3);
  gl.viewport(0, 0, w, h); gl.clearColor(1, 1, 1, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
  // the faces sit a hair behind the lines drawn on their creases
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1);
  gl.useProgram(prog);
  const mx = matrix(w, h);
  gl.uniformMatrix4fv(U.M, false, mx);
  gl.uniform3fv(U.E, S.eye);
  const o = S.m.o, n = S.m.n, th = o.angle * Math.PI / 180, face = S.m.face;
  gl.uniform1f(U.G, o.grain || 0);
  gl.uniform1i(U.X, o.tex === 'wood' ? 1 : o.tex === 'print' ? 2 : 0); gl.uniform1f(U.Lh, o.layer || 0.2);
  gl.uniform3f(U.B, o.W, o.T2, uprightTop(o));
  gl.uniform3f(U.Nf, n[0], 0, n[2]); gl.uniform3f(U.Ug, -Math.cos(th), 0, Math.sin(th)); gl.uniform2f(U.F, face, o.T1);
  const parts = [['base', tone, [0, 0, 0]], ['up', tone, [S.apart, 0, 0]]];
  for (const [k, c, t] of parts) {
    const p = mesh[k]; if (!p) continue;
    gl.bindVertexArray(p.vao);
    gl.uniform3fv(U.C, c); gl.uniform3fv(U.T, t);
    gl.uniform1i(U.P, k === 'base' ? 0 : 1);
    gl.drawArrays(gl.TRIANGLES, 0, p.k);
  }
  gl.disable(gl.POLYGON_OFFSET_FILL);
  gl.useProgram(lines);
  gl.uniformMatrix4fv(UL.M, false, mx); gl.uniform3fv(UL.C, ink);
  for (const [k, , t] of parts) {
    const p = mesh[k]; if (!p || !p.le) continue;
    gl.bindVertexArray(p.lv); gl.uniform3fv(UL.T, t); gl.drawArrays(gl.LINES, 0, p.le);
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
  S.pair = b.dataset.c; $('dPick').parentNode.setAttribute('aria-checked', 'false'); draw();
});
// a colour of the visitor's own, as on the other tools: the wheel opens the browser's colour picker
$('dPick').addEventListener('input', () => {
  const h = $('dPick').value; TONES.own = hex(h); S.pair = 'own';
  for (const x of $('dColour').querySelectorAll('button')) x.setAttribute('aria-checked', 'false');
  $('dPick').parentNode.setAttribute('aria-checked', 'true'); $('dPick').parentNode.style.setProperty('--c', h); draw();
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
  const range = el.type === 'range';
  el.addEventListener('input', () => { S.lastKey = k; if (range) { box(k).value = el.value; fitBox(box(k)); } outs(); later(); });
  el.addEventListener('change', () => { S.lastKey = k; if (range) { box(k).value = el.value; fitBox(box(k)); } outs(); later(); });
  if (!range) continue;
  // typing: a number in range moves the slider at once; leaving the box tidies it (empty or out of range: the nearest)
  box(k).addEventListener('input', () => {
    fitBox(box(k));
    const v = parseFloat(box(k).value);
    if (!Number.isFinite(v) || v < +el.min || v > +el.max) return;
    el.value = v; S.lastKey = k; outs(); later();
  });
  box(k).addEventListener('change', () => { setVal(k, num(k)); S.lastKey = k; outs(); later(); });
  box(k).addEventListener('keydown', (e) => { if (e.key === 'Enter') box(k).blur(); });
}
// The fonts, as on the weaving encoder: Rubik from the Grasshopper file (read from this site for its outlines), ten
// Google Fonts, and any font file the visitor uploads (it stays in the browser). A Google Font's stylesheet is added the
// first time it is chosen; Hebrew typed in a Latin font comes from Noto Sans Hebrew. These are drawn and traced.
const GOOGLE = { 'Archivo Black': '', 'Rubik Mono One': '', 'Bungee': '', 'Tiny5': '', 'Kode Mono': ':wght@400;700', 'Noto Sans Hebrew': ':wght@400;900',
  'Heebo': ':wght@400;900', 'Miriam Libre': ':wght@400;700', 'Suez One': '', 'Fredoka': ':wght@400;700' };
const sheets = {};
function sheet(name) {
  if (!(name in GOOGLE)) return Promise.resolve();
  if (!sheets[name]) sheets[name] = new Promise((done) => {
    const l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=' + name.replace(/ /g, '+') + GOOGLE[name] + '&display=swap';
    l.onload = l.onerror = () => done(); document.head.appendChild(l);
  });
  return sheets[name];
}
const fontIn = (name, text) => Promise.all([sheet(name), /[\u0590-\u05ff]/.test(text || '') ? sheet('Noto Sans Hebrew') : null]);
let owned = 0, lastFont = 'Rubik';
$('d_font').addEventListener('change', () => {
  if ($('d_font').value === '__upload') { $('d_font').value = lastFont; $('d_fontFile').click(); } else lastFont = $('d_font').value;
}, true);
$('d_fontFile').addEventListener('change', async () => {
  const f = $('d_fontFile').files[0]; $('d_fontFile').value = '';
  if (!f) return;
  const name = 'Uploaded font ' + (++owned), label = f.name.replace(/\.[^.]+$/, '');
  try {
    const face = new FontFace(name, await f.arrayBuffer()); await face.load(); document.fonts.add(face);
  } catch (e) { S.warn = '“' + f.name + '” could not be read as a font. TTF, OTF, WOFF, and WOFF2 files work.'; $('msg').hidden = false; $('msg').textContent = S.warn; return; }
  const op = document.createElement('option'); op.value = name; op.textContent = label; op.dataset.w = '400';
  $('d_fontsOwn').appendChild(op); $('d_fontsOwn').hidden = false;
  $('d_font').value = lastFont = name; S.lastKey = 'font'; outs(); later();
});
$('d_text').addEventListener('input', () => { $('d_text').dir = /[\u0590-\u05ff]/.test($('d_text').value) ? 'rtl' : 'ltr'; });
reset();
make();
