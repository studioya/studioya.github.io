#!/usr/bin/env python3
"""Website 2.0 home, hero motion study 2: the G-code muddler, desktop first.

The hero is a full-width band: the bowl spans it, the intro sits over it on a paper panel. It prints Yarden's
his bowl toolpath without support: either his own Cura UM2_bowl.gcode (gcode_to_moves.py, 0.4mm) or bowl.stl re-sliced for a 0.8mm nozzle (slice_bowl.py),
muddled the way his Grasshopper definition corrupt_gcode_v2.gh does it: JITTER PTs shuffles the order of each layer's
moves (each keeps its own line, E included, so with absolute extrusion a move only extrudes when its E is above the
last), and RANDOMIZE X / RANDOMIZE Y add one random number to both X and Y of a move.

The mouse sets both: its height in the band is how far along the G-code the print is (a gauge at the right edge reads it:
the bottom is the first move, the top the last), and its position across the band is the jitter, 0–1% (the gauge along the bottom). On load the print stands most of the way up; the mouse
takes it from there. The jittered toolpath stays over the print as a faint hairline; the last G-code lines show beside it.
Left alone, the print carries on slowly by itself; under prefers-reduced-motion it stays still.

The toolpath comes from gcode_to_moves.py or slice_bowl.py as moves JSON (set TOOLPATH to it, and NOZZLE to its
nozzle); the build packs it into bowl.txt (gzipped binary, as base64). The print is painted with WebGL 2, or the 2D canvas without it.
Usage: site2_nest.py <site/v2 folder> <old-site folder (site_media.json)> <out folder>"""
import os, re, shutil, sys, json
V, SRC, OUT = sys.argv[1:4]
h = open(os.path.join(V, 'index.html')).read()
css = re.search(r'<style>([\s\S]*?)</style>', h).group(1)
font = re.search(r'<link href="(https://fonts[^"]+)"', h).group(1)
app = re.search(r'(<div id="app">[\s\S]*?)\n<script>', h).group(1)
orphans = re.search(r'<script>([\s\S]*?)</script>\s*</body>', h).group(1)
# the hero becomes a full-width band: the machine fills it, the intro sits over it on a paper panel
hero = re.search(r'<div class="wrap"><section class="hero">([\s\S]*?)<figure>[\s\S]*?</figure></section>', app)
intro = hero.group(1).replace('<div>', '<div class="intro">', 1)
band = ('<section class="band" aria-label="The G-code muddler. Up and down the band, the mouse moves along the print; across, it sets the jitter.">'
        '<figure class="stage" tabindex="0" data-src="bowl.json" '
        'aria-label="The bowl\'s G-code, muddled and printed. Move the mouse up or down to move along the print and across to set the jitter, or use the arrow keys.">'
        '<canvas class="c2" aria-hidden="true"></canvas><canvas class="c0" aria-hidden="true"></canvas><canvas class="c1" aria-hidden="true"></canvas></figure>'
        '<div class="wrap band-in">' + intro + '</div>'
        '<div class="gauge" aria-hidden="true"><span class="cap">Print</span><div class="rule"><i class="mk"></i><span>Done</span><span>Halfway</span><span>Start</span></div><output>100%</output></div>'
        '<div class="hgauge" aria-hidden="true"><span class="cap">Jitter</span><div class="rule"><i class="mk"></i><span>0%</span><span>0.5%</span><span>1%</span></div><output>0.50%</output></div>'
        '<div class="bandfoot"><span class="ro">READY</span><span class="what"><span class="tagline"><b>G-code muddler</b> (3D print)</span>'
        '<a class="btn whatis" href="/work/g-code-muddler/"><span class="long">What is this? →</span><span class="short" aria-hidden="true">?</span></a>'
        '<span class="whatip" id="whatip" role="tooltip" hidden><span class="tagline"><b>G-code muddler</b> (3D print)</span> <a class="whatis" href="/work/g-code-muddler/">About the project →</a></span></span></div>'
        '</section><div class="wrap">')
# the phone's controls, on the homepage too (shown only on phones, see the CSS at 700px): a strip over the machine with
# a phone icon showing the two tilts and the sensor's state, and a lock beside the readout
icon = ('<svg class="tilt-icon" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square">'
        # the phone, drawn as a line drawing; it leans with the real phone
        '<g class="ph"><rect x="23" y="14" width="18" height="32" /><path d="M29 18h6" /><path d="M30 42h4" /></g>'
        # roll: an arc under the phone with arrowheads at both ends
        '<path d="M14 50 Q32 60 50 50" /><path d="M14 50l1-6M14 50l6 1" /><path d="M50 50l-1-6M50 50l-6 1" />'
        # tip: up and down arrows beside it
        '<path d="M54 14v18" /><path d="M50 18l4-4 4 4" /><path d="M50 28l4 4 4-4" />'
        '</svg>')
# the lock: a padlock drawn like the icon, open or shut, at the bottom right where a thumb reaches it
lock = ('<button type="button" class="lock" aria-pressed="false"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square">'
        '<rect x="4" y="9" width="12" height="9" /><path class="shackle" d="M7 9V6a3 3 0 0 1 6 0v3" /></svg><span>Lock</span></button>')
tiltbar = ('<div class="tiltbar">' + icon + '<div class="txt"><p class="how">Tip the phone for the print, roll it for the jitter.</p>'
           '<p class="sensor" aria-live="polite">Looking for the tilt sensors…</p></div></div>')
# iPhones: a note over the bowl; a tap on it asks for the sensors
tiltask = ('<button type="button" class="tiltask" hidden><span class="tape">iPhone</span>'
           '<span class="msg">An iPhone asks before a page can read the tilt. Tap here, then Allow, to steer the print by tilting.</span></button>')
band = band.replace('</figure>', tiltask + '</figure>', 1).replace('<div class="gauge"', tiltbar + '<div class="gauge"', 1)
app = app.replace(hero.group(0), band)
app = app.replace('src="/img/site/', 'src="img/site/').replace('src="/img/', 'src="img/')
CSS = css + r"""
/* VOICE  his own site: work, quiet; the machine is the only thing that moves
   IDEA   the hero is the G-code muddler at work: a clean bowl, muddled, then printed
   PICTURE a canvas: ghost of the sliced bowl, the muddled print over it, and a layer inspector on hover
   COLOUR white with grain, ink #262422, muted #5F5A52, the nozzle's red #E5322B only while it prints
   TYPE   EB Garamond + IBM Plex Mono
   LAYOUT desktop: text left, the machine right and larger; phones get their own design later */
:root { color-scheme: light; }
html, body { background: #FFFFFF; }
/* as tall as the intro needs, and no taller: the intro sits just under the header, the gauges below it */
.band { position: relative; z-index: 0; width: 100%; overflow: hidden; margin-bottom: 32px; cursor: col-resize; }
@media (min-width: 900px) { header.top { position: relative; z-index: 2; }   /* the stage runs up behind the header: the header stays on top, so its links take the clicks */
  .band { overflow: visible; margin-bottom: 0; } .band + .wrap > .section:first-child { padding-top: 28px; }   /* the first section comes up under the band */
  .band { overflow: visible; } .stage { overflow: hidden; } .band ~ * { position: relative; z-index: 1; } }   /* the bowl runs on behind the first section */
/* the looks (a study: five appearances for the same machine). Birch: the warm ground. Charcoal: the dark theme, the
   gauges and readout in birch, the intro panel kept light so its text and buttons read as on the page */
.band.birch { background-color: #f1e9dc; }
.band.birch .gauge .cap, .band.birch .gauge output, .band.birch .hgauge .cap, .band.birch .hgauge output, .band.birch .bandfoot .ro, .band.birch .tagline { background: rgba(241,233,220,.86); }
.band.dark { background-color: #262422; }
.band.dark .gauge, .band.dark .hgauge, .band.dark .bandfoot { --ink: #f1e9dc; --muted: #bdb4a6; color: #f1e9dc; }
.band.dark .gauge .cap, .band.dark .gauge output, .band.dark .hgauge .cap, .band.dark .hgauge output, .band.dark .bandfoot .ro, .band.dark .tagline { background: rgba(38,36,34,.86); }
.band.dark .btn.whatis { background: #262422; color: #f1e9dc; border-color: #f1e9dc; }
@media (hover: hover) { .band.dark .btn.whatis:hover { background: #f1e9dc; color: #262422; } }
.band.dark .intro { background: rgba(255,255,255,.92); }
.looks { position: fixed; left: 16px; bottom: 16px; z-index: 50; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; max-width: calc(100vw - 32px); padding: 10px 12px; background: #ffffff; box-shadow: 0 0 0 1px rgba(38,36,34,.18); font: 500 12px/1 var(--mono); }
.looks .tape { margin-right: 6px; }
.looks button { font: 500 12px/1 var(--mono); padding: 8px 10px; border: 1px solid var(--ink); background: #ffffff; color: var(--ink); cursor: pointer; border-radius: 0; }
.looks button[aria-pressed="true"] { background: var(--ink); color: #ffffff; }
.looks button:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
.stage { position: absolute; inset: 0; margin: 0; }
.stage:focus-visible { outline: 2px solid var(--ink); outline-offset: -4px; }
.stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; }
.band-in { position: relative; display: flex; align-items: flex-start; padding-top: 16px; padding-bottom: 116px; pointer-events: none; }
/* the intro on a paper panel over the print, so it stays readable whatever the bowl is doing behind it */
.intro { pointer-events: auto; max-width: 540px; padding: 30px 34px 28px; background: rgba(255,255,255,.70); -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px); box-shadow: 0 0 0 1px rgba(38,36,34,.08); cursor: auto; }
.intro .roles { margin-bottom: 16px; }
.intro .profile { margin-top: 18px; }
.bandfoot { position: absolute; left: 0; right: 0; bottom: 14px; display: flex; justify-content: space-between; gap: 16px; padding: 0 max(48px, calc((100% - 1296px) / 2 + 48px)); font: 500 12px/1.3 var(--mono); color: var(--muted); pointer-events: none; }
.bandfoot .ro { background: rgba(255,255,255,.86); padding: 4px 8px; font-variant-numeric: tabular-nums; }
/* the print gauge: no control, only a reading. A vertical ink rule at the band's right edge with hand-set ticks; a
   square marker rides it at the mouse's height, which is how far along the print is (bottom the start, top done) */
.gauge { position: absolute; right: calc(max(48px, calc((100% - 1296px) / 2 + 48px)) - 13px);   /* its rule on the content's right edge */ top: 90px; bottom: 90px; /* top and bottom set from the intro panel */ width: 64px; display: grid; grid-template-rows: auto 1fr auto; justify-items: end; gap: 8px; font: 500 11px/1 var(--mono); color: var(--ink); pointer-events: none; }
.gauge .cap { font-weight: 700; text-transform: uppercase; letter-spacing: .01em; background: rgba(255,255,255,.86); padding: 3px 5px; }
.gauge output { font-variant-numeric: tabular-nums; background: rgba(255,255,255,.86); padding: 3px 5px; }
.gauge .rule { position: relative; width: 1px; height: 100%; margin-right: 12px; background: var(--ink); }
.gauge .rule::before { content: ""; position: absolute; left: -4px; top: 0; bottom: 0; width: 4px; background: repeating-linear-gradient(180deg, var(--ink) 0 1px, transparent 1px 5%) right top / 4px 100% no-repeat; }
.gauge .rule span { position: absolute; right: 10px; font: 400 10px/1 var(--mono); color: var(--muted); white-space: nowrap; transform: translateY(-50%); }
.gauge .rule span:nth-of-type(1) { top: 0; } .gauge .rule span:nth-of-type(2) { top: 50%; } .gauge .rule span:nth-of-type(3) { top: 100%; }
.gauge .mk { position: absolute; left: -6px; width: 13px; height: 13px; background: var(--ink); transform: translateY(-50%); top: 50%; }
/* its partner along the bottom: the jitter, 0% to 1%, the mouse's position across the band */
.hgauge { position: absolute; left: max(48px, calc((100% - 1296px) / 2 + 48px)); right: max(48px, calc((100% - 1296px) / 2 + 48px)); bottom: 66px;   /* from the content's left edge to its right edge, in line with the intro panel, the readout, and the button */ height: 28px; display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 12px; font: 500 11px/1 var(--mono); color: var(--ink); pointer-events: none; }
.hgauge .cap { font-weight: 700; text-transform: uppercase; letter-spacing: .01em; background: rgba(255,255,255,.86); padding: 3px 5px; }
.hgauge output { min-width: 40px; text-align: right; font-variant-numeric: tabular-nums; background: rgba(255,255,255,.86); padding: 3px 5px; }
.hgauge .rule { position: relative; height: 1px; background: var(--ink); }
.hgauge .rule::before { content: ""; position: absolute; left: 0; right: 0; top: 1px; height: 4px; background: repeating-linear-gradient(90deg, var(--ink) 0 1px, transparent 1px 2.5%) left top / 100% 4px no-repeat; }
.hgauge .rule span { position: absolute; top: 9px; font: 400 10px/1 var(--mono); color: var(--muted); white-space: nowrap; transform: translateX(-50%); }
.hgauge .rule span:nth-of-type(1) { left: 0; transform: none; } .hgauge .rule span:nth-of-type(2) { left: 50%; } .hgauge .rule span:nth-of-type(3) { right: 0; transform: none; }
.hgauge .mk { position: absolute; top: -6px; width: 13px; height: 13px; background: var(--ink); transform: translateX(-50%); left: 100%; }
@media (min-width: 900px) {
  /* both gauges on a panel like the intro's (white at 70%, the page blurred behind it), their outer edges on the content's edges */
  .gauge, .hgauge { background: rgba(255,255,255,.70); -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px); box-shadow: 0 0 0 1px rgba(38,36,34,.08); }
  .gauge .cap, .gauge output, .hgauge .cap, .hgauge output { background: none; padding: 0; }
  .gauge { right: max(48px, calc((100% - 1296px) / 2 + 48px)); width: 70px; padding: 6px 5px; gap: 6px; }   /* just wide enough for its longest label, the ticks, and the marker */
  .gauge .rule { margin-right: 6px; }
  .gauge .rule span { right: 9px; }
  /* each gauge's panel is cut to what it holds (trim(), in the script): a strip behind the scale and a tab behind each label, nothing frosted
     between them; the hairline round the cut shape is drawn by an SVG laid over it */
  .gauge, .hgauge { box-shadow: none; }
  .frost-edge { position: absolute; overflow: visible; pointer-events: none; }
  .frost-edge polygon { fill: none; stroke: rgba(38,36,34,.08); stroke-width: 2; }   /* centred on the edge and clipped inside by nothing: 1px shows outside, as the intro's hairline does */
  .hgauge { height: 46px; padding: 0 10px; bottom: 58px; }
}
.bandfoot b { color: var(--ink); font-weight: 700; } .bandfoot b.on { color: #E5322B; }
.what { display: flex; align-items: center; gap: 10px; }
.tagline { font: 400 12px/1 var(--mono); color: var(--muted); background: rgba(255,255,255,.86); padding: 6px 8px; }
/* the way into the project: the secondary button, ink outline on white, square corners */
.whatis .short { display: none; }
html[dir=rtl] .bandfoot .tagline, html[dir=rtl] .btn.whatis, html[dir=rtl] .whatip { direction: rtl; }   /* the band runs left to right for its gauges; in Hebrew its words must still read right to left, or the question mark and the arrow land on the wrong side */
.whatip { display: none; }
.btn.whatis { pointer-events: auto; min-height: 36px; padding: 0 14px; font: 500 13px/1 var(--mono); background: #FFFFFF; color: var(--ink); cursor: pointer; }
@media (hover: hover) { .btn.whatis:hover { background: var(--ink); color: var(--on-ink); } }
@media (max-width: 900px) { .band { height: auto; min-height: 640px; cursor: default; } .band-in { align-items: flex-end; padding-bottom: 60px; } .gcode { display: none; } }
"""
JS = r"""
{
  const band = document.querySelector('.band'), stage = document.querySelector('.stage'), intro = document.querySelector('.intro');
  const c0 = stage.querySelector('.c0'), c2 = stage.querySelector('.c2'), c1 = stage.querySelector('.c1');
  const ro = document.querySelector('.bandfoot .ro');
  const out = document.querySelector('.gauge output'), mark = document.querySelector('.gauge .mk');
  const hout = document.querySelector('.hgauge output'), hmark = document.querySelector('.hgauge .mk');
  /* the axes, swapped in December 2026: the print rises up the side gauge (bottom the first move, top the last), the jitter runs along the bottom one */
  function hgauge(a) { out.textContent = Math.round(a * 100) + '%'; mark.style.top = (100 - a * 100) + '%'; }
  /* the print is painted by the graphics card (WebGL 2) when there is one, the same beads in the same tones, so a new
     jitter repaints tens of thousands of them in a frame; without it, the 2D canvas as before */
  const gl = /[?&]2d\b/.test(location.search) ? null : c0.getContext('webgl2', { antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: stage.dataset.tune === '1' });   /* the tuner records the drawing, so it must stay readable after each frame */   /* ?2d forces the 2D painter, to compare */
  const g0 = gl ? null : c0.getContext('2d'), g2 = c2.getContext('2d'), g1 = c1.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const UP = '#1F4FA0', DOWN = '#B4593A', INK = '38,36,34';
  /* the nozzle comes from the page (data-nozzle): 0.4 for his Cura file, 0.8 for the re-slice */
  const MOBILE = stage.dataset.mobile === '1' || matchMedia('(max-width: 700px)').matches;   /* the test page, or a phone */
  if (MOBILE) {
    const w = document.querySelector('.bandfoot .btn.whatis'), tip = document.querySelector('.bandfoot .whatip');
    if (w) stage.appendChild(w);
    const tb = document.querySelector('.band > .tiltbar'); if (tb) stage.appendChild(tb);   /* the tilt tip stands in the empty space to the left of the piece (Yarden, 19 December 2026) */
    if (w && tip) {   /* the ? opens a small box with the piece's name and a link to its page; it does not navigate by itself (Yarden, 19 December 2026) */
      stage.appendChild(tip); w.removeAttribute('href'); w.tabIndex = 0; w.setAttribute('role', 'button');   /* no link behind it: a button only */
      w.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); w.click(); } });
       w.setAttribute('aria-expanded', 'false'); w.setAttribute('aria-controls', 'whatip');
      const set = (o) => { tip.hidden = !o; w.setAttribute('aria-expanded', o); };
      w.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); set(tip.hidden); });
      document.addEventListener('click', (e) => { if (!tip.hidden && !tip.contains(e.target)) set(false); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !tip.hidden) { set(false); w.focus(); } });
    }
  }   /* on a phone, "What is this?" sits inside the animation's rectangle */
  const NOZZLE = +((MOBILE && stage.dataset.nozzlePhone) || stage.dataset.nozzle || .8), EXW = NOZZLE * 1.1, MAXJ = .01, XY_MM = 3;
  /* the jitter scale: linear (the gauge's height is the jitter), or log over data-decades decades: with 2, the gauge's
     lower half runs 0.01% to 0.1% and its upper half 0.1% to 1%, with 0% snapped at the bottom */
  const LOGJ = stage.dataset.scale === 'log', JMIN = MAXJ / Math.pow(10, +(stage.dataset.decades || 2));
  const toJ = (f) => f <= 0 ? 0 : LOGJ ? JMIN * Math.pow(MAXJ / JMIN, Math.min(1, f)) : Math.min(1, f) * MAXJ;
  const toF = (j) => j <= 0 ? 0 : LOGJ ? Math.max(0, Math.min(1, Math.log(j / JMIN) / Math.log(MAXJ / JMIN))) : Math.min(1, j / MAXJ);   /* the toolpath's nozzle, from the page */
  let W = 0, H = 0, dpr = 1, raf = 0, layers = null, R = 0, ZMAX = 0, segs = null, done = 0, at = 1, jit = .005;
  /* the toolpath, packed: base64 text of a gzipped binary of int32 columns (layer count, move count, E count; each layer's z and
     move count; X and Y as differences in hundredths of a mm from the bed centre; E as differences in thousandths, for
     the moves that have one), then one byte per move: G (1, or 3 for skin) plus 4 when the move has an E */
  async function load(b64) {
    const bin = atob(b64.trim()), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const raw = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const h = new Int32Array(raw, 0, 3), [nl, nm, ne] = h;
    const I = new Int32Array(raw, 12, 2 * nl + 2 * nm + ne), G = new Uint8Array(raw, 12 + 4 * I.length, nm);
    let o = 2 * nl, x = 0, y = 0, e = 0, ei = 2 * nl + 2 * nm, m = 0;
    /* a new seed on every visit: the same work as a fixed one, only different numbers */
    let s = +new URLSearchParams(location.search).get('seed') || 1 + Math.floor(Math.random() * 2147483645); const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    layers = [];
    for (let l = 0; l < nl; l++) {
      const n = I[nl + l], L = { z: I[l] / 100, n, x: new Float32Array(n), y: new Float32Array(n), e: new Float64Array(n), g: new Uint8Array(n), k: new Float32Array(n), r: new Float32Array(n) };
      for (let i = 0; i < n; i++, m++) {
        x += I[o + m]; y += I[o + nm + m]; L.x[i] = x / 100; L.y[i] = y / 100; L.g[i] = G[m] & 3;
        if (G[m] & 4) { e += I[ei++]; L.e[i] = e / 1000; } else L.e[i] = NaN;
        L.k[i] = rnd() * 2 - 1; L.r[i] = rnd() * 2 - 1; R = Math.max(R, Math.hypot(L.x[i], L.y[i]));
      }
      L.rmax = 0; for (let i = 0; i < n; i++) L.rmax = Math.max(L.rmax, Math.hypot(L.x[i], L.y[i]));
      layers.push(L);
    }
    ZMAX = layers[layers.length - 1].z;
  }
  /* the muddler, as corrupt_gcode_v2.gh does it, at jitter j (0–1%):
     JITTER PTs  shuffles the order of a layer's moves; each keeps its own line, E included
     RANDOMIZE X, RANDOMIZE Y  add one random number to both X and Y of a move (up to the definition's 3mm at 1%)
     and then the beads it lays: E is absolute, so a reordered move extrudes only when its E is above the last one, as
     on the printer. Out: NS beads, six numbers each (from X, Y, to X, Y, Z, 1 for skin) */
  /* and the whole path, every move, travels included: where each ends (QX, QY, QZ), whether it lays a bead (QE),
     how many beads are down before it (QB), and when it ends, in seconds at the idle print's speed (QT) */
  let muddleMs = 0;
  let NS = 0, NP = 0, QX, QY, QZ, QB, QE, QT;
  /* the looks. Each bead is drawn in passes: [which beads (0 walls, 1 skin, 3 all), width and offset as parts of the
     bead's width, colour and alpha, depth step in its run, light each pixel once, tint by layer like the test plate].
     The nozzle takes the same tones in solid; in line it is an outline with a white fill */
  const STEEL = { shadow: '#4c4a47', body: '#77756f', top: '#9b9891', lit: 'rgba(255,255,255,.42)', thread: 'rgba(111,104,95,.55)' };
  const shaded = (skin, shadow, body, lit, la) => [[1, .9, 0, [skin, 1], 0], [0, 1, .18, [shadow, 1], 0], [0, .86, 0, [body, 1], 1], [0, .28, -.2, [lit, la], 2, true]];
  const LOOKS = {
    grey: { name: 'Grey PLA', passes: shaded('#7f786e', '#6f685f', '#9a9286', '#ffffff', .45), hair: ['#262422', .07], nozzle: STEEL },
    clay: { name: 'Clay', passes: shaded('#9c4a2f', '#7e3820', '#b4593a', '#ffe6d6', .38), hair: ['#262422', .07], nozzle: STEEL },
    oak: { name: 'Oak on birch', band: 'birch', ground: '#f1e9dc', passes: shaded('#b08549', '#93692f', '#c79a5b', '#fff7e8', .45), hair: ['#262422', .08], nozzle: STEEL },
    line: { name: 'Line drawing', depth: true, shadow: true,
      passes: [[3, 1, 0, ['#262422', 1], 0, false, false, ['#97928c', 1]], [3, .62, 0, ['#ffffff', 1], 1, false, false, ['#f2f0ec', 1]]], hair: ['#262422', .05],
      nozzle: { line: true, ink: '#262422' } },
    charcoal: { name: 'Charcoal', band: 'dark', ground: '#262422', passes: shaded('#b9ae9d', '#14120f', '#d9cfbf', '#ffffff', .5), hair: ['#f1e9dc', .06],
      nozzle: { shadow: '#151412', body: '#8d8a84', top: '#b5b1a9', lit: 'rgba(255,255,255,.35)', thread: 'rgba(30,28,26,.5)' } },
    plate: { name: 'Test plate', passes: [[3, 1, 0, ['#ffffff', 1], 0], [3, .7, 0, ['#262422', 1], 1, false, true]], hair: ['#262422', .05],
      nozzle: { body: '#262422', top: '#5f5a52', thread: 'rgba(255,255,255,.35)' } },
  };
  const qs = new URLSearchParams(location.search);
  let LOOK = LOOKS[stage.dataset.look] || LOOKS.grey;
  if (stage.dataset.switch !== '0') try { const k = qs.get('look') || localStorage.getItem('muddler-look'); if (LOOKS[k]) LOOK = LOOKS[k]; } catch (e) {}
  const SPEED = 20;   /* mm a second: half his first layer's F2400 */
  function muddle(j) {
    const t0 = performance.now();
    const a = XY_MM * j / MAXJ; let total = 0; for (const L of layers) total += L.n;
    if (!segs || segs.length < total * 6) segs = new Float32Array(total * 6);
    if (!QX || QX.length < total) { QX = new Float32Array(total); QY = new Float32Array(total); QZ = new Float32Array(total); QB = new Int32Array(total); QE = new Uint8Array(total); QT = new Float64Array(total); }
    let px = NaN, py = 0, le = 0, o = 0, p = 0;
    for (const L of layers) {
      /* the order is kept from the last muddle and re-sorted from there: a small change of jitter moves each line only a
         few places, so an insertion sort from the last order is nearly free, where sorting afresh is not */
      const n = L.n;
      if (!L.idx) { L.idx = new Uint32Array(n); L.key = new Float64Array(n); for (let i = 0; i < n; i++) L.idx[i] = i; }
      const idx = L.idx, key = L.key, jn = j * n;
      for (let i = 0; i < n; i++) key[i] = i + L.k[i] * jn;
      for (let t = 1; t < n; t++) {
        const v = idx[t], kv = key[v]; let u = t - 1;
        while (u >= 0 && key[idx[u]] > kv) { idx[u + 1] = idx[u]; u--; }
        idx[u + 1] = v;
      }
      for (let t = 0; t < n; t++) {
        const i = idx[t], d = Math.round(L.r[i] * a * 1000) / 1000, x = L.x[i] + d, y = L.y[i] + d, e = L.e[i];
        const ext = L.g[i] >= 1 && e > le && px === px;
        QE[p] = ext ? 1 : 0; QB[p] = o / 6;   /* the beads laid before this move */
        if (ext) { segs[o] = px; segs[o + 1] = py; segs[o + 2] = x; segs[o + 3] = y; segs[o + 4] = L.z; segs[o + 5] = L.g[i] === 3 ? 1 : 0; o += 6; }
        /* the time each move ends at: printing at SPEED, travelling three times as fast (his F7200 to F2400) */
        QT[p] = p ? QT[p - 1] + Math.hypot(x - QX[p - 1], y - QY[p - 1]) / (ext ? SPEED : SPEED * 3) : 0;
        QX[p] = x; QY[p] = y; QZ[p] = L.z; p++;
        if (e === e) le = e;
        px = x; py = y;
      }
    }
    NS = o / 6; NP = p;
    muddleMs = performance.now() - t0;
  }
  /* the GPU painter: every bead is a capsule (a quad with a half disc at each end, or square ends while the jitter is
     moving), drawn once per pass: skin flat, then the walls' shadow, body, and lit stripe. The 2D version paints in
     runs of 120 beads so each run's shadow falls over the beads before it; here the depth buffer does the same, each
     run a step nearer than the last */
  const RUN = 120;
  let gp = null;
  function glInit() {
    const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(o); return o; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, `#version 300 es
      in vec4 tpl; in vec4 ab; in vec2 zs; out float vz, vd;
      uniform vec2 view; uniform vec4 proj; uniform float wid, dy, capS, lvl, levels, mode, zmax, rr, depth;
      void main() {
        bool skin = zs.y > .5;
        vz = zs.x / zmax;
        if ((mode == 0. && skin) || (mode == 1. && !skin)) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec2 A = vec2(proj.x + ab.x * proj.z, proj.y - zs.x * proj.z + ab.y * proj.z * proj.w);
        vec2 B = vec2(proj.x + ab.z * proj.z, proj.y - zs.x * proj.z + ab.w * proj.z * proj.w);
        vec2 d = B - A; float L = length(d); vec2 u = L > 1e-4 ? d / L : vec2(1., 0.), n = vec2(-u.y, u.x);
        vd = clamp((mix(ab.y, ab.w, tpl.x) + rr) / (2. * rr), 0., 1.);   /* 0 at the back of the bowl, 1 at the front */
        float wd = depth > .5 ? wid * mix(.76, 1.08, vd) : wid;            /* nearer beads drawn heavier */
        vec2 q = mix(A, B, tpl.x) + (u * tpl.y + n * tpl.z) * wd * .5 * (tpl.w > .5 ? capS : 1.);
        q.y += dy;
        float level = floor(float(gl_InstanceID) / ${RUN}.) * 3. + lvl;
        gl_Position = vec4(q.x / view.x * 2. - 1., 1. - q.y / view.y * 2., 1. - 2. * (level + 1.) / (levels + 2.), 1.);
      }`));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float; uniform vec4 col, back, ground; uniform float plate, depth; in float vz, vd; out vec4 o;
      void main() {   /* depth: from the back colour at the far side to the colour at the front.
                         plate: the test plate's laser power by row, bottom third full, then 80%, then 55% */
        vec4 c = depth > .5 ? mix(back, col, smoothstep(0., 1., vd)) : col;
        if (plate > .5) { float pw = vz < .3334 ? 1. : vz < .6667 ? .8 : .55; o = vec4(mix(ground.rgb, c.rgb, pw), 1.); }
        else o = c;
      }`));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw gl.getProgramInfoLog(p);
    gl.useProgram(p);
    /* the capsule: two triangles along the bead, and a fan of eight at each end (t along, x along, y across, cap) */
    const v = [0, 0, -1, 0, 1, 0, -1, 0, 1, 0, 1, 0, 0, 0, -1, 0, 1, 0, 1, 0, 0, 0, 1, 0];
    for (const [t, a0] of [[0, Math.PI / 2], [1, -Math.PI / 2]]) for (let k = 0; k < 8; k++) {
      const a = a0 + k * Math.PI / 8, b = a + Math.PI / 8;
      v.push(t, 0, 0, 1, t, Math.cos(a), Math.sin(a), 1, t, Math.cos(b), Math.sin(b), 1);
    }
    v.push(0, 0, 0, 0, 1, 0, 0, 0);   /* and a plain line, for the hairline toolpath */
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const tb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    const L = (n) => gl.getAttribLocation(p, n), U = {}; for (const n of ['view', 'proj', 'wid', 'dy', 'capS', 'lvl', 'levels', 'mode', 'col', 'ground', 'plate', 'zmax', 'back', 'rr', 'depth']) U[n] = gl.getUniformLocation(p, n);
    gl.enableVertexAttribArray(L('tpl')); gl.vertexAttribPointer(L('tpl'), 4, gl.FLOAT, false, 16, 0);
    const ib = gl.createBuffer();
    gl.enableVertexAttribArray(L('ab')); gl.vertexAttribDivisor(L('ab'), 1);
    gl.enableVertexAttribArray(L('zs')); gl.vertexAttribDivisor(L('zs'), 1);
    gp = { U, ib, ab: L('ab'), zs: L('zs'), caps: 6 + 48, line: (6 + 48) };
  }
  function glUpload() { gl.bindBuffer(gl.ARRAY_BUFFER, gp.ib); gl.bufferData(gl.ARRAY_BUFFER, segs.subarray(0, NS * 6), gl.DYNAMIC_DRAW); glFrom(0); }
  function glFrom(k) {   /* the instances start at bead k */
    gl.bindBuffer(gl.ARRAY_BUFFER, gp.ib);
    gl.vertexAttribPointer(gp.ab, 4, gl.FLOAT, false, 24, k * 24); gl.vertexAttribPointer(gp.zs, 2, gl.FLOAT, false, 24, k * 24 + 16);
  }
  const rgb = (h, a) => { const n = parseInt(h.slice(1), 16); a = a == null ? 1 : a; return [(n >> 16 & 255) / 255 * a, (n >> 8 & 255) / 255 * a, (n & 255) / 255 * a, a]; };
  /* the print up to bead k, and the hairline toolpath from bead h to the end */
  function glDraw(k, cap, h) {
    const U = gp.U, w = Math.max(1.6, EXW * sc);
    gl.viewport(0, 0, c0.width, c0.height); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clearStencil(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.uniform2f(U.view, W, H); gl.uniform4f(U.proj, cx, base, sc, SQ); gl.uniform1f(U.levels, Math.ceil(NS / RUN) * 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST);
    gl.uniform1f(U.capS, cap === 'butt' ? 0 : 1);
    const pass = (mode, wid, dy, col, lvl, fn, back) => {
      gl.depthFunc(fn); gl.uniform1f(U.mode, mode); gl.uniform1f(U.wid, wid); gl.uniform1f(U.dy, dy); gl.uniform4f(U.col, ...col); gl.uniform4f(U.back, ...(back || col)); gl.uniform1f(U.lvl, lvl);
      if (k > 0) gl.drawArraysInstanced(gl.TRIANGLES, 0, gp.caps, k);
    };
    /* first the toolpath still to come, a faint hairline under the print (where lines cross they build up, as the
       2D canvas's hairlines do); the beads are then laid over it */
    if (h < NS) {
      gl.disable(gl.DEPTH_TEST);
      gl.uniform1f(U.mode, 2); gl.uniform1f(U.wid, 0); gl.uniform1f(U.dy, 0);
      gl.uniform1f(U.plate, 0); gl.uniform4f(U.col, ...rgb(LOOK.hair[0], LOOK.hair[1] * Math.min(1, .45 * dpr)));
      glFrom(h); gl.drawArraysInstanced(gl.LINES, gp.line, 2, NS - h); glFrom(0);
      gl.enable(gl.DEPTH_TEST);
    }
    /* skin quietly: one flat stroke, a shade darker; walls in full: shadow, body, lit top */
    gl.uniform1f(U.zmax, ZMAX); gl.uniform4f(U.ground, ...rgb(LOOK.ground || '#ffffff'));
    gl.uniform1f(U.rr, R); gl.uniform1f(U.depth, LOOK.depth ? 1 : 0);
    for (const [mode, wf, df, col, lvl, less, plate, back] of LOOK.passes) { gl.uniform1f(U.plate, plate ? 1 : 0); pass(mode, w * wf, w * df, rgb(col[0], col[1]), lvl, less ? gl.LESS : gl.LEQUAL, back && rgb(back[0], back[1])); }
    gl.uniform1f(U.depth, 0);
  }
  let cx, base, sc; const SQ = .225;  /* a shallow view, close to straight on from the front */
  const TOPMM = 5.5;   /* on a phone: the room kept above the piece, in the piece's millimetres (16 until 19 December 2026; Yarden halved the gap under the header, twice) */
  const VH0 = innerHeight;   /* the screen's height as the page opened: the address bar sliding away must not resize the piece */
  function size() {
    /* on a wide screen the stage runs on below the band, behind the first section: the bowl's foot comes down to where
       that section starts, and its shadow falls behind the first pictures */
    const big = !MOBILE && innerWidth >= 900 && layers, next = band.nextElementSibling, mark1 = next && (next.querySelector('.tape') || next);
    let gap = 0, lift = 0;
    if (big && mark1) {
      gap = Math.max(0, mark1.getBoundingClientRect().top - band.getBoundingClientRect().bottom - 28);
      stage.style.bottom = -Math.round(gap + innerWidth * .5 * SQ + 24) + 'px';   /* the gap, and room for the shadow */
      lift = Math.round(band.getBoundingClientRect().top + scrollY); stage.style.top = -lift + 'px';   /* and up behind the header, for the nozzle over the rim */
    } else { stage.style.bottom = ''; stage.style.top = ''; lift = 0; }
    let b = stage.getBoundingClientRect();
    if (MOBILE && layers) {   /* on the phone: the bowl across the whole width, centred, and the stage exactly as tall as it needs, with room above for the nozzle */
      /* the piece fills the first screen: as tall as the screen under the header, or as wide as the screen if that comes first */
      const t0 = ZMAX + 2 * (R + XY_MM) * SQ, room = Math.max(320, VH0 - Math.round(band.getBoundingClientRect().top + scrollY)), s0 = Math.min(b.width * .98 / (2 * (R + XY_MM)), room / (t0 + TOPMM));
      stage.style.height = Math.round((t0 + TOPMM) * s0) + 'px'; b = stage.getBoundingClientRect();
    }
    dpr = Math.min(devicePixelRatio || 1, MOBILE ? 1.75 : 2); W = b.width; H = b.height;   /* phones: a quarter fewer pixels; the recording showed the full bowl dropping to 40fps at 2 */
    for (const c of [c0, c1, c2]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    for (const g of [g0, g1, g2]) if (g) g.setTransform(dpr, 0, 0, dpr, 0, 0);
    hatch = null;
    /* as large as the band allows, across the whole width; the intro panel sits over it */
    const wide = 2 * (R + XY_MM), tall = ZMAX + 2 * (R + XY_MM) * SQ, narrow = W < 900 && !MOBILE;
    /* on the phone the bowl keeps clear of the print gauge along the right edge */
    sc = MOBILE ? Math.min(W * .98 / wide, H / (tall + TOPMM)) : Math.min(W * .97 / wide, H * (narrow ? .6 : .95) / tall); cx = W / 2;
    base = (MOBILE ? H - tall * sc - 2 * sc : narrow ? 40 : (H - tall * sc) / 2) + ZMAX * sc + (R + XY_MM) * SQ * sc;
    if (big && mark1) {   /* as wide as the window, or as tall as the room from under the header to the first section */
      let low = 0; for (const L of layers) low = Math.max(low, L.rmax * SQ - L.z);   /* the lowest point drawn, below the bed line */
      /* the bowl hangs from the top: its rim just under the header, as wide as the window (or as tall as the room down to the first section) */
      const bottom = band.getBoundingClientRect().height + gap, up = ZMAX + (R + XY_MM) * SQ, top = 20;
      sc = Math.min(W * .99 / wide, (bottom - top) / (up + low)); base = lift + top + up * sc;
      /* and it grows, past the window's sides if need be, until its shadow reaches 70px into the first pictures */
      const pics = next.querySelector('.doors, ul, img');
      if (pics) {
        const reach = pics.getBoundingClientRect().top - band.getBoundingClientRect().top + 70, sh = .92 * R * SQ;
        sc = Math.max(sc, (reach - top) / (up + sh)); base = lift + top + up * sc;
      }
    }
    if (MOBILE) placeGauge();
  }
  const P = (x, y, z) => [cx + x * sc, base - z * sc + y * sc * SQ];
  function strokeSegs(g, a, b, width, colour, dy, only) {   /* only: 'wall' or 'skin' to draw just those moves */
    g.beginPath();
    for (let i = a; i < b; i++) {
      const o = i * 6; if (only && (segs[o + 5] === 1) !== (only === 'skin')) continue;
      const p = P(segs[o], segs[o + 1], segs[o + 4]), q = P(segs[o + 2], segs[o + 3], segs[o + 4]); g.moveTo(p[0], p[1] + dy); g.lineTo(q[0], q[1] + dy);
    }
    g.strokeStyle = colour; g.lineWidth = width; g.stroke();
  }
  /* the 2D painter. One bead of plastic: shadowed underside, body, lit top */
  /* in short runs, so each run's shadow falls over the beads laid before it and the lines stay distinct */
  function bead(g, a, b, cap) {
    if (b <= a) return;
    const w = Math.max(1.6, EXW * sc); g.lineCap = cap || 'round'; g.lineJoin = 'round';
    for (let i = a; i < b; i += RUN) {
      const e = Math.min(b, i + RUN);
      /* skin quietly: one flat stroke, a shade darker; walls in full: shadow, body, lit top */
      strokeSegs(g, i, e, w * .9, '#7f786e', 0, 'skin');
      strokeSegs(g, i, e, w, '#6f685f', w * .18, 'wall');
      strokeSegs(g, i, e, w * .86, '#9a9286', 0, 'wall');
      strokeSegs(g, i, e, w * .28, 'rgba(255,255,255,.45)', -w * .2, 'wall');
    }
  }
  /* the jittered toolpath over everything, as a faint hairline */
  function toolpath(k) { g2.clearRect(0, 0, W, H); g2.lineCap = 'butt'; strokeSegs(g2, k || 0, NS, .45, 'rgba(' + INK + ',.07)', 0); }
  const pct = (j) => (j * 100).toFixed(LOGJ && j > 0 && j < .001 ? 3 : 2) + '%';
  const xy = (m) => 'X' + (111.5 + m.x).toFixed(3) + ' Y' + (111.5 + m.y).toFixed(3);
  /* the nozzle, drawn the way the beads are drawn: no outlines, the same three tones (a shadow offset below, the body,
     a lit stripe on top), in the same projection and shallow view. Only the nozzle: a cone to the nozzle's tip, a hex
     collar, and the threaded barrel above it, at 90% of life size */
  let T = LOOK.nozzle;
  function nozzle(q, live) {
    /* snap the nozzle to whole device pixels: it glides by fractions of a pixel, and its fine outline and hatch would
       otherwise land on different sub-pixel positions each frame and shimmer */
    q = [Math.round(q[0] * dpr) / dpr, Math.round(q[1] * dpr) / dpr];
    const g = g1, s = sc * .9, X = (x) => q[0] + x * s, Y = (z, y) => q[1] - z * s + (y || 0) * s * SQ, sh = Math.max(1, EXW * sc * .18);
    /* a solid of revolution from a profile of [radius, z] pairs, bottom up: its silhouette, then its top face */
    function outline(prof, dy) {   /* the silhouette's path only */
      g.beginPath();
      g.moveTo(X(-prof[0][0]), Y(prof[0][1]) + dy);
      g.ellipse(X(0), Y(prof[0][1]) + dy, prof[0][0] * s, prof[0][0] * s * SQ, 0, Math.PI, 0, true);   /* front of the bottom rim */
      for (const [r, z] of prof) g.lineTo(X(r), Y(z) + dy);
      const [rt, zt] = prof[prof.length - 1];
      g.ellipse(X(0), Y(zt) + dy, rt * s, rt * s * SQ, 0, 0, Math.PI, true);                        /* back of the top rim */
      for (const [r, z] of prof.slice().reverse()) g.lineTo(X(-r), Y(z) + dy);
      g.closePath();
    }
    /* in the line look the nozzle is drawn like the print and the bed: a fine ink outline, and its shade as the
       test plate's 45-degree hatch, in two steps that get denser towards the dark side, as the bed's shadow is drawn */
    const LW = 1;
    function hatch(prof) {
      const z0 = prof[0][1], z1 = prof[prof.length - 1][1], rmax = Math.max(...prof.map((p) => p[0]));
      g.save(); outline(prof, 0); g.clip();
      g.strokeStyle = 'rgba(38,36,34,.55)'; g.lineWidth = .7;
      for (const [a, b, step] of [[.2, .6, 4.5], [.6, 1.05, 2.2]]) {   /* lighter band, then the dark edge */
        const xa = X(rmax * a), xb = X(rmax * b), ya = Y(z1) - 4, yb = Y(z0) + rmax * s * SQ + 4;
        g.save(); g.beginPath(); g.rect(xa, ya, xb - xa, yb - ya); g.clip();
        for (let x = xa - (yb - ya); x < xb; x += step) { g.beginPath(); g.moveTo(x, yb); g.lineTo(x + (yb - ya), ya); g.stroke(); }
        g.restore();
      }
      g.restore();
    }
    function solid(prof, dy, fill) {
      outline(prof, dy);
      g.fillStyle = T.line ? '#ffffff' : fill; g.fill();
      if (T.line) { hatch(prof); outline(prof, dy); g.strokeStyle = T.ink; g.lineWidth = LW; g.lineJoin = 'round'; g.stroke(); }
    }
    function top(r, z, dy, fill) { g.beginPath(); g.ellipse(X(0), Y(z) + dy, r * s, r * s * SQ, 0, 0, 7); g.fillStyle = T.line ? '#ffffff' : fill; g.fill(); if (T.line) { g.strokeStyle = T.ink; g.lineWidth = LW; g.stroke(); } }
    function lit(prof) {   /* the lit stripe: a narrow band down the upper-left of each part, as on the beads */
      if (!T.lit) return;
      g.beginPath();
      for (const [r, z] of prof) g.lineTo(X(-r * .55), Y(z));
      for (const [r, z] of prof.slice().reverse()) g.lineTo(X(-r * .3), Y(z));
      g.closePath(); g.fillStyle = T.lit; g.fill();
    }
    /* the line look: the nozzle only, drawn as a line drawing from a real one. Its profile comes from an open
       FreeCAD model of the common E3D V6-style nozzle (github.com/jvegaf/hotend): a cone to a 0.5mm flat, a 7mm hex,
       and the threaded M6 shank above it. Heights in mm from the nozzle's tip. One light from the upper left: the left of each part bare, then a
       light and a dense 45-degree hatch, as on the test plate and the bed's shadow */
    function drawn() {
      const INKC = T.ink, HEAVY = 1.1, FINE = .6;
      const hatchIn = (path, x0, x1, ya, yb, step) => {
        g.save(); path(); g.clip(); g.beginPath(); g.rect(x0, ya, x1 - x0, yb - ya); g.clip();
        g.strokeStyle = INKC; g.globalAlpha = .55; g.lineWidth = .55; g.beginPath();
        for (let x = x0 - (yb - ya); x < x1; x += step) { g.moveTo(x, yb); g.lineTo(x + (yb - ya), ya); }
        g.stroke(); g.restore();
      };
      /* a turned part from z0 to z1 at radius r: white, two hatch bands, outline, and its top face */
      const cyl = (r0, r1, z0, z1, top) => {
        const prof = [[r0, z0], [r1, z1]], R = Math.max(r0, r1), path = () => outline(prof, 0);
        const ya = Y(z1) - R * s * SQ - 2, yb = Y(z0) + R * s * SQ + 2;
        path(); g.fillStyle = '#ffffff'; g.fill();
        hatchIn(path, X(-R * .3), X(R * .35), ya, yb, 4);
        hatchIn(path, X(R * .35), X(R * 1.01), ya, yb, 2);
        path(); g.strokeStyle = INKC; g.lineWidth = HEAVY; g.lineJoin = 'round'; g.stroke();
        if (top) { g.beginPath(); g.ellipse(X(0), Y(z1), r1 * s, r1 * s * SQ, 0, 0, 7); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = FINE; g.stroke(); }
      };
      /* a box from (x0, y0, z0) to (x1, y1, z1); y is towards the viewer. Its top, then its front face */
      const P3 = (x, y, z) => [X(x), Y(z) + y * s * SQ];
      const box = (x0, x1, y0, y1, z0, z1) => {
        const poly = (pts) => () => { g.beginPath(); pts.forEach((p, k) => g[k ? 'lineTo' : 'moveTo'](...p)); g.closePath(); };
        const topf = poly([P3(x0, y0, z1), P3(x1, y0, z1), P3(x1, y1, z1), P3(x0, y1, z1)]);
        const front = poly([P3(x0, y1, z0), P3(x1, y1, z0), P3(x1, y1, z1), P3(x0, y1, z1)]);
        topf(); g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = INKC; g.lineWidth = FINE; g.stroke();
        front(); g.fill(); hatchIn(front, X(x0), X(x1), Y(z1) + y1 * s * SQ - 2, Y(z0) + y1 * s * SQ + 2, 4);
        front(); g.lineWidth = FINE; g.stroke();
        g.beginPath(); [P3(x0, y1, z1), P3(x0, y1, z0), P3(x1, y1, z0), P3(x1, y1, z1), P3(x1, y0, z1), P3(x0, y0, z1), P3(x0, y1, z1)].forEach((p, k) => g[k ? 'lineTo' : 'moveTo'](...p));
        g.lineWidth = HEAVY; g.stroke();
      };
      g.save(); g.lineCap = 'round';
      /* the nozzle: a 7mm hex, three faces showing (bare, light, dense), then the cone */
      const HR = 4.04, h0 = 2.23, h1 = 5.19, H6 = (k, z) => [X(HR * Math.cos(k * Math.PI / 3)), Y(z) + HR * Math.sin(k * Math.PI / 3) * s * SQ];
      cyl(.25, 2.54, 0, h0, false);   /* the cone first: the hex hides its upper rim */
      for (const [k, step] of [[2, 0], [1, 4], [0, 2]]) {
        const f = () => { g.beginPath(); g.moveTo(...H6(k, h0)); g.lineTo(...H6(k + 1, h0)); g.lineTo(...H6(k + 1, h1)); g.lineTo(...H6(k, h1)); g.closePath(); };
        f(); g.fillStyle = '#ffffff'; g.fill(); if (step) hatchIn(f, X(-HR), X(HR), Y(h1) - 2, Y(h0) + HR * s * SQ + 2, step);
        f(); g.strokeStyle = INKC; g.lineWidth = FINE; g.stroke();
      }
      g.beginPath(); g.moveTo(...H6(3, h1)); g.lineTo(...H6(3, h0)); g.lineTo(...H6(2, h0)); g.lineTo(...H6(1, h0)); g.lineTo(...H6(0, h0)); g.lineTo(...H6(0, h1));
      g.lineWidth = HEAVY; g.stroke();
      g.beginPath(); for (let k = 0; k < 6; k++) g[k ? 'lineTo' : 'moveTo'](...H6(k, h1)); g.closePath();   /* the hex's top face */
      g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = INKC; g.lineWidth = FINE; g.stroke();
      /* the nozzle's threaded shank (M6, 5.8mm long above the hex): white, hatched, and its thread as fine crests */
      cyl(2.9, 2.9, 5.19, 11.0, true);
      g.save(); outline([[2.9, 5.19], [2.9, 11.0]], 0); g.clip(); g.strokeStyle = INKC; g.lineWidth = .55; g.globalAlpha = .75;
      for (let z = 5.6; z < 10.9; z += 1) { g.beginPath(); g.ellipse(X(0), Y(z + .25), 2.9 * s, 2.9 * s * SQ, -.06, .12 * Math.PI, .88 * Math.PI); g.stroke(); }
      g.restore();
      if (live) { g.beginPath(); g.arc(X(0), Y(0), Math.max(2, .22 * s), 0, 7); g.fillStyle = '#E5322B'; g.fill(); }
      g.restore();
    }
    const cone = [[NOZZLE / 2, 0], [2.8, 3.2]], hex = [[4.2, 3.2], [4.2, 6.2]], barrel = [[2.6, 6.2], [2.6, 15]];
    if (T.line) { drawn(); return; }
    g.save();
    T = LOOK.nozzle;
    if (T.shadow) for (const p of [cone, hex, barrel]) solid(p, sh, T.shadow);   /* shadow, offset below */
    solid(cone, 0, T.body); lit(cone);
    solid(hex, 0, T.body); lit(hex); top(4.2, 6.2, 0, T.top);
    solid(barrel, 0, T.body); lit(barrel); top(2.6, 15, 0, T.top);
    if (T.line) {   /* the collar's hex facets: two edges on the near side */
      g.strokeStyle = T.ink; g.lineWidth = LW * .8;
      for (const f of [-.5, .5]) { g.beginPath(); g.moveTo(X(4.2 * f), Y(3.2) + 4.2 * .87 * s * SQ); g.lineTo(X(4.2 * f), Y(6.2) + 4.2 * .87 * s * SQ); g.stroke(); }
    }
    /* the barrel's threads: a few rings, lit in the solid looks, fine ink hairlines in the line look */
    g.strokeStyle = T.line ? 'rgba(38,36,34,.6)' : T.thread; g.lineWidth = T.line ? .7 : 1;
    for (let z = 8; z < 14.5; z += 1.1) { g.beginPath(); g.ellipse(X(0), Y(z), 2.6 * s, 2.6 * s * SQ, 0, 0, Math.PI); g.stroke(); }
    if (live) { g.beginPath(); g.arc(X(0), Y(0), Math.max(2, .22 * s), 0, 7); g.fillStyle = '#E5322B'; g.fill(); }   /* the hot tip, while printing */
    g.restore();
  }
  /* draw the print up to move k. Forward only adds beads. Going back restores the nearest saved snapshot below k (one
     every eighth of the print, kept while the jitter stays the same) and draws on from there */
  let cps = [];
  const CPN = 8;
  function snapshot(i) { const c = document.createElement('canvas'); c.width = c0.width; c.height = c0.height; c.getContext('2d').drawImage(c0, 0, 0); cps[i] = c; }
  /* the nozzle at a point along the whole path, travels included: q is a move number, and can fall part-way along
     a move. The beads before that move are laid; if the move lays one, it is laid up to the nozzle */
  function show(q) {
    q = Math.max(0, Math.min(NP - 1, q));
    const i = Math.min(NP - 1, Math.floor(q) + 1), f = q >= NP - 1 ? 1 : q - Math.floor(q), a = i - 1;
    const nx = QX[a] + (QX[i] - QX[a]) * f, ny = QY[a] + (QY[i] - QY[a]) * f, nz = QZ[a] + (QZ[i] - QZ[a]) * f;
    const k = QB[i] + (QE[i] && f >= 1 ? 1 : 0), part = QE[i] && f > 0 && f < 1, o = QB[i] * 6;
    if (gl) {
      if (part) {   /* the bead in progress, cut short at the nozzle for this one frame */
        gl.bindBuffer(gl.ARRAY_BUFFER, gp.ib); gl.bufferSubData(gl.ARRAY_BUFFER, (o + 2) * 4, new Float32Array([nx, ny]));
        glDraw(k + 1, 'round', k + 1);
        gl.bufferSubData(gl.ARRAY_BUFFER, (o + 2) * 4, segs.subarray(o + 2, o + 4));
      } else glDraw(k, 'round', k);
    } else paint2d(k);
    if (gl) bedShadow(k ? QZ[a] : 0);
    g1.clearRect(0, 0, W, H);
    if (q > 0 && q < NP - 1) {
      nozzle(P(nx, ny, nz), QE[i] === 1);   /* the hot tip shows while it extrudes */
      ro.innerHTML = (QE[i] ? '<b class="on">G1</b>' : '<b>G0</b>') + ' · <span style="white-space:nowrap">layer ' + Math.round(nz / layers[0].z) + ' of ' + layers.length + '</span> · <span style="white-space:nowrap">move ' + i.toLocaleString('en') + ' of ' + NP.toLocaleString('en') + '</span>';   /* each item in one piece: the line breaks only at the dots */
    } else ro.innerHTML = q ? '<b>Printed</b> · ' + layers.length + ' layers, ' + NP.toLocaleString('en') + (MOBILE ? ' moves' : ' moves, ' + NS.toLocaleString('en') + ' of them laying plastic') : '<b>Ready</b> · move the mouse across to print';
  }
  const go = () => show(at * (NP - 1));
  /* the bowl's shadow on the bed, in the test plate's 45° hatch: light from the upper left, so it falls to the right
     and forward of the foot, and grows with the widest layer printed so far */
  let hatch = null;
  function bedShadow(z) {
    g2.clearRect(0, 0, W, H);
    if (!LOOK.shadow || z <= 0) return;
    let r = 0; for (const L of layers) { if (L.z > z + 1e-6) break; r = Math.max(r, L.rmax); }
    if (!hatch) {
      const c = document.createElement('canvas'), n = Math.round(6 * dpr); c.width = c.height = n;
      const h = c.getContext('2d'); h.strokeStyle = 'rgba(38,36,34,.3)'; h.lineWidth = Math.max(1, .9 * dpr);
      h.beginPath(); for (const o of [-n, 0, n]) { h.moveTo(o, n); h.lineTo(o + n, 0); } h.stroke();
      hatch = g2.createPattern(c, 'repeat'); hatch.setTransform(new DOMMatrix().scale(1 / dpr));
    }
    const c0p = P(r * .1, r * .14, 0), rx = r * .78 * sc, ry = r * .78 * sc * SQ;
    g2.save(); g2.beginPath(); g2.ellipse(c0p[0], c0p[1], rx, ry, 0, 0, 7);
    g2.fillStyle = hatch; g2.fill();
    g2.restore();   /* no outline: a shadow has no edge drawn round it */
  }
  function paint2d(k) {
    if (done < 0) { g0.clearRect(0, 0, W, H); done = 0; }
    toolpath(k);
    const step = Math.ceil(NS / CPN);
    if (k < done) {
      let i = Math.floor(k / step); while (i > 0 && !cps[i]) i--;
      g0.save(); g0.setTransform(1, 0, 0, 1, 0, 0); g0.clearRect(0, 0, c0.width, c0.height); if (i > 0) g0.drawImage(cps[i], 0, 0); g0.restore();
      done = i > 0 ? i * step : 0;
    }
    while (done < k) {
      const next = Math.min(k, (Math.floor(done / step) + 1) * step);
      bead(g0, done, next); done = next;
      if (done % step === 0 && done < NS && !cps[done / step]) snapshot(done / step);
    }
  }
  function gauge(j) { hout.textContent = pct(j); hmark.style.left = toF(j) * 100 + '%'; }
  /* the jitter gauge starts level with the top of the intro panel, and ends level with its bottom */
  function placeGauge() {
    if (MOBILE) {   /* on the phone, down the first screen: the tilt tip and the print gauge from the top of the piece, the jitter gauge and the
                       readout over its lower part, and the intro's panel over its foot */
      if (!layers || !sc) return;
      const gg = mark.closest('.gauge'), top = Math.max(8, Math.round(base - ZMAX * sc - (R + XY_MM) * SQ * sc)), h1 = intro.querySelector('h1'),
        /* the intro's panel starts high enough for the first line of its heading to show on the first screen, whatever the phone */
        need = h1 ? (h1.getBoundingClientRect().top - intro.getBoundingClientRect().top) + (parseFloat(getComputedStyle(h1).lineHeight) || 48) * 1.2 + 6 : 0,
        it = Math.round(Math.min(H * .8, H - need)), hg = it - 60, rt = hg;   /* no status line on a phone (Yarden, 19 December 2026): the ? stands straight above the jitter gauge */
      band.style.setProperty('--intro-top', it + 'px'); band.style.setProperty('--ro-top', rt + 'px'); band.style.setProperty('--hg-top', hg + 'px');
      /* the tilt tip stands beside the neck of the piece: centred on its narrowest layer above the lower third (Yarden, 19 December 2026) */
      let nz = ZMAX, nr = Infinity; for (const L of layers) if (L.z > ZMAX * .33 && L.rmax < nr) { nr = L.rmax; nz = L.z; }
      const tb = stage.querySelector('.tiltbar'), th = tb ? tb.offsetHeight : 0;
      band.style.setProperty('--piece-top', Math.round(Math.max(top, Math.min(rt - 54 - th, base - nz * sc + Math.min(th / 2, .087 * ZMAX * sc) - th))) + 'px');   /* on a small phone the tip is tall beside a smaller vase: it reaches no further below the neck than it does on the Pixel, in proportion */
      band.style.setProperty('--tip-w', Math.round(Math.max(76, Math.min(104, cx - (R + XY_MM) * sc - 12 - 8))) + 'px');   /* a narrow column, clear of the piece */
      gg.style.top = top + 'px'; gg.style.bottom = (band.getBoundingClientRect().height - (rt - 10)) + 'px';
      trim(); return;
    }
    const b = band.getBoundingClientRect(), p = intro.getBoundingClientRect(), gg = mark.closest('.gauge');
    gg.style.top = (p.top - b.top) + 'px'; gg.style.bottom = (b.bottom - p.bottom) + 'px';
    trim();
  }
  /* wide screens: cut each gauge's frosted panel to a strip behind its scale and a tab behind each label, and draw the hairline round that shape */
  function trim() {
    if (innerWidth < 900 && !MOBILE) return;
    const cut = (g, pts) => {
      const b = band.getBoundingClientRect(), r = g.getBoundingClientRect();
      g.style.clipPath = 'polygon(' + pts.map((q) => q[0].toFixed(1) + 'px ' + q[1].toFixed(1) + 'px').join(',') + ')';
      let e = g.edge; if (!e) { e = g.edge = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); e.setAttribute('class', 'frost-edge'); e.setAttribute('aria-hidden', 'true'); e.innerHTML = '<polygon/>'; band.insertBefore(e, g); }
      e.style.left = (r.left - b.left) + 'px'; e.style.top = (r.top - b.top) + 'px'; e.setAttribute('width', r.width); e.setAttribute('height', r.height);
      e.firstChild.setAttribute('points', pts.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' '));
    };
    const box = (el, g) => { const a = el.getBoundingClientRect(), r = g.getBoundingClientRect(); return { l: a.left - r.left, r: a.right - r.left, t: a.top - r.top, b: a.bottom - r.top }; };
    {   /* the print gauge: the strip down its right side, tabs to the left at the top, halfway, and the bottom */
      const g = mark.closest('.gauge'), r = g.getBoundingClientRect(), W = r.width, H = r.height, sp = [...g.querySelectorAll('.rule span')].map((x) => box(x, g));
      const cap = box(g.querySelector('.cap'), g), o = box(out, g), x0 = box(g.querySelector('.rule'), g).l - 12;
      const t1 = Math.min(cap.l, sp[0].l) - 5, t3 = Math.min(o.l, sp[2].l) - 5, t2 = sp[1].l - 5;
      cut(g, [[t1, 0], [W, 0], [W, H], [t3, H], [t3, sp[2].t - 4], [x0, sp[2].t - 4], [x0, sp[1].b + 4], [t2, sp[1].b + 4], [t2, sp[1].t - 4], [x0, sp[1].t - 4], [x0, sp[0].b + 4], [t1, sp[0].b + 4]]);
    }
    {   /* the jitter gauge: the strip along its scale, tabs below it at 0%, 0.5%, and 1% */
      const g = hmark.closest('.hgauge'), r = g.getBoundingClientRect(), W = r.width, sp = [...g.querySelectorAll('.rule span')].map((x) => box(x, g));
      const y = box(g.querySelector('.rule'), g).t, y0 = y - 10, y1 = y + 10, yb = sp[0].b + 3, pts = [[0, y0], [W, y0], [W, y1]];
      for (const q of sp.slice().reverse()) pts.push([q.r + 4, y1], [q.r + 4, yb], [q.l - 4, yb], [q.l - 4, y1]);
      pts.push([0, y1]); cut(g, pts);
    }
  }
  /* the intro panel ends where its longest line ends, not at its maximum width: measured from the laid-out lines
     (text and buttons), plus the panel's own right padding */
  function fitIntro() {
    if (MOBILE) return;
    intro.style.width = '';
    const r = intro.getBoundingClientRect(), pad = parseFloat(getComputedStyle(intro).paddingRight) || 0;
    let right = r.left, w = document.createTreeWalker(intro, NodeFilter.SHOW_TEXT), n, rg = document.createRange();
    while ((n = w.nextNode())) { if (!n.nodeValue.trim()) continue; rg.selectNodeContents(n); for (const q of rg.getClientRects()) right = Math.max(right, q.right); }
    for (const el of intro.querySelectorAll('.btn, img, svg')) right = Math.max(right, el.getBoundingClientRect().right);
    intro.style.width = Math.ceil(right - r.left + pad + 1) + 'px';
  }
  /* on a phone the three descriptors keep to two rows at most: their type steps down until they do (Yarden, 19 December 2026) */
  function fitRoles() {
    const r = intro.querySelector('.roles'); if (!MOBILE || !r) return;
    r.style.fontSize = '';
    let fs = parseFloat(getComputedStyle(r).fontSize);
    const rows = () => Math.round(r.getBoundingClientRect().height / (parseFloat(getComputedStyle(r).lineHeight) || fs * 1.4));
    while (rows() > 2 && fs > 9.5) { fs -= .25; r.style.fontSize = fs + 'px'; }
  }
  const layout = () => { fitIntro(); fitRoles(); placeGauge(); };
  layout(); addEventListener('resize', layout); if (document.fonts) document.fonts.ready.then(layout);
  /* a new jitter: the G-code is muddled again and the print redrawn in full to the same point */
  function setJitter(j) {
    jit = j; gauge(j);
    muddle(j); if (gl) glUpload(); else { cps = []; toolpath(); g0.clearRect(0, 0, W, H); done = 0; } go();
  }
  /* the mouse in the band: across, how far along the G-code the print is (measured over the bottom gauge: its left
     end the first move, its right end the last); up and down, the jitter (bottom 0%, top 1%, measured over the gauge's height). While the jitter changes,
     each frame re-muddles and draws the shaded print so far with the toolpath still to come; when the mouse rests or
     only moves across, the extruder, the overlay and the G-code list come back */
  let pend = 0, settle = 0, rough = false;
  function follow(e) {
    still = performance.now() + IDLE;
    if (MOBILE && e.pointerType !== 'mouse') return;   /* on the phone a finger scrolls the page; the tilt steers */
    if (!layers) return;   /* over the buttons too: the gauges follow the mouse everywhere in the band, and a click still goes to the button */
    const r = mark.parentElement.getBoundingClientRect(), h = hmark.parentElement.getBoundingClientRect();
    let f = (e.clientX - h.left) / h.width; f = f < .04 ? 0 : f > .96 ? 1 : (f - .04) / .92;   /* the jitter gauge's ends snap to exactly 0% and 1% */
    drive((r.bottom - e.clientY) / r.height, toJ(f));
  }
  /* set the print's progress (0–1) and the jitter (0–MAXJ), from the mouse or anything else */
  function drive(a, j, now) {   /* now: draw at once (a controller that runs every frame itself) */
    still = performance.now() + IDLE;
    if (!layers) return;
    at = Math.max(0, Math.min(1, a)); hgauge(at); j = Math.max(0, Math.min(MAXJ, j));
    cancelAnimationFrame(raf); cancelAnimationFrame(pend);
    if (gl) {   /* on the graphics card a full frame is cheap: every move re-muddles if it must and draws it all,
                   extruder included, so nothing comes and goes as the mouse wanders */
      const nj = Math.abs(toF(j) - toF(jit)) > 1 / 2000;   /* a change worth a re-muddle, measured on the gauge */
      if (now) { nj ? setJitter(j) : go(); return; }
      pend = requestAnimationFrame(() => nj ? setJitter(j) : go());
      return;
    }
    if (Math.abs(toF(j) - toF(jit)) > 1 / 2000) {
      gauge(j); rough = true;
      pend = requestAnimationFrame(() => preview(j));
      clearTimeout(settle); settle = setTimeout(() => { rough = false; setJitter(j); }, 260);
    } else if (!rough) pend = requestAnimationFrame(() => go());
    else pend = requestAnimationFrame(() => preview(jit));
  }
  band.addEventListener('pointermove', follow);
  stage.drive = drive; stage.toJ = toJ; stage.toF = toF; stage.state = () => ({ at, jit, MAXJ, muddleMs });
  stage.addEventListener('keydown', (e) => { const d = e.key === 'ArrowUp' ? .01 : e.key === 'ArrowDown' ? -.01 : 0; if (d && layers) { e.preventDefault(); at = Math.max(0, Math.min(1, at + d)); hgauge(at); go(); } });
  function preview(j) {   /* while the jitter moves: the shaded print so far, and the toolpath still to come; no extruder */
    jit = j; muddle(j); g1.clearRect(0, 0, W, H);
    const k = Math.round(at * NS);
    if (gl) { glUpload(); glDraw(k, 'butt', k); return; }
    cps = [];
    g2.clearRect(0, 0, W, H); g2.lineCap = 'butt'; strokeSegs(g2, k, NS, .45, 'rgba(' + INK + ',.07)', 0);
    g0.clearRect(0, 0, W, H); bead(g0, 0, k, 'butt');
    done = -1;
  }
  stage.addEventListener('keydown', (e) => { const d = e.key === 'ArrowRight' ? MAXJ / 20 : e.key === 'ArrowLeft' ? -MAXJ / 20 : 0; if (d && layers) { e.preventDefault(); setJitter(toJ(Math.max(0, Math.min(1, toF(jit) + d / MAXJ)))); } });
  let rt, lw = innerWidth; addEventListener('resize', () => { if (innerWidth === lw || !layers) return; lw = innerWidth; clearTimeout(rt); rt = setTimeout(() => { size(); setJitter(jit); }, 200); });
  /* on load: the finished print at 0.5%, drawn once; the mouse takes it from there */
  function start() {
    if (gl && !gp) glInit();
    size(); jit = toJ(.5); gauge(jit); muddle(jit);
    if (gl) glUpload(); else { cps = []; toolpath(); }
    at = .6; hgauge(at); go();   /* most of the way up, so there is a bowl, and the extruder at work */
    if (!reduce) idle = requestAnimationFrame(crawl);
  }
  ro.textContent = 'Loading the toolpath…';
  const data = fetch((MOBILE && stage.dataset.srcPhone) || stage.dataset.src, {cache: 'no-cache'})   /* phones may have a piece of their own (the S vase): the desktop keeps the bowl */
    .then((r) => r.text()).then(load);   /* always the current toolpath, never a stale copy */
  const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); Promise.all([data, document.fonts ? document.fonts.ready : null]).then(start).catch(() => { ro.textContent = 'The toolpath could not be loaded.'; }); } }, {threshold: MOBILE ? 0 : .4});   /* on a phone: as soon as any of it shows (a page reopened part-way down would otherwise wait with nothing drawn) */
  io.observe(stage);
  /* the graphics card can take the drawing away (too many pages drawing at once, a phone waking up): keep the canvas, and draw again when it comes back */
  if (gl) {
    c0.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
    c0.addEventListener('webglcontextrestored', () => { gp = null; glInit(); if (layers) { glUpload(); go(); } });
  }
  /* the look switcher: a study control, fixed at the bottom left */
  if (stage.dataset.switch !== '0') {
  const sw = document.createElement('div'); sw.className = 'looks'; sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Look');
  sw.innerHTML = '<span class="tape">Look</span>' + Object.entries(LOOKS).map(([k, l], i) => '<button type="button" data-k="' + k + '">' + i + ' ' + l.name + '</button>').join('');
  document.body.appendChild(sw);
  function setLook(k) {
    LOOK = LOOKS[k]; band.classList.remove('birch', 'dark'); if (LOOK.band) band.classList.add(LOOK.band);
    for (const b of sw.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.k === k);
    try { localStorage.setItem('muddler-look', k); } catch (e) {}
    if (gp && NP) go();
  }
  sw.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setLook(b.dataset.k); });
  setLook(Object.keys(LOOKS).find((k) => LOOKS[k] === LOOK));
  } else if (LOOK.band) band.classList.add(LOOK.band);
  /* left alone, the print carries on by itself at half the speed of his first layer (F2400, 40mm a second): 20mm a
     second laying plastic and 60mm a second travelling. A whole print takes most of a day. It waits a second after the mouse last
     moved, redraws about thirty times a second, stops while the band is off screen, and starts over from the bed
     after a few seconds' rest at the end */
  const IDLE = 1000, STEP = 1000 / 30;
  let still = 0, idle = 0, last = 0, rest = 0, seen = true;
  new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; }).observe(band);
  function crawl(t) {
    idle = requestAnimationFrame(crawl);
    if (!seen || t < still || t - last < STEP) return;
    const dt = last ? Math.min(t - last, 500) : STEP; last = t;
    if (at >= 1) { if (!rest) rest = t + 4000; if (t < rest) return; rest = 0; at = 0; if (!gl) { done = -1; } }
    const q = at * (NP - 1), a = Math.min(NP - 2, Math.floor(q));
    const T = QT[a] + (q - a) * (QT[a + 1] - QT[a]) + dt / 1000;   /* the clock, a frame on */
    let lo = a, hi = NP - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (QT[m] <= T) lo = m; else hi = m; }   /* the move that time falls in */
    const len = QT[lo + 1] - QT[lo], nq = T >= QT[NP - 1] ? NP - 1 : lo + (len > 0 ? (T - QT[lo]) / len : 1);
    at = Math.min(1, nq / (NP - 1)); hgauge(at); go();
  }
}
"""
CSS += r"""
/* the phone's controls: hidden on the desktop */
.tiltbar, .bandfoot .lock { display: none; }
/* the lock: a secondary button, ink outline; pressed, it fills with ink. 44px tall, for a thumb */
.lock { flex: none; pointer-events: auto; align-items: center; gap: 8px; min-height: 44px; min-width: 104px; justify-content: center; padding: 0 14px; font: 500 13px/1 var(--mono); color: var(--ink); background: #ffffff; border: 1px solid var(--ink); border-radius: 0; cursor: pointer; }
.lock[aria-pressed="true"] { background: var(--ink); color: #ffffff; }
.lock:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
.lock .shackle { transition: transform .15s; }
.lock[aria-pressed="false"] .shackle { transform: translate(3px, -1px); }
.tilt-icon { flex: none; color: var(--ink); transition: opacity .2s; }
.tilt-icon .ph { transform-box: view-box; transform-origin: 32px 30px; }
.locked .tilt-icon { opacity: .35; }
/* PHONES (700px and narrower): the same page, stacked. The intro is plain text under the header; below it the machine
   in its own frame: the tilt strip, the print with the print gauge up its right edge, the jitter gauge under it, then
   the readout, the lock, and the way into the project. A finger scrolls the page; tilting the phone steers */
@media (max-width: 700px) {
  /* the phone's first screen (Yarden, 19 December 2026): the piece fills it; the gauges and the intro lie over it on frosted panels, as on the desktop */
  .band { display: block; height: auto; min-height: 0; margin-bottom: 40px; cursor: default; overflow: hidden; }
  .band-in { position: relative; z-index: 2; display: block; margin-top: var(--intro-top, 78svh); padding-top: 0; padding-bottom: 0; pointer-events: none; }   /* the intro begins over the foot of the piece */
  .intro { max-width: none; width: auto !important; padding: 18px 14px 22px; pointer-events: auto; }
  .intro .roles { margin-bottom: 10px; }   /* the desktop's panel: white at 70%, the piece blurred behind it */
  .tiltbar { order: 1; display: flex; gap: 12px; align-items: center; margin: 4px 16px 0; padding: 8px 0; }
  .tiltbar .tilt-icon { width: 48px; height: 48px; }
  .tiltbar p { margin: 0; font-size: 15px; line-height: 1.35; }
  .tiltbar .sensor { margin-top: 3px; font: 400 12px/1.4 var(--mono); color: var(--muted); font-variant-numeric: tabular-nums; font-size: min(12px, 3.1vw); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tiltbar { flex-wrap: wrap; }
  .tiltbar .txt { flex: 1 1 220px; min-width: 0; }
  html[dir=rtl] .tiltbar, html[dir=rtl] .tiltask { direction: rtl; }
  .stage > .tiltbar { position: absolute; z-index: 2; left: 12px; top: var(--piece-top, 8px); width: var(--tip-w, 96px); margin: 0; padding: 0; flex-direction: column; flex-wrap: nowrap; align-items: flex-start; gap: 6px; }
  .stage > .tiltbar .tilt-icon { width: 36px; height: 36px; }
  .stage > .tiltbar .txt { flex: none; width: 100%; }
  .stage > .tiltbar p { font-size: 12.5px; line-height: 1.3; }
  .stage > .tiltbar .sensor { font-size: 11px; white-space: normal; overflow: visible; }   /* over the picture, so its rows push nothing */   /* the band is left-to-right for its gauges; its words follow the page */
  /* the iPhone note: a paper panel over the bowl, the whole of it one button */
  .tiltask { position: absolute; z-index: 2; left: 16px; right: 16px; top: 50%; transform: translateY(-50%); display: flex; flex-direction: column; align-items: flex-start; gap: 10px;
    padding: 16px 18px; text-align: left; font: 400 17px/1.4 var(--serif, 'EB Garamond', serif); color: var(--ink); background: rgba(255,255,255,.9); -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px);
    border: 1px solid var(--ink); border-radius: 0; cursor: pointer; }
  .tiltask[hidden] { display: none; }
  /* the tuning panel (?tune): a sheet along the bottom of the screen */
  .tune { position: fixed; z-index: 60; left: 0; right: 0; bottom: 0; max-height: 58svh; overflow: auto; padding: 10px 14px calc(10px + env(safe-area-inset-bottom)); background: rgba(255,255,255,.95); border-top: 1px solid var(--ink); font: 400 12px/1.3 var(--mono); color: var(--ink); }
  .tune.min { max-height: none; padding-top: 6px; padding-bottom: calc(6px + env(safe-area-inset-bottom)); }
  .tune.min .tune-body { position: absolute; left: -10000px; top: 0; width: calc(100vw - 28px); }   /* folded: off screen but still laid out, so the chart keeps drawing for the recording */
  .tune-head .rec-go { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 14px; font-size: 13px; } .tune-head .rec-t { margin-right: auto; }
  .tune-body .tune-lab { display: block; margin: 8px 0 0; }
  .tune-head, .tune-foot { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
  .tune button { font: 500 12px/1 var(--mono); min-height: 36px; padding: 0 12px; border: 1px solid var(--ink); background: #fff; color: var(--ink); border-radius: 0; }
  .tune-ro { margin: 8px 0 6px; font: 400 11px/1.35 var(--mono); white-space: pre; overflow: hidden; font-variant-numeric: tabular-nums; }
  .tune-cv { display: block; width: 100%; height: 200px; }
  .tune-head { gap: 6px; } .tune-head .tape { margin-right: auto; }
  .tune label { display: block; margin: 8px 0; } .tune label span { display: block; } .tune input { width: 100%; accent-color: #262422; }
  .tune-msg { word-break: break-all; }
  .tune-rec { display: flex; align-items: center; gap: 10px; margin: 8px 0 4px; } .tune-rec .rec-go { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 16px; font-size: 14px; }
  .rec-go i { width: 12px; height: 12px; border-radius: 50%; background: #E5322B; } .rec-go.on i { border-radius: 1px; animation: recblink 1s steps(2) infinite; } @keyframes recblink { 50% { opacity: .3; } }
  .rec-t { font: 500 12px/1.3 var(--mono); } .rec-done { margin: 6px 0 8px; } .rec-done textarea { width: 100%; font: 400 16px/1.35 var(--serif, Georgia, serif); border: 1px solid var(--ink); border-radius: 0; padding: 6px; color: var(--ink); background: #fff; }
  .rec-done .rec-send { background: var(--ink); color: #fff; }
  .tune-lab { font: 700 13px/1 var(--mono); margin-right: auto; } .tune-head .tape { margin-right: 6px; }
  .tune-scn { display: flex; flex-wrap: wrap; gap: 4px; margin: 8px 0 2px; } .tune-scn button { min-height: 30px; padding: 0 8px; font-size: 11px; } .tune-scn button.on { background: var(--ink); color: #fff; }
  .tune-set summary { font: 500 12px/1 var(--mono); padding: 10px 0; cursor: pointer; } .tune-foot { gap: 6px; justify-content: flex-start; margin-top: 6px; }
  .tiltask:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  .stage { position: absolute; inset: 0 0 auto 0; height: calc(100svh - 84px); }   /* set to the screen's height under the header once it loads */
  /* both gauges on a panel like the intro's, cut to what they hold (trim(), in the script) */
  .gauge, .hgauge { background: rgba(255,255,255,.70); -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px); box-shadow: none; z-index: 1; }
  .gauge .cap, .gauge output, .hgauge .cap, .hgauge output { background: none; padding: 0; }
  .gauge { right: 10px; width: 70px; padding: 6px 5px; gap: 6px; }
  .gauge .rule { margin-right: 6px; }
  .gauge .rule span { right: 9px; }
  .frost-edge { position: absolute; overflow: visible; pointer-events: none; z-index: 1; }
  .frost-edge polygon { fill: none; stroke: rgba(38,36,34,.08); stroke-width: 2; }
  .hgauge { left: 12px; right: 12px; bottom: auto; top: var(--hg-top, 60svh); height: 46px; padding: 0 10px; }
  .bandfoot { position: absolute; z-index: 1; left: 12px; right: 12px; bottom: auto; top: var(--ro-top, 68svh); padding: 0; justify-content: flex-start; }
  /* the two lines whose words change as the print runs keep to one row each, so nothing under them moves (Yarden, 19 December 2026) */
  .bandfoot .ro { flex: 0 1 auto; min-width: 0; font-size: min(11px, 3vw); padding: 4px 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bandfoot { display: none; }   /* the status line is left out on phones */
  .bandfoot .lock { display: inline-flex; }
  .bandfoot .tagline { display: none; }
  /* "What is this?" is a small ? in the corner of the animation's own rectangle (moved there by the script), so it takes no row of its own */
  .stage > .whatis { position: absolute; left: 12px; bottom: auto; top: calc(var(--ro-top, 60svh) - 46px); z-index: 2; width: 36px; height: 36px; min-height: 36px; padding: 0; display: flex; align-items: center; justify-content: center; font-size: 17px; font-weight: 700; text-decoration: none; }
  .stage > .whatis .long { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .stage > .whatis .short { display: inline; }
  .stage > .whatis[aria-expanded="true"] { background: var(--ink); color: var(--on-ink); }
  .stage > .whatip { position: absolute; left: 12px; bottom: auto; top: calc(var(--ro-top, 60svh) - 46px); transform: translateY(calc(-100% - 8px)); z-index: 3; max-width: calc(100% - 20px); box-sizing: border-box; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 10px 12px; background: #ffffff; border: 1px solid var(--ink); font-size: 14px; line-height: 1.35; color: var(--ink); pointer-events: auto; }
  .stage > .whatip[hidden] { display: none; }
  .stage > .whatip .tagline { display: inline; }
  .stage > .whatip a { color: var(--ink); text-decoration: underline; font: 500 13px/1.2 var(--mono); padding: 6px 0; }
  html[dir=rtl] .stage > .whatip { direction: rtl; }
}
"""
if os.environ.get('MOBILE') == '1':
    # the phone page: no site around it, only the machine, steered by tilting the phone. A short panel on top with a
    # phone icon showing the two tilts, the bowl in the middle, the gauges along the bottom and right edges
    mintro = ('<div class="intro">' + icon + '<div class="txt"><span class="tape">Tilt test</span><h1>G-code muddler</h1>'
              '<p class="how">Tip the phone for the print, roll it for the jitter.</p>'
              '<p class="sensor" aria-live="polite">Looking for the tilt sensors…</p></div>'
              '</div>')
    mband = (band.replace('<div class="wrap band-in">' + intro + '</div>', '<div class="wrap band-in">' + mintro + '</div>').replace('</section><div class="wrap">', '</section>')
             .replace(tiltbar, ''))
    app = '<div id="app" class="m">' + mband + '</div>'
    CSS += r"""
/* the phone page */
body { margin: 0; overscroll-behavior: none; }
.m .band { height: 100svh; min-height: 560px; margin: 0; cursor: default; touch-action: none; }
.m .band-in { position: absolute; left: 0; right: 0; top: 0; align-items: flex-start; padding: 12px 16px 0; }
.m .intro { display: flex; gap: 14px; align-items: flex-start; max-width: none; width: 100%; padding: 12px 14px; background: rgba(255,255,255,.86); }
.m .tilt-icon { flex: none; color: var(--ink); transition: opacity .2s; }
.m .intro .txt { min-width: 0; }
/* the foot: the readout on the left, the lock on the right, above the phone's home bar */
.m .bandfoot { bottom: calc(14px + env(safe-area-inset-bottom)); align-items: center; gap: 12px; }
.m .bandfoot .ro { min-width: 0; font-size: 11px; }
.m .hgauge { bottom: calc(80px + env(safe-area-inset-bottom)); }
/* the lock: a secondary button, ink outline; pressed, it fills with ink. 44px tall, for a thumb */
.m .lock { flex: none; pointer-events: auto; display: inline-flex; align-items: center; gap: 8px; min-height: 44px; min-width: 104px; justify-content: center; padding: 0 14px; font: 500 13px/1 var(--mono); color: var(--ink); background: #ffffff; border: 1px solid var(--ink); border-radius: 0; cursor: pointer; }
.m .lock[aria-pressed="true"] { background: var(--ink); color: #ffffff; }
.m .lock:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
.m .lock .shackle { transition: transform .15s; }
.m .lock[aria-pressed="false"] .shackle { transform: translate(3px, -1px); }
.m.locked .tilt-icon { opacity: .35; }
.m .tilt-icon .ph { transform-box: view-box; transform-origin: 32px 30px; }
.m .intro h1 { font: 500 24px/1.1 var(--serif, 'EB Garamond', serif); margin: 8px 0 4px; }
.m .intro p { margin: 4px 0 0; font-size: 15px; line-height: 1.35; }
.m .intro .sensor { font: 400 12px/1.4 var(--mono); color: var(--muted); font-variant-numeric: tabular-nums; }
.m .gauge { right: 6px; }
.m .hgauge { left: 16px; right: 16px; }
.m .bandfoot { padding: 0 16px; }
.m .bandfoot .what { display: none; }
"""
JS += r"""
if (document.querySelector('.stage').dataset.mobile === '1' || matchMedia('(max-width: 700px)').matches) { /* tilt, on phones. Like the mouse on the desktop: the phone's roll is the print's position, from start (leaning
     left) to done (leaning right), and tipping its top away from you raises the jitter, towards you lowers it, from
     how it was held when the page opened. The whole range sits within angles the screen stays easy to read at: 20
     degrees of roll either way, 15 of tip. Readings are smoothed; while the phone is held still the print carries
     on slowly by itself, as on the desktop. iPhones only give the sensors after a tap, so there the first tap anywhere
     asks */
  const stage = document.querySelector('.stage'), out = document.querySelector('.sensor'), ph = document.querySelector('.tilt-icon .ph');
  /* Steering with a clutch, each tilt on its own. Watching: small movements are ignored, so the print can be watched
     while it carries on by itself. A tilt takes hold when the phone turns on purpose: faster than ENGAGE_SPEED degrees
     a second, or more than ENGAGE_DEG from where it came to rest. While held it follows every movement, pauses
     included; it only lets go, and sticks again, once the phone has been steady (slower than RELEASE_SPEED) for two
     seconds. While held, it steers relative to where it took hold, so nothing jumps: ROLL
     degrees each way cover the whole print, TIP the whole jitter. The turning speed comes from the gyroscope
     (devicemotion's rotation rate) where the phone gives it, else from the change in the filtered angle */
  /* December 2026, after a try while walking: the old clutch took hold on any jolt (3 degrees, or a quick turn read
     from the gyroscope) and never let go while the hand kept moving. Now a tilt takes hold only when the phone is held
     ENGAGE_DEG away from where it rests for ENGAGE_MS; where it rests follows the hand slowly (DRIFT, per second) while
     nothing is steering, so a slow change of grip or the sway of walking never adds up to a tilt. Steering ignores
     wobbles smaller than HOLD_DEG, and lets go once the tilt has moved slower than RELEASE_SPEED for RELEASE_MS.
     Speeds come from the smoothed angle, never the gyroscope, which reads every footstep */
  /* from the first recorded session (11 December): ranges widened to match how far a hand actually tips and rolls, and the rest follows the hand faster */
  /* 24 December 2026, after three recordings in which Yarden tilted 20 to 40 degrees to get anywhere: stronger, a tilt does about 40% more (TIP 20 to 14, ROLL 30 to 20) */
  const T = { ROLL: 20, TIP: 14, ENGAGE_DEG: 8, ENGAGE_MS: 300, DRIFT: 1.5, HOLD_DEG: 1.2, RELEASE_SPEED: 4, RELEASE_MS: 1200, SMOOTH: .5, JSTEPS: 200, PUSH: 1, REST_MS: 6000, PUSH_DRIFT: .3 };
  const TUNE = stage.dataset.tune === '1';   /* the tuning panel: only on the hidden tuner page (/lab/m/tune/, 24 December 2026), never on the site; the settings from the address stay off */
  /* the One Euro filter (Casiez, Roussel and Vogel, 2012): a low-pass filter whose cut-off rises with speed, so a hand
     held nearly still is smoothed hard (no shimmer) and a quick tilt comes through with little lag */
  function euro(minCut, beta, dCut) {
    let x = null, dx = 0, last = 0;
    const al = (c, dt) => 1 / (1 + 1 / (2 * Math.PI * c * dt));
    return (v, t) => {
      if (x === null) { x = v; last = t; return x; }
      const dt = Math.max(1e-3, (t - last) / 1000); last = t;
      dx += al(dCut, dt) * ((v - x) / dt - dx);
      x += al(minCut + beta * Math.abs(dx), dt) * (v - x);
      return x;
    };
  }
  let fb = euro(T.SMOOTH, .02, 1), fg = euro(T.SMOOTH, .02, 1);   /* smoothed harder than before: walking shakes the hand */
  let rawB = 0, rawG = 0;
  let tipA = null, tipW = 0;   /* the tip, unwrapped, and its last reading */
  /* the turning rates come as alpha about the phone's x (side to side), beta about y, gamma about z, on iPhones and on Android
     (every recording shows it: the tip's rate is alpha). Read as the written standard has them (alpha about z), every quick tip
     looked like the phone turning away, and steering waited: on Yael's iPhone (26 December 2026), then on the Pixel in the car
     (28 December 2026) */
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let b0 = null, sb = 0, sg = 0, got = 0, listening = false, gyro = 0, rTip = 0, rRoll = 0;
  function onTilt(e) {
    if (e.beta == null || e.gamma == null) return;
    const t = performance.now();
    rawB = e.beta; rawG = e.gamma;
    /* Since 19 December 2026 (Yarden, lying down with the phone almost upright): the two tilts are read from the direction of gravity, not from the
       sensor's own angles. Near upright those angles break down: the sideways one swings to its limits at the slightest lean, and past upright
       both flip. "Up", as the phone sees it (x to its right, y to its top, z out of the screen), is the same in every pose:
       the tip is how far the top has come up or over (0 flat, 90 upright, on past 90 held over the face), and the roll is how far the right
       edge has dropped. A twist about the long axis moves the right edge less the more upright the phone is, and a lean in the plane of the
       screen moves it more, so the roll is scaled to count whichever of the two is the natural one in that pose */
    const B = e.beta * Math.PI / 180, G = e.gamma * Math.PI / 180, ux = -Math.cos(B) * Math.sin(G), uy = Math.sin(B), uz = Math.cos(B) * Math.cos(G), yz = Math.hypot(uy, uz);
    if (yz > .25) {   /* on its side (landscape), the tip cannot be told: keep the last */
      const th = Math.atan2(uy, uz) * 180 / Math.PI;
      if (tipA === null) tipA = th; else { let d = th - tipW; d -= 360 * Math.round(d / 360); tipA += d; }   /* unwrapped: no jump where the angle comes full circle */
      tipW = th;
    }
    const gain = 1 / Math.max(.7071, Math.abs(uy) / (yz || 1), Math.abs(uz) / (yz || 1));
    sb = fb(tipA === null ? 0 : tipA, t); sg = fg(Math.asin(Math.max(-1, Math.min(1, -ux))) * 180 / Math.PI * gain, t);
    if (!got++) b0 = sb;
    nEv++;
  }
  function onMotion(e) {   /* the gyroscope: degrees a second about the phone's x axis (tip) and y axis (roll), lightly averaged */
    const r = e.rotationRate; if (!r || r.alpha == null || r.beta == null || r.gamma == null) return;
    gyro++; rTip += (Math.abs(r.alpha) - rTip) * .3; rRoll += (Math.abs(r.beta) - rRoll) * .3;   /* the tip's and the roll's own rates: alpha about the phone's x (the tip), beta about y (the roll), on Android and iPhone alike */
    const tn = performance.now(), ka = 1 - Math.exp(-Math.min(200, tn - (mt || tn - 16)) / 150); mt = tn;   /* smoothing by time (about 0.15 s), not by reading, so a phone that reads less often reacts as fast */
    spin += (Math.hypot(r.alpha || 0, r.beta, r.gamma) - spin) * ka;   /* all three turns together, for the 'moving' check */
    /* how hard the phone is pushed about: the phone's own gravity-free acceleration where it gives one (it sees a push in any
       direction), else how far the pull differs from gravity alone (blind to a push across gravity) */
    const l = e.acceleration, g = e.accelerationIncludingGravity;
    const push = l && l.x != null ? Math.hypot(l.x, l.y, l.z) : g && g.x != null ? Math.abs(Math.hypot(g.x, g.y, g.z) - 9.81) : null;
    if (push !== null) shove += (push - shove) * ka;
    /* turning about the room's vertical, as when the phone is turned to show someone across a table (fifth recording): the part
       of the rotation along gravity. It leaves the tilt alone, but the wrist rolls the phone on the way, which pushed the jitter.
       Kept as a running total (degrees) and a smoothed rate (degrees a second) */
    if (g && g.x != null && r.alpha != null) { const gn = Math.hypot(g.x, g.y, g.z) || 9.81, v = (r.alpha * g.x + r.beta * g.y + r.gamma * g.z) / gn, dts = Math.min(.2, (tn - (yt || tn)) / 1000); yt = tn;
      yaw += v * dts; yawRate += (v - yawRate) * ka; }
  }
  function listen() { if (!listening) { listening = true; addEventListener('deviceorientation', onTilt); addEventListener('devicemotion', onMotion); } }
  let spin = 0, shove = 0, mt = 0, yaw = 0, yawRate = 0, yt = 0;
  const axis = () => ({ on: false, ref: 0, base: 0, quiet: 0, rest: null, last: null, spd: 0 });
  const RA = axis(), TA = axis();
  /* one tilt's clutch: returns its new value (0–1), or null while it is not steering */
  function clutch(A, ang, gspd, range, cur, t, dt) {
    if (A.rest === null) { A.rest = ang; A.last = ang; A.pend = 0; A.held = ang; }
    const fspd = dt > 0 ? Math.abs(ang - A.last) / dt : 0; A.last = ang;
    A.spd += (fspd - A.spd) * Math.min(1, dt * 4);   /* about a quarter second's average */
    A.slow = (A.slow || 0) + (fspd - (A.slow || 0)) * Math.min(1, dt * 1.2);   /* nearly a second's: footsteps jolt the quick one, not this */
    if (T.PUSH) {
      /* Since 19 December 2026 (Yarden; ?push=0 brings the old clutch back): a tilt only pushes. Tilting away from where the phone rests moves the value,
         by as much as the tilt goes further than it has been on this outing; bringing the phone back moves nothing, and the
         print carries on by itself. Tilting away again pushes again, on top; the other way from rest pushes back. Where the
         phone rests stays put through an outing, and moves to a new angle only once the phone has been held still there for REST_MS */
      { const d = ang - A.held; if (Math.abs(d) > T.HOLD_DEG) A.held = ang - Math.sign(d) * T.HOLD_DEG; }
      const off = A.held - A.rest, far = Math.abs(off), side = Math.sign(off);
      const EZ = G.ez = Math.max(T.ENGAGE_DEG, T.ZONE_K * G.w);   /* the dead zone fits the hand: three times its own wobble, never under ENGAGE_DEG */
      if (far <= EZ) {   /* back near rest: the outing is over; rest follows the hand slowly */
        if (A.on) { G.ended = t; G.endedAxis = A; A.endT = t; } A.late = false;
        A.on = false; A.pend = 0; A.rest += (ang - A.rest) * Math.min(1, dt * T.PUSH_DRIFT); A.quiet = t; return null;   /* slowly: a tilt made on purpose must not be followed away */
      }
      /* a quick snap back from one tilt drags the other axis with it (the standing recording: rolling back from 42 degrees
         tipped the phone 18 degrees and pushed the print). For CROSS_MS after one tilt ends, the other may not start; if it is
         still out when that time is up, only tilting it further pushes */
      if (!A.on && G.endedAxis && G.endedAxis !== A && t - G.ended < T.CROSS_MS) { A.late = true; return null; }
      if (!A.on) { if (!RA.on && !TA.on) { G.from = stage.state(); G.yaw0 = yaw; } A.on = true; A.from = cur; A.keep = null; A.side = side; A.peak = A.late ? far : EZ; A.late = false; A.quiet = t; A.pushed = 0; }   /* G.from: where things stood before this outing, to put back if it proves to be the phone being moved */   /* the push starts from the edge of the rest zone, so it grows from nothing: no jump, and no wait that would swallow a quick tilt */
      if (side !== A.side) { A.side = side; A.peak = far; }
      if (far > A.peak) { const v = cur + side * (far - A.peak) / (2 * range); A.peak = far; A.quiet = t; A.pushed = t; return Math.max(0, Math.min(1, v)); }
      if (A.slow >= Math.max(T.RELEASE_SPEED, 2.5 * G.w, 6)) A.quiet = t;   /* held at a new angle while walking (fourth recording): steps no longer keep the old rest, so the print stops creeping */
      else if (t - A.quiet > T.REST_MS) { A.on = false; A.rest = ang; A.held = ang; A.pend = 0; }   /* held still here a long while: this is where it rests now */
      return null;
    }
    if (!A.on) {
      if (Math.abs(ang - A.rest) > T.ENGAGE_DEG) {   /* held away from rest: take hold once it has stayed there */
        if (!A.pend) A.pend = t;
        if (t - A.pend < T.ENGAGE_MS) return null;
        A.on = true; A.ref = ang; A.held = ang; A.base = cur; A.quiet = t; A.pend = 0;   /* steering carries on from where the print is: nothing is applied at once (the recording showed the old way jumping up to the whole scale in one frame) */
      } else { A.pend = 0; A.rest += (ang - A.rest) * Math.min(1, dt * T.DRIFT); return null; }
    } else if (A.spd < T.RELEASE_SPEED) { if (t - A.quiet > T.RELEASE_MS) { A.on = false; A.rest = ang; return null; } }
    else A.quiet = t;
    { const d = ang - A.held; if (Math.abs(d) > T.HOLD_DEG) A.held = ang - Math.sign(d) * T.HOLD_DEG; }   /* small wobbles leave the print where it is; past them it glides, never jumps */
    let v = A.base + (A.held - A.ref) / (2 * range);
    if (v < 0 || v > 1) { v = Math.max(0, Math.min(1, v)); A.base = v; A.ref = A.held; }   /* at an end: turning back moves at once */
    return v;
  }
  /* the lock: tilting does nothing while it is on, and the print carries on by itself. Unlocked, both tilts start
     out watching from wherever the phone is held, so nothing jumps */
  const lockBtn = document.querySelector('.lock'), app = document.querySelector('.band');
  let locked = false;
  if (lockBtn) lockBtn.addEventListener('click', () => {   /* the button is gone since a tilt only pushes (19 December 2026); kept in case it returns */
    locked = !locked; lockBtn.setAttribute('aria-pressed', locked); lockBtn.querySelector('span').textContent = locked ? 'Locked' : 'Lock';
    app.classList.toggle('locked', locked);
    for (const A of [RA, TA]) { A.on = false; A.rest = null; }
  });
  /* The posture guard (24 December 2026, after the muddler misbehaved held out standing up, to show a friend): before a tilt may steer,
     it has to be a tilt, not the phone being picked up, turned to someone, walked with or handed over. Four rules, all read
     from the same two sensor streams:
     - No rest angle until the hand settles: steady (slower than SETTLE_SPEED) for SETTLE_MS. Until then tilting does nothing,
       so the angle the phone passes through on its way up is never taken for where it rests.
     - A swing too big to be a tilt (beyond REPOS_DEG from rest), or into another way of holding (flat, in the hand, upright,
       over the face, on its side), is the phone being moved: what that swing pushed is put back, and the rest is found again.
     - The hand's own wobble over the last two seconds sets the dead zone (in the clutch): a standing hand gets a wider one.
     - Shoved (a step, a hand-over) or spun fast: steering pauses until the phone is still again. */
  const G = stage._guard = { state: 'settle', since: 0, w: 0, from: null, pose: -1, spd: 0, lt: null, lr: null, buf: new Float32Array(240), i: 0, s1: 0, q1: 0, s2: 0, q2: 0, n: 0 };
  /* 28 December 2026, from the car recording (big, quick sweeps to try it out) and Yael's iPhone: the guard was too wary of
     someone playing. A steady hand means slower than 45 degrees a second for 0.4s (was 25 for 0.7s); put away means a tilt past
     90 degrees (was 55); no tilt may start only while turning faster than 90 degrees a second (was 35) */
  Object.assign(T, { SETTLE_SPEED: 45, SETTLE_MS: 400, REPOS_DEG: 22, POSE_DEG: 22, OUT_MS: 3000, CROSS_MS: 600, TURN_DEG: 30, TURN_RATE: 90, FAR_DEG: 90, FLING: 160, SHOVE: 3, SPIN: 220, ZONE_K: 3, W_CAP: 4 });
  /* SHOVE 3 m/s²: across four recordings the smoothed push peaked at 2.2 (a quick flick, standing) and 1.7 walking, so 3 leaves room and still catches a jolt */
  T.REST_MS = 2500;   /* was 6000: a new angle held steadily is adopted sooner, since the guard keeps chance pushes out */
  const POSE_AT = [12, 72, 112];   /* flat | in the hand | upright | over the face (degrees from flat) */
  const poseOf = (tip0, roll) => { if (Math.abs(roll) > 55) return 4; let k = 0; while (k < 3 && tip0 >= POSE_AT[k]) k++;
    if (G.now >= 0 && G.now < 4 && Math.abs(k - G.now) === 1 && Math.abs(tip0 - POSE_AT[Math.min(k, G.now)]) < 6) return G.now;   /* 6 degrees of give at each boundary: the couch recording sat right on 72 */
    return k; };
  function guard(t, dt, tip, roll) {
    const tip0 = sb;   /* the phone's own angle from flat (0) through upright (90) and over (past 90) */
    G.sh = shove; G.sp = spin; G.yaw = yaw; G.yawRate = yawRate;   /* for the tuner and the tests */
    if (G.lt === null) G.since = t;   /* the wait for a steady hand starts at the first reading, not when the page opened */
    if (G.lt !== null && dt > 0) G.spd += (Math.hypot(tip - G.lt, roll - G.lr) / dt - G.spd) * Math.min(1, dt * 5); G.lt = tip; G.lr = roll;
    /* the hand's wobble: the spread of the angle over the last 120 frames (running sums), counting only frames near where the
       phone rests. Frames out on a deliberate tilt are left out, so tilting on purpose does not widen the dead zone (the first
       recording, 24 December 2026, showed every tilt pinning the wobble at its cap) */
    const near = (TA.rest === null || Math.abs(tip - TA.rest) < T.ENGAGE_DEG) && (RA.rest === null || Math.abs(roll - RA.rest) < T.ENGAGE_DEG);   /* inside the narrowest zone only: the way out to a tilt and back (second recording) no longer counts */
    if (!RA.on && !TA.on && near && G.spd < 15) {   /* and only while the phone is calm: a tilt passing back through rest (the standing recording) is not shake */
      const k = (G.i % 120) * 2, ot = G.buf[k], or = G.buf[k + 1]; if (G.n < 120) G.n++; else { G.s1 -= ot; G.q1 -= ot * ot; G.s2 -= or; G.q2 -= or * or; }
      const tip_ = tip, roll_ = roll;
      G.buf[k] = tip_; G.buf[k + 1] = roll_; G.s1 += tip_; G.q1 += tip_ * tip_; G.s2 += roll_; G.q2 += roll_ * roll_; G.i++;
      const sd = (s, q) => Math.sqrt(Math.max(0, q / G.n - (s / G.n) ** 2)); G.w = Math.min(T.W_CAP, Math.max(sd(G.s1, G.q1), sd(G.s2, G.q2)));   /* capped: the widest dead zone is 12 degrees, so a deliberate tilt always gets through */
    }
    G.now = poseOf(tip0, roll);
    const pose = G.now, restart = (state) => { G.state = state; G.since = t; for (const A of [RA, TA]) { A.on = false; A.rest = null; } };
    /* put back what the swing pushed: each tilt that is on (or ended in the last 800 ms) goes back to where it began, and only
       that one (the table recording: a turn's roll undone must not take a deliberate tip with it) */
    /* keep: where a tilt stood the last time the phone was held calmly during it. A hand-over, a turn or a fling undoes only back
       to there, so what someone steered and held before passing the phone on stays (the hand-over recording: a friend rolled the
       jitter to 62%, held it, then the hand-back took it to 100% and the undo took it all the way to the 14% it started from) */
    if (G.spd < 6 && Math.abs(yawRate) < 10 && shove < 1.5) { const s1 = stage.state(); if (TA.on) TA.keep = s1.at; if (RA.on) RA.keep = stage.toF(s1.jit); }
    const undo = (toKeep) => { G.ev = ['undone', t]; const s0 = stage.state(), back = (A) => A.from != null && (A.on || t - (A.endT || -1e9) < 800), to = (A) => toKeep && A.keep != null ? A.keep : A.from;
      const at = back(TA) ? to(TA) : s0.at, jit = back(RA) ? stage.toJ(to(RA)) : s0.jit; TA.from = RA.from = TA.keep = RA.keep = null; stage.drive(at, jit, true); };
    if (shove > T.SHOVE || spin > T.SPIN) { if (G.state !== 'moving') { if (RA.on || TA.on || t - (G.ended || -1e9) < 800) undo(true); restart('moving'); } return false; }   /* a tilt that ended just before the shove was part of it too */
    if (G.state === 'moving') { if (t - G.since > 300) restart('settle'); return false; }
    if (G.state === 'settle') {
      if (G.spd > T.SETTLE_SPEED || Math.abs(yawRate) > T.TURN_RATE) G.since = t;
      else if (t - G.since > T.SETTLE_MS) { G.state = 'ready'; G.pose = pose; for (const A of [RA, TA]) { A.on = false; A.rest = null; } G.n = G.i = 0; G.s1 = G.q1 = G.s2 = G.q2 = 0; G.w = 0; }   /* a fresh hand: the wobble is measured anew, not carried over from the pick-up */
      return false;
    }
    const far = Math.max(TA.rest === null ? 0 : Math.abs(tip - TA.rest), RA.rest === null ? 0 : Math.abs(roll - RA.rest));
    /* turned to someone: during a tilt the phone also turned about the vertical by more than TURN_DEG and by more than the tilt
       itself (a deliberate roll of 41 degrees turned it only 13; turning to someone turned it 75 while the wrist rolled 17). The
       tilt was the turn's, not the hand's: put back what it pushed, and wait for the phone to settle where it now faces */
    if ((RA.on || TA.on) && Math.abs(yaw - (G.yaw0 ?? yaw)) > Math.max(T.TURN_DEG, 1.2 * far)) { undo(true); restart('settle'); return false; }
    /* put away or flung: a tilt past FAR_DEG, or turning faster than FLING (the pocket recording: 94 degrees at up to 325 degrees a
       second; no deliberate tilt in six recordings passed 42 degrees or 111 a second). At once, not after OUT_MS */
    if (far > T.FAR_DEG || G.spd > T.FLING) { if (RA.on || TA.on || t - (G.ended || -1e9) < 800) undo(true); restart('settle'); return false; }
    if (!RA.on && !TA.on && Math.abs(yawRate) > T.TURN_RATE) { restart('settle'); return false; }   /* turning, with nothing steering: no tilt may start until it stops */
    /* the phone moved, not tilted: swung beyond REPOS_DEG (or POSE_DEG into another way of holding) AND come to rest out there for
       OUT_MS (deliberate tilts in the recording were held up to 2 s before coming back). A swing that comes back toward rest was a tilt, however big, and keeps what it pushed (the first recording:
       deliberate tilts reached 25 to 30 degrees and returned, and the old rule undid them) */
    const out = far > T.REPOS_DEG || (pose !== G.pose && G.pose >= 0 && far > T.POSE_DEG);
    if (!out) G.out = 0;
    else if (G.spd > T.SETTLE_SPEED) G.out = t;
    else if (!G.out) G.out = t;
    else if (t - G.out > T.OUT_MS) { G.out = 0; restart('ready'); G.pose = pose; return false; }   /* kept out there: rest here from now on, and keep what the tilt did (29 December 2026: a slow, steady roll held past 22 degrees was undone, and the jitter jumped back) */   /* kept still out there: the phone was put somewhere new. Put back what the swing pushed, and rest here */
    return true;
  }
  let lastT = 0, mud = 0, seen = true;
  /* the tilt steers only while most of the machine is on screen; scrolled away, both tilts let go */
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { seen = e.intersectionRatio > .4; if (!seen) { for (const A of [RA, TA]) { A.on = false; A.rest = null; } G.state = 'settle'; G.since = performance.now(); } }, { threshold: [0, .4, .8] }).observe(stage);
  let nEv = 0, nFr = 0, driveMs = 0;
  function tick(t) {
    requestAnimationFrame(tick); nFr++;
    if (!got || !stage.drive || !stage.state) return;
    const dt = lastT ? (t - lastT) / 1000 : 0; lastT = t;
    const roll = sg, tip = b0 - sb;
    ph.style.transform = 'rotate(' + (Math.max(-T.ROLL, Math.min(T.ROLL, roll)) * 1.2).toFixed(1) + 'deg) scaleY(' + (1 - Math.max(-T.TIP, Math.min(T.TIP, tip)) / T.TIP * .12).toFixed(3) + ')';
    const s = stage.state();
    if (locked) { out.textContent = 'Locked · tilting does nothing'; return; }
    if (!seen) { out.textContent = 'Watching'; return; }   /* scrolled away: tilting does nothing */
    if (!guard(t, dt, tip, roll)) { out.textContent = 'Watching'; return; }   /* being picked up, moved, walked with: tilting does nothing yet */
    const a = clutch(TA, tip, rTip, T.TIP, s.at, t, dt), jf = clutch(RA, roll, rRoll, T.ROLL, stage.toF(s.jit), t, dt);   /* as on the desktop: up and down the print, across the jitter */
    out.textContent = ((T.PUSH ? t - Math.max(RA.pushed || 0, TA.pushed || 0) < 500 : RA.on || TA.on) ? 'Steering' : 'Watching') + ' · roll ' + roll.toFixed(0) + '° · tip ' + tip.toFixed(0) + '°' + (gyro ? ' · gyro' : '');
    if (a === null && jf === null) return;   /* watching: the print carries on by itself */
    /* the jitter in 200 steps, re-muddled as often as the phone keeps up: never sooner than one and a half times the
       last muddle took, so the print's own motion always gets frames */
    let j = s.jit;
    if (jf !== null) { const jq = stage.toJ(Math.round(jf * T.JSTEPS) / T.JSTEPS); if (Math.abs(stage.toF(jq) - stage.toF(s.jit)) > 1 / 2000 && t - mud > Math.max(16, s.muddleMs * 1.5)) { j = jq; mud = t; } }
    const d0 = performance.now(); stage.drive(a === null ? s.at : a, j, true); driveMs += (performance.now() - d0 - driveMs) * .2;
  }
  requestAnimationFrame(tick);
  if (typeof DeviceOrientationEvent === 'undefined') out.textContent = 'No tilt sensors: it prints by itself.';
  else if (typeof DeviceOrientationEvent.requestPermission === 'function') {
    /* iPhone: motion access is only given in answer to a touch. Safari sends no click for a tap on plain content, so
       ask at the end of any touch (or a click, for a mouse), and ask for orientation and motion in the same moment:
       a second request made after waiting for the first is no longer counted as part of the touch */
    listen();   /* in case it is already allowed */
    /* a word for iPhone users: why the page asks, and a button that asks. A tap on the machine asks too */
    const allow = document.querySelector('.tiltask');
    const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);   /* the note names the iPhone, so only iPhones and iPads see it */
    setTimeout(() => { if (!got) { out.textContent = IOS ? 'Tilt is off until you allow it.' : 'Tap the print to steer it by tilting.'; if (allow && IOS) allow.hidden = false; } }, 400);
    if (allow) allow.addEventListener('click', (e) => { e.stopPropagation(); allow.hidden = true; ask(); });
    let asking = false;
    const ask = () => {
      if (asking || got) return; asking = true;
      const reqs = [DeviceOrientationEvent.requestPermission()];
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') reqs.push(DeviceMotionEvent.requestPermission());
      Promise.allSettled(reqs).then((rs) => {
        const r = rs[0].status === 'fulfilled' ? rs[0].value : 'error';
        if (r !== 'granted') {
          asking = false;
          out.textContent = r === 'denied' ? 'Tilt was refused, so the print carries on by itself. To allow it, close this tab, open the page again, and tap Allow.' : 'Tilt could not be switched on (' + (rs[0].reason && rs[0].reason.name || r) + '). Tap again.';
          return;
        }
        tapArea.removeEventListener('touchend', ask); tapArea.removeEventListener('click', ask); listen();
        out.textContent = 'Tilt on.'; if (allow) allow.hidden = true;
        setTimeout(() => { if (!got) out.textContent = 'Tilt is allowed but no readings arrive: the print carries on by itself.'; }, 2500);
      });
    };
    const tapArea = document.querySelector('.band'); tapArea.addEventListener('touchend', ask); tapArea.addEventListener('click', ask);   /* only taps on the machine ask, never a link elsewhere */
  } else {
    listen();
    setTimeout(() => { if (!got) out.textContent = 'No tilt readings: the print carries on by itself.'; }, 2500);
  }
  /* the tuner (/lab/m/tune/, 24 December 2026): for screen-recording real sessions on a phone. Along the bottom: the scenario
     being acted out (tap one, so the recording says what it shows), the guard's reading of the hand, a chart of the last
     eight seconds, the guard's thresholds as sliders, and Copy log / Copy settings to paste back into the chat */
  if (TUNE) {
    const SL = [['SETTLE_MS', 'Settled after steady for (ms)', 200, 2000, 50], ['SETTLE_SPEED', 'Steady means slower than (°/s)', 5, 60, 1],
                ['REPOS_DEG', 'Moved, not tilted: a swing past (°)', 10, 60, 1], ['POSE_DEG', 'Change of grip counts past (°)', 8, 60, 1], ['OUT_MS', '…once kept out there for (ms)', 500, 8000, 250],
                ['ENGAGE_DEG', 'Dead zone at least (°)', 3, 15, .5], ['ZONE_K', 'Dead zone × hand wobble', 1, 6, .25], ['W_CAP', 'Wobble counted up to (°)', 1, 8, .25],
                ['REST_MS', 'New rest after held still (ms)', 500, 8000, 250], ['CROSS_MS', 'After one tilt ends, the other waits (ms)', 0, 1500, 50], ['TURN_DEG', 'Turned to someone: turned past (°)', 10, 90, 1], ['FAR_DEG', 'Put away: a tilt past (°)', 30, 120, 1], ['FLING', '…or turning faster than (°/s)', 60, 400, 10], ['TURN_RATE', 'Turning, no tilts start, faster than (°/s)', 10, 120, 1], ['SHOVE', 'Pause when shoved past (m/s²)', .5, 6, .1], ['SPIN', 'Pause when spun past (°/s)', 60, 500, 10],
                ['TIP', 'Tip for the whole print (° each way)', 5, 40, 1], ['ROLL', 'Roll for the whole jitter (° each way)', 5, 40, 1], ['SMOOTH', 'Smoothing (lower is smoother)', .1, 2, .05]];
    const SCN = ['Lying down', 'Sitting', 'Standing', 'Walking', 'Showing someone', 'Handing over', 'Pocket to hand', 'On a table', 'Bus or car', 'Stairs', 'One hand, thumb scrolling', 'Landscape'];
    const POSES = ['flat', 'in hand', 'upright', 'over face', 'on its side'];
    let label = '—';
    const p = document.createElement('div'); p.className = 'tune';
    /* a slim bar by default (Yarden, 24 December 2026: the panel hid the vase): Record, the time, and Details to open the rest.
       Folded away, the readings and the chart are still drawn, off screen, so a recording carries them either way */
    p.classList.add('min');
    p.innerHTML = '<div class="tune-head"><span class="tape">Tuner</span><button type="button" class="rec-go"><i></i><span>Record</span></button><span class="rec-t"></span><button type="button" class="tune-min">Details</button></div>'
      + '<div class="rec-done" hidden><label><span>What were you doing?</span><textarea class="rec-what" rows="3" placeholder="Standing, showing a friend, then walking off"></textarea></label>'
      + '<div class="tune-foot"><button type="button" class="rec-send">Send to Claude</button><button type="button" class="rec-save">Save files</button><button type="button" class="rec-drop">Discard</button></div></div>'
      + '<div class="tune-body"><b class="tune-lab">—</b><div class="tune-scn">' + SCN.map((x) => '<button type="button" data-s="' + x + '">' + x + '</button>').join('') + '</div><pre class="tune-ro"></pre><canvas class="tune-cv"></canvas>'
      + '<details class="tune-set"><summary>Settings</summary>' + SL.map(([k, l, a, z, st]) => '<label><span>' + l + ' <b data-v="' + k + '"></b></span><input type="range" data-k="' + k + '" min="' + a + '" max="' + z + '" step="' + st + '" value="' + T[k] + '"></label>').join('') + '</details>'
      + '<div class="tune-foot"><button type="button" class="tune-log">Copy log</button><button type="button" class="tune-copy">Copy settings</button></div></div><span class="tune-msg"></span>';
    document.body.appendChild(p);
    const show = () => p.querySelectorAll('[data-v]').forEach((e) => { e.textContent = T[e.dataset.v]; });
    show();
    p.addEventListener('input', (e) => { const k = e.target.dataset.k; if (!k) return; T[k] = +e.target.value; if (k === 'SMOOTH') { fb = euro(T.SMOOTH, .02, 1); fg = euro(T.SMOOTH, .02, 1); } show(); });
    const LOG = [], WIN = 8000, T0 = performance.now();
    p.querySelector('.tune-scn').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (!b) return;
      label = label === b.dataset.s ? '—' : b.dataset.s; p.querySelector('.tune-lab').textContent = label;
      p.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', x.dataset.s === label)); LOG.push({ t: performance.now(), mark: label }); });
    p.querySelector('.tune-min').addEventListener('click', (e) => { p.classList.toggle('min'); e.target.textContent = p.classList.contains('min') ? 'Details' : 'Fold'; });
    const say = (m) => { const msg = p.querySelector('.tune-msg'); msg.textContent = m; setTimeout(() => { msg.textContent = ''; }, 2500); };
    const copy = (txt, done) => (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => say(done), () => say('Could not copy'));
    p.querySelector('.tune-copy').addEventListener('click', () => copy(JSON.stringify(Object.fromEntries(SL.map(([k]) => [k, T[k]]))), 'Settings copied'));
    p.querySelector('.tune-log').addEventListener('click', () => copy('t,scenario,state,pose,tilt,tip,roll,rest_tip,rest_roll,wobble,zone,speed,shove,spin,tipstate,rollstate,print,jitter,event\n'
      + LOG.filter((r) => !r.mark).map((r) => [Math.round(r.t - T0), r.lab, r.gs, POSES[r.pose] || '', r.tilt.toFixed(1), r.ft.toFixed(1), r.fr.toFixed(1), r.rt == null ? '' : r.rt.toFixed(1), r.rr == null ? '' : r.rr.toFixed(1), r.w.toFixed(2), r.ez.toFixed(1), r.spd.toFixed(0), r.sh.toFixed(2), r.sp.toFixed(0), r.ts, r.rs, r.at.toFixed(3), r.jf.toFixed(3), r.ev || ''].join(',')).join('\n'), 'Log copied (last 60 s)'));
    /* each frame: a line of readings and the chart. Two lanes, tip then roll: the smoothed angle (ink), where it rests (blue),
       the dead zone around rest (blue band), the print or the jitter (red, bottom to top). Shading behind: grey while the guard
       waits for the hand to settle, pink while it pauses for a shove or a spin, yellow while that tilt steers. A red tick where a
       swing was taken for moving the phone and its push was undone */
    const cv = p.querySelector('.tune-cv'), ro = p.querySelector('.tune-ro'), g = cv.getContext('2d');
    const stOf = (A) => A.on ? 'S' : 'W';
    let lastEv = null;
    function rec(now) {
      requestAnimationFrame(rec);
      const s = stage.state ? stage.state() : { at: 0, jit: 0 };
      const ev = G.ev && G.ev !== lastEv ? (lastEv = G.ev, G.ev[0]) : '';
      const row = { t: now, lab: label, gs: G.state, pose: G.now, tilt: sb, ft: b0 === null ? 0 : b0 - sb, fr: sg, rt: TA.rest, rr: RA.rest, w: G.w, ez: G.ez || Math.max(T.ENGAGE_DEG, T.ZONE_K * G.w), spd: G.spd, sh: shove, sp: spin, ts: stOf(TA), rs: stOf(RA), at: s.at, jf: stage.toF ? stage.toF(s.jit) : 0, ev };
      LOG.push(row); while (LOG.length && LOG[0].t < now - 60000) LOG.shift();
      ro.textContent = 'guard ' + G.state.toUpperCase().padEnd(7) + ' held ' + (POSES[G.now] || '–').padEnd(11) + ' from flat ' + sb.toFixed(0).padStart(4) + '°' + (gyro ? '  gyro' : '  no gyro') + '\n'
        + 'wobble ' + G.w.toFixed(1) + '°  zone ' + row.ez.toFixed(1) + '°  speed ' + G.spd.toFixed(0).padStart(3) + '°/s  shove ' + shove.toFixed(1) + '  spin ' + spin.toFixed(0) + '\n'
        + 'TIP  ' + row.ft.toFixed(1).padStart(6) + ' rest ' + (TA.rest == null ? '   –' : TA.rest.toFixed(1).padStart(5)) + ' ' + row.ts + '  print  ' + (s.at * 100).toFixed(0).padStart(3) + '%\n'
        + 'ROLL ' + row.fr.toFixed(1).padStart(6) + ' rest ' + (RA.rest == null ? '   –' : RA.rest.toFixed(1).padStart(5)) + ' ' + row.rs + '  jitter ' + (row.jf * 100).toFixed(0).padStart(3) + '%';
      const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1);
      if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
      const X = (t) => W - (now - t) / WIN * W, h = (H - 8) / 2;
      const lanes = [[0, 'ft', 'rt', 'ts', 'at', 'TIP / PRINT'], [h + 8, 'fr', 'rr', 'rs', 'jf', 'ROLL / JITTER']];   /* the tip as the clutch sees it (positive: top toward you) */
      const rows = LOG.filter((r) => !r.mark && r.t > now - WIN);
      lanes.forEach(([y0, ang, rk, sk, val, name]) => {
        g.fillStyle = '#ffffff'; g.fillRect(0, y0, W, h);
        for (const r of rows) { const c = r.gs === 'settle' ? 'rgba(38,36,34,.12)' : r.gs === 'moving' ? 'rgba(229,50,43,.18)' : r[sk] === 'S' ? 'rgba(242,194,0,.40)' : null; if (c) { g.fillStyle = c; g.fillRect(X(r.t) - 2, y0, 4, h); } }
        const span = 40, Ya = (v) => y0 + h / 2 - Math.max(-1, Math.min(1, v / span)) * h / 2, Yv = (v) => y0 + h - v * h;
        const mid = rows.length ? rows[rows.length - 1][ang] : 0;   /* the lane is centred on the latest angle, so any way of holding fits */
        const rel = (v) => Ya(v - mid);
        for (const r of rows) { const rest = r[rk]; if (rest == null) continue; g.fillStyle = 'rgba(31,79,160,.10)'; const a = rel(rest + r.ez), b = rel(rest - r.ez); g.fillRect(X(r.t) - 1.5, Math.min(a, b), 3, Math.abs(b - a)); }
        const line = (get, col, lw, Y) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); let on = false; for (const r of rows) { const v = get(r); if (v == null) { on = false; continue; } const x = X(r.t), y = Y(v); on ? g.lineTo(x, y) : g.moveTo(x, y); on = true; } g.stroke(); };
        line((r) => r[rk], '#1F4FA0', 1.2, rel);
        line((r) => r[ang], '#262422', 1.6, rel);
        line((r) => r[val], '#E5322B', 1.6, Yv);
        for (const r of rows) if (r.ev) { g.fillStyle = '#E5322B'; g.fillRect(X(r.t) - 1, y0, 2, h); }
        g.fillStyle = '#262422'; g.font = '500 10px IBM Plex Mono, monospace'; g.fillText(name + '  ±' + span + '°', 4, y0 + 11);
        g.strokeStyle = '#262422'; g.lineWidth = 1; g.strokeRect(.5, y0 + .5, W - 1, h - 1);
      });
      for (const m of LOG) if (m.mark && m.t > now - WIN) { g.fillStyle = '#262422'; g.fillRect(X(m.t) - .5, 0, 1, H); g.font = '700 10px IBM Plex Mono, monospace'; g.fillText(m.mark, X(m.t) + 3, H - 4); }
    }
    requestAnimationFrame(rec);
    /* Record: films what the page draws (the muddler, the readings and the chart, composed into one picture, since a phone's
       browser cannot film its own screen) and keeps every sensor reading at full rate with the guard's state each frame.
       Stop, say what you were doing, and Send to Claude shares the video and the readings as two files through the phone's
       share sheet (pick the Claude app), or Save files downloads them. Nothing leaves the phone unless one of those is pressed */
    const R = { on: false, t0: 0, rec: null, chunks: [], raw: [], frames: [], cv: null, g: null, files: null, timer: 0 };
    const goBtn = p.querySelector('.rec-go'), tEl = p.querySelector('.rec-t'), done = p.querySelector('.rec-done');
    const onO = (e) => { if (R.on) R.raw.push(['o', Math.round(performance.now() - R.t0), e.alpha == null ? null : +e.alpha.toFixed(2), e.beta == null ? null : +e.beta.toFixed(2), e.gamma == null ? null : +e.gamma.toFixed(2)]); };
    const onM = (e) => { if (!R.on) return; const a = e.accelerationIncludingGravity || {}, l = e.acceleration || {}, r = e.rotationRate || {}, f = (v) => v == null ? null : +(+v).toFixed(3);
      R.raw.push(['m', Math.round(performance.now() - R.t0), f(a.x), f(a.y), f(a.z), f(l.x), f(l.y), f(l.z), f(r.alpha), f(r.beta), f(r.gamma), e.interval]); };
    addEventListener('deviceorientation', onO); addEventListener('devicemotion', onM);
    const W2 = 540, H2 = 960;
    function compose() {   /* one frame of the film: the muddler on top, then the readings and the chart, then the time and the label */
      const g2 = R.g; g2.fillStyle = '#ffffff'; g2.fillRect(0, 0, W2, H2);
      const sr = stage.getBoundingClientRect(), k = Math.min(W2 / sr.width, 560 / sr.height), dw = sr.width * k, dh = sr.height * k, dx = (W2 - dw) / 2;
      for (const c of stage.querySelectorAll('canvas')) try { g2.drawImage(c, dx, 0, dw, dh); } catch (e) {}
      g2.fillStyle = '#262422'; g2.font = '500 15px IBM Plex Mono, monospace';
      ro.textContent.split('\n').forEach((ln, i) => g2.fillText(ln, 14, 590 + i * 20));
      try { g2.drawImage(cv, 10, 680, W2 - 20, 230); } catch (e) {}
      g2.font = '700 16px IBM Plex Mono, monospace'; g2.fillText(((performance.now() - R.t0) / 1000).toFixed(1) + ' s', 14, 945);
      g2.font = '500 14px IBM Plex Mono, monospace'; g2.fillText(label === '—' ? '' : label, 120, 945);
    }
    function frame() { if (!R.on) return; requestAnimationFrame(frame); compose(); const r = LOG[LOG.length - 1];
      if (r && !r.mark) R.frames.push([Math.round(r.t - R.t0), r.gs, r.pose, +r.tilt.toFixed(2), +r.ft.toFixed(2), +r.fr.toFixed(2), r.rt == null ? null : +r.rt.toFixed(2), r.rr == null ? null : +r.rr.toFixed(2), +r.w.toFixed(2), +r.ez.toFixed(2), +r.spd.toFixed(1), +r.sh.toFixed(2), +r.sp.toFixed(1), r.ts, r.rs, +r.at.toFixed(4), +r.jf.toFixed(4), r.ev || '', r.lab]); }
    const fmt = () => ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
    function start() {
      if (!R.cv) { R.cv = document.createElement('canvas'); R.cv.width = W2; R.cv.height = H2; R.g = R.cv.getContext('2d'); }
      R.on = true; R.t0 = performance.now(); R.raw = []; R.frames = []; R.chunks = []; R.files = null; done.hidden = true;
      R.startedAt = new Date(); compose();
      const mime = fmt();
      if (mime && R.cv.captureStream) { R.rec = new MediaRecorder(R.cv.captureStream(30), { mimeType: mime, videoBitsPerSecond: 2500000 }); R.rec.ondataavailable = (e) => { if (e.data.size) R.chunks.push(e.data); }; R.rec.start(1000); } else R.rec = null;
      requestAnimationFrame(frame);
      goBtn.classList.add('on'); goBtn.querySelector('span').textContent = 'Stop';
      R.timer = setInterval(() => { const s = (performance.now() - R.t0) / 1000; tEl.textContent = Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') + (R.rec ? '' : '  (readings only: this browser cannot film)'); if (s > 300) stop(); }, 250);
    }
    function stop() {
      if (!R.on) return; R.on = false; clearInterval(R.timer); goBtn.classList.remove('on'); goBtn.querySelector('span').textContent = 'Record';
      const finish = () => {
        const stamp = R.startedAt.toISOString().slice(0, 16).replace(/[-:T]/g, '').replace(/^(\d{8})/, '$1-'), name = 'muddler-' + stamp;
        const files = [];
        if (R.chunks.length) { const type = R.chunks[0].type || fmt(); files.push(new File(R.chunks, name + (/mp4/.test(type) ? '.mp4' : '.webm'), { type: type.split(';')[0] })); }
        R.files = { name, files, secs: (performance.now() - R.t0) / 1000 };
        done.hidden = false; tEl.textContent = 'Recorded ' + R.files.secs.toFixed(0) + ' s, ' + R.raw.length + ' sensor readings' + (files.length ? '' : ', no video');
        p.querySelector('.rec-what').focus();
      };
      if (R.rec && R.rec.state !== 'inactive') { R.rec.onstop = finish; R.rec.stop(); } else finish();
    }
    function packet() {   /* the readings as one JSON file, with what was said about them */
      const what = p.querySelector('.rec-what').value.trim();
      const data = { what, recorded: R.startedAt.toISOString(), seconds: +R.files.secs.toFixed(1), page: location.pathname, device: { ua: navigator.userAgent, screen: [screen.width, screen.height], dpr: devicePixelRatio, gyro: gyro > 0 },
        settings: Object.fromEntries(SL.map(([k]) => [k, T[k]])),
        columns: { o: 't_ms, alpha, beta, gamma  (deviceorientation, degrees)', m: 't_ms, ax, ay, az (with gravity, m/s²), lx, ly, lz (without), rot_alpha, rot_beta, rot_gamma (°/s), interval_ms  (devicemotion)',
          frames: 't_ms, guard, pose(0 flat 1 hand 2 upright 3 over 4 side), tilt_from_flat, tip, roll, rest_tip, rest_roll, wobble, zone, speed, shove, spin, tip_state, roll_state, print, jitter, event, label' },
        raw: R.raw, frames: R.frames };
      return { what, files: [...R.files.files, new File([JSON.stringify(data)], R.files.name + '-readings.txt', { type: 'text/plain' })   /* JSON inside, but named .txt: Android's share sheet refuses .json files */] };
    }
    goBtn.addEventListener('click', () => R.on ? stop() : start());
    p.querySelector('.rec-send').addEventListener('click', async () => {
      const k = packet(), share = { files: k.files, title: 'Muddler recording', text: 'Muddler tuner recording' + (k.what ? ': ' + k.what : '') };
      if (navigator.canShare && navigator.canShare({ files: k.files })) { try { await navigator.share(share); say('Shared'); } catch (e) { if (e.name !== 'AbortError') say('Could not share: try Save files'); } }
      else { say('This browser cannot share files: saving them instead'); save(k.files); }
    });
    const save = (files) => files.forEach((f, i) => setTimeout(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, i * 600));
    p.querySelector('.rec-save').addEventListener('click', () => save(packet().files));
    p.querySelector('.rec-drop').addEventListener('click', () => { R.files = null; done.hidden = true; tEl.textContent = ''; p.querySelector('.rec-what').value = ''; });
  }
}
"""
page = (('<title>Muddler tilt test</title>\n<meta name="robots" content="noindex">' if os.environ.get('MOBILE') == '1' else '<title>Home motion study</title>') + '\n<meta name="claude:viewport-fit-sides" content="cover">\n'
        '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="%s" rel="stylesheet">\n<style>%s</style>\n%s\n<script>%s\n%s</script>\n') % (
    font, CSS, app, JS, orphans)
os.makedirs(os.path.join(OUT, 'img', 'site'), exist_ok=True)
files = {}
for f in set(re.findall(r'src="(img/[^"]+)"', page)):
    os.makedirs(os.path.dirname(os.path.join(OUT, f)), exist_ok=True)   # img/site/, img/crop/, ...
    shutil.copy(os.path.join(V, f), os.path.join(OUT, f)); files[f] = os.path.join(OUT, f)
open(os.path.join(OUT, 'index.html'), 'w').write(page)
TOOLPATH = os.environ.get('TOOLPATH')  # moves.json from the bowl's G-code
NOZZLE = os.environ.get('NOZZLE', '0.8')  # the nozzle the toolpath was sliced for
MOBILE = os.environ.get('MOBILE') == '1'   # 1: the hidden phone test page, the machine alone, steered by tilting
LOOK = os.environ.get('LOOK', 'grey')      # the look it opens with
SWITCH = os.environ.get('SWITCH', '1')     # 0: the site as it would ship, no look switcher
SCALE = os.environ.get('SCALE', 'lin')     # log: the jitter gauge on a log scale (a hidden test page)
DECADES = int(os.environ.get('DECADES', '2'))   # how many tenfold steps the log scale spans below 1%
if MOBILE:
    page = page.replace('data-src="bowl.json"', 'data-mobile="1" data-src="bowl.json"')
page = page.replace('data-src="bowl.json"', 'data-nozzle="%s" data-look="%s" data-switch="%s" data-scale="%s" data-decades="%d" data-src="bowl.json"' % (NOZZLE, LOOK, SWITCH, SCALE, DECADES))
if SCALE == 'log':   # the gauge's labels: one per decade, where the log scale puts them (the ends snap over 4% each)
    ticks = ''.join('<span style="top:%.2f%%">%s%%</span>' % (100 - (4 + 92 * (DECADES - k) / DECADES), ('%.4f' % 10 ** -k).rstrip('0').rstrip('.')) for k in range(1, DECADES))
    page = page.replace('<span>1%</span><span>0.5%</span><span>0%</span>', '<span>1%</span>' + ticks + '<span style="top:100%">0%</span>')
open(os.path.join(OUT, 'index.html'), 'w').write(page)
def pack(toolpath, name):
    """A toolpath's moves.json packed into <name> beside the page; returns its versioned address."""
    import hashlib  # a version in the address, so a new toolpath is never served from the browser's cache
    import gzip, numpy as np   # packed: int32 columns, X, Y and E as differences, gzipped (see load() in the page)
    d = json.load(open(toolpath)); F = np.concatenate([np.array(f, np.int32).reshape(-1, 4) for z, f in d])
    e = F[:, 3]; has = e >= 0
    cols = [np.array([len(d), len(F), int(has.sum())], np.int32), np.array([z for z, f in d], np.int32), np.array([len(f) // 4 for z, f in d], np.int32),
            np.diff(F[:, 1], prepend=0).astype(np.int32), np.diff(F[:, 2], prepend=0).astype(np.int32), np.diff(e[has], prepend=0).astype(np.int32)]
    raw = b''.join(c.tobytes() for c in cols) + ((F[:, 0] & 3) | (has * 4)).astype(np.uint8).tobytes()
    import base64   # as base64 text: the artifact host serves no binary data files
    open(os.path.join(OUT, name), 'wb').write(base64.b64encode(gzip.compress(raw, 9, mtime=0)))
    files[name] = os.path.join(OUT, name)
    return '/%s?v=%s' % (name, hashlib.sha256(raw).hexdigest()[:10])
if TOOLPATH:
    page = page.replace('data-src="bowl.json"', 'data-src="%s"' % pack(TOOLPATH, 'bowl.txt'))
    # phones only (Yarden, 19 December 2026): another piece, with its own nozzle, in place of the bowl
    if os.environ.get('TOOLPATH_PHONE'):
        page = page.replace('data-src="/bowl.txt', 'data-nozzle-phone="%s" data-src-phone="%s" data-src="/bowl.txt' % (os.environ.get('NOZZLE_PHONE', NOZZLE), pack(os.environ['TOOLPATH_PHONE'], 'vase.txt')), 1)
    open(os.path.join(OUT, 'index.html'), 'w').write(page)
json.dump(files, open(os.path.join(OUT, 'files.json'), 'w'))
print(len(page), 'bytes;', len(files), 'pictures')
