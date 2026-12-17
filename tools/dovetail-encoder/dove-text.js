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
  const ds = o.W / 2 - (s0 + s1) / 2, top = cap * sc;
  const polys = raw.map((p) => p.map(([s, t]) => [s + ds, (t - top + o.lift) * o.stretch + o.T1]));
  return { polys, width: s1 - s0, capTop: (o.lift) * o.stretch + o.T1, capBottom: (-top + o.lift) * o.stretch + o.T1 };
}
