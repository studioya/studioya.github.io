/* The dovetail encoder's letters: the message set in a font (read with opentype.js) and turned into outlines in the
   joint's plane, in millimetres. As in the file: Rhino's text height is the font's size (its em); the text is
   top-aligned at the base's top face, raised by `lift`, stretched up by `stretch`, and centred along the joint. */

const HEB = /[\u0590-\u05ff\ufb1d-\ufb4f]/, LAT = /[A-Za-z0-9\u00c0-\u024f]/;

// opentype.js lays glyphs out left to right only: put a Hebrew message in visual order (runs of Latin and digits
// inside it keep their own order)
export function visual(s) {
  const first = [...s].find((ch) => HEB.test(ch) || LAT.test(ch));
  if (!first || !HEB.test(first)) return s;
  const runs = []; let cur = '', ltr = null;
  for (const ch of s) {
    const k = HEB.test(ch) ? false : LAT.test(ch) ? true : null;
    if (k === null || k === ltr || cur === '') { cur += ch; if (k !== null) ltr = k; continue; }
    runs.push([cur, ltr]); cur = ch; ltr = k;
  }
  if (cur) runs.push([cur, ltr]);
  return runs.reverse().map(([t, l]) => (l ? t : [...t].reverse().join(''))).join('');
}

function flatten(cmds, sc, ox, out) {
  let poly = null, x = 0, y = 0;
  const put = (px, py) => { poly.push([ox + px * sc, py * sc]); };
  const steps = (len) => Math.max(2, Math.min(16, Math.ceil(len * sc / 0.15)));
  for (const c of cmds) {
    if (c.type === 'M') { if (poly && poly.length > 2) out.push(poly); poly = []; put(c.x, c.y); x = c.x; y = c.y; }
    else if (c.type === 'L') { put(c.x, c.y); x = c.x; y = c.y; }
    else if (c.type === 'Q') {
      const k = steps(Math.hypot(c.x1 - x, c.y1 - y) + Math.hypot(c.x - c.x1, c.y - c.y1));
      for (let i = 1; i <= k; i++) { const t = i / k, u = 1 - t; put(u * u * x + 2 * u * t * c.x1 + t * t * c.x, u * u * y + 2 * u * t * c.y1 + t * t * c.y); }
      x = c.x; y = c.y;
    } else if (c.type === 'C') {
      const k = steps(Math.hypot(c.x1 - x, c.y1 - y) + Math.hypot(c.x2 - c.x1, c.y2 - c.y1) + Math.hypot(c.x - c.x2, c.y - c.y2));
      for (let i = 1; i <= k; i++) {
        const t = i / k, u = 1 - t;
        put(u * u * u * x + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x, u * u * u * y + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y);
      }
      x = c.x; y = c.y;
    } else if (c.type === 'Z') { if (poly && poly.length > 2) out.push(poly); poly = null; }
  }
  if (poly && poly.length > 2) out.push(poly);
}

// the message's outlines, in the joint's plane: s along the joint, t up from the base's underside
export function letters(font, o) {
  const text = visual(o.text || '');
  if (!text.trim()) return { polys: [], width: 0 };
  const upm = font.unitsPerEm, sc = o.size / upm;
  const cap = (font.tables.os2 && font.tables.os2.sCapHeight) || font.ascender * 0.7;
  const glyphs = font.stringToGlyphs(text), raw = [];
  let x = 0, prev = null;
  for (const g of glyphs) {
    if (prev) x += font.getKerningValue(prev, g);
    const p = g.getPath(0, 0, upm);                       // in font units, y down
    const cmds = p.commands.map((c) => { const r = { type: c.type }; for (const k of ['x', 'y', 'x1', 'y1', 'x2', 'y2']) if (c[k] !== undefined) r[k] = k[0] === 'y' ? -c[k] : c[k]; return r; });
    flatten(cmds, sc, x * sc, raw);
    x += (g.advanceWidth || 0) + o.track / sc; prev = g;
  }
  if (!raw.length) return { polys: [], width: 0 };
  let s0 = Infinity, s1 = -Infinity;
  for (const p of raw) for (const q of p) { if (q[0] < s0) s0 = q[0]; if (q[0] > s1) s1 = q[0]; }
  // the tops of the capitals hang from the base's top, as in the file; words with none as tall (Hebrew, small
  // letters) hang from their tallest letter instead, so they still reach up into the upright
  let ink = -Infinity; for (const p of raw) for (const q of p) if (q[1] > ink) ink = q[1];
  const ds = o.W / 2 - (s0 + s1) / 2, top = Math.min(cap * sc, ink);
  const polys = raw.map((p) => p.map(([s, t]) => [s + ds, (t - top + o.lift) * o.stretch + o.T1]));
  return { polys, width: s1 - s0, capTop: (o.lift) * o.stretch + o.T1, capBottom: (-top + o.lift) * o.stretch + o.T1 };
}

// any installed font, by its name: the message is drawn on a canvas and its outlines traced (marching squares, at
// about 40 pixels a millimetre), since the browser can draw a visitor's font but not hand over its file. The traced
// outlines alternate outline and hole, so they fill even-odd.
export function traced(family, weight, o) {
  const text = (o.text || '').trim();
  if (!text) return { polys: [], width: 0 };
  const em = o.size, fam = '"' + family + '", "Noto Sans Hebrew", sans-serif';
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  const setFont = (px) => { x.font = weight + ' ' + px + 'px ' + fam; try { x.letterSpacing = (o.track / em * px) + 'px'; } catch (e) { /* older browsers: no spacing */ } };
  setFont(100);
  const w100 = x.measureText(text).width + Math.abs(o.track / em * 100) * text.length;
  const sc = Math.max(8, Math.min(40, 6000 / Math.max(1, w100 / 100 * em)));   // pixels a millimetre
  const px = em * sc, pad = Math.ceil(px * 0.6);
  setFont(px);
  const m = x.measureText(text), capM = x.measureText('H');
  const W = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + 2 * pad, H = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 2 * pad;
  c.width = W; c.height = H; setFont(px);
  const ox = pad + m.actualBoundingBoxLeft, base = pad + m.actualBoundingBoxAscent;
  x.fillStyle = '#000'; x.textBaseline = 'alphabetic'; x.direction = /[\u0590-\u05ff]/.test(text) ? 'rtl' : 'ltr'; x.textAlign = 'left';
  if (x.direction === 'rtl') { x.textAlign = 'right'; }
  x.fillText(text, x.direction === 'rtl' ? ox + m.width : ox, base);
  const a = x.getImageData(0, 0, W, H).data, v = (i, j) => (i < 0 || j < 0 || i >= W || j >= H) ? 0 : a[(j * W + i) * 4 + 3];
  // marching squares on the alpha, iso 128, cells between pixel centres; each edge point keyed so segments link into loops
  const pt = {}, link = {};
  const ep = (k, xx, yy) => { pt[k] = [xx, yy]; return k; };
  const add = (p, q) => { (link[p] = link[p] || []).push(q); (link[q] = link[q] || []).push(p); };
  for (let j = -1; j < H; j++) for (let i = -1; i < W; i++) {
    const a0 = v(i, j), a1 = v(i + 1, j), a2 = v(i + 1, j + 1), a3 = v(i, j + 1);
    const k = (a0 > 127 ? 1 : 0) | (a1 > 127 ? 2 : 0) | (a2 > 127 ? 4 : 0) | (a3 > 127 ? 8 : 0);
    if (k === 0 || k === 15) continue;
    const t = (p, q) => (128 - p) / ((q - p) || 1);
    const top = () => ep('h' + i + ',' + j, i + t(a0, a1), j), bot = () => ep('h' + i + ',' + (j + 1), i + t(a3, a2), j + 1);
    const lef = () => ep('v' + i + ',' + j, i, j + t(a0, a3)), rig = () => ep('v' + (i + 1) + ',' + j, i + 1, j + t(a1, a2));
    switch (k) {
      case 1: case 14: add(lef(), top()); break;
      case 2: case 13: add(top(), rig()); break;
      case 3: case 12: add(lef(), rig()); break;
      case 4: case 11: add(rig(), bot()); break;
      case 6: case 9: add(top(), bot()); break;
      case 7: case 8: add(lef(), bot()); break;
      case 5: if ((a0 + a1 + a2 + a3) / 4 > 127) { add(lef(), bot()); add(top(), rig()); } else { add(lef(), top()); add(rig(), bot()); } break;
      case 10: if ((a0 + a1 + a2 + a3) / 4 > 127) { add(lef(), top()); add(rig(), bot()); } else { add(lef(), bot()); add(top(), rig()); } break;
    }
  }
  const seen = new Set(), raw = [];
  for (const k0 in link) {
    if (seen.has(k0)) continue;
    const loop = []; let prev = null, cur = k0;
    while (cur && !seen.has(cur)) {
      seen.add(cur); loop.push(pt[cur]);
      const nx = link[cur].find((n) => n !== prev && !seen.has(n)); prev = cur; cur = nx;
    }
    if (loop.length > 2) raw.push(loop);
  }
  // pixels to millimetres (y up from the baseline), then thinned to 0.01mm
  const tol = 0.01;
  const thin = (p) => {
    const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1;
    const st = [[0, p.length - 1]];
    while (st.length) {
      const [s0, s1] = st.pop(); let dm = 0, im = -1;
      const [x0, y0] = p[s0], [x1, y1] = p[s1], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
      for (let i = s0 + 1; i < s1; i++) { const d = Math.abs((p[i][0] - x0) * dy - (p[i][1] - y0) * dx) / L; if (d > dm) { dm = d; im = i; } }
      if (dm > tol && im > 0) { keep[im] = 1; st.push([s0, im], [im, s1]); }
    }
    return p.filter((_, i) => keep[i]);
  };
  const mm = raw.map((p) => thin(p.map(([i, j]) => [(i - ox) / sc, (base - j) / sc]))).filter((p) => p.length > 2);
  let s0 = Infinity, s1 = -Infinity;
  for (const p of mm) for (const q of p) { if (q[0] < s0) s0 = q[0]; if (q[0] > s1) s1 = q[0]; }
  if (!mm.length) return { polys: [], width: 0 };
  let ink = -Infinity; for (const p of mm) for (const q of p) if (q[1] > ink) ink = q[1];
  const top = Math.min(capM.actualBoundingBoxAscent / sc || em * 0.7, ink), ds = o.W / 2 - (s0 + s1) / 2;
  const polys = mm.map((p) => p.map(([s, t]) => [s + ds, (t - top + o.lift) * o.stretch + o.T1]));
  return { polys, width: s1 - s0, fill: 'EvenOdd' };
}

// is a font installed? text in it must measure differently from the browser's fallbacks (as the weave page checks)
export function installed(name, weight = 400) {
  const c = document.createElement('canvas').getContext('2d'), s = 'HANDMADE abc 123 אבג';
  return ['monospace', 'serif'].some((fb) => { c.font = weight + ' 72px ' + fb; const a = c.measureText(s).width; c.font = weight + ' 72px "' + name + '", ' + fb; return c.measureText(s).width !== a; });
}
