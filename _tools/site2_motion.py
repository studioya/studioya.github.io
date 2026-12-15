#!/usr/bin/env python3
"""Website 2.0 home, two motion studies for the hero, on one prototype page with a switch:
  glaze: the laser-glazed tiles start as bare clay; a laser rasters the glaze in line by line, then the visitor can glaze by dragging.
  nest:  the G-code muddler bowl prints itself, layer by layer, its coordinates jittered the way the project's script did.
Both run once, stop under prefers-reduced-motion, and never hold up the page.

Usage: site2_motion.py <site/v2 folder> <old-site folder (site_media.json)> <out folder>   (writes index.html and img/ for an artifact)"""
import json, os, re, shutil, sys
V, SRC, OUT = sys.argv[1:4]
media = json.load(open(os.path.join(SRC, 'site_media.json')))['media']
h = open(os.path.join(V, 'index.html')).read()
css = re.search(r'<style>([\s\S]*?)</style>', h).group(1)
font = re.search(r'<link href="(https://fonts[^"]+)"', h).group(1)
app = re.search(r'(<div id="app">[\s\S]*?)\n<script>', h).group(1)
orphans = re.search(r'<script>([\s\S]*?)</script>\s*</body>', h).group(1)
fig = re.search(r'<figure><img src="/img/site/([A-Z]\d+)\.(jpg|png)"[\s\S]*?</figure>', app)
hero, ext = fig.group(1), fig.group(2)
W0, H0 = media[hero]['w'], media[hero]['h']
stage = ('<figure class="stage" style="aspect-ratio:%d/%d" data-src="img/site/%s.%s">'
         '<canvas class="c0" aria-hidden="true"></canvas><canvas class="c1" aria-hidden="true"></canvas>'
         '<img class="still" src="img/site/%s.%s" alt="Laser-glazed ceramic tiles from the M.Des thesis">'
         '<figcaption class="credit">Photo: Niv Vaknin</figcaption></figure>'
         '<div class="readout"><span class="ro" aria-live="off">READY</span><button type="button" class="again">Run again</button></div>') % (W0, H0, hero, ext, hero, ext)
app = app.replace(fig.group(0), '<div class="motion">' + stage + '</div>')
app = app.replace('src="/img/site/', 'src="img/site/').replace('src="/img/', 'src="img/')
bar = ('<div class="proto"><span>Motion study</span><div role="group" aria-label="Hero motion">'
       '<button type="button" data-m="glaze" aria-pressed="true">Glaze the tiles</button>'
       '<button type="button" data-m="nest" aria-pressed="false">Printed nest</button></div>'
       '<span class="note">A prototype of the home page; its links don\'t lead anywhere yet.</span></div>')
CSS = css + r"""
/* VOICE  his own site: work, quiet; the motion is the only loud thing
   IDEA   the hero is a machine at work: a laser glazing clay, or a printer laying a muddled bowl
   PICTURE the hero canvas: the tiles glazing line by line, or the nest printing layer by layer
   COLOUR white with grain, ink #262422, muted #5F5A52, the laser's red #E5322B only while it fires
   TYPE   EB Garamond + IBM Plex Mono, from his design system
   LAYOUT laptop: text left, machine right; phone: text, then the machine */
:root { color-scheme: light; }
html, body { background: #FFFFFF; }
.proto { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; padding: 10px max(5vw,16px,env(safe-area-inset-left,0px)); background: #262422; color: #FFFFFF; font: 500 13px/1.3 var(--mono); }
.proto [role=group] { display: flex; gap: 6px; flex-wrap: wrap; }
.proto button { font: 500 13px/1 var(--mono); color: #FFFFFF; background: transparent; border: 1px solid rgba(255,255,255,.6); padding: 8px 12px; min-height: 36px; cursor: pointer; }
.proto button[aria-pressed=true] { background: #FFFFFF; color: #262422; border-color: #FFFFFF; }
.proto .note { color: rgba(255,255,255,.7); font-weight: 400; }
.motion { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.stage { position: relative; margin: 0; width: 100%; background: #f1e9dc; overflow: hidden; touch-action: pan-y; }
.stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.stage .c1 { pointer-events: none; }
.stage .still { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; }
.stage.nojs .still { opacity: 1; }
.stage[data-m=nest] { background: #FFFFFF; outline: 1px solid rgba(38,36,34,.18); }
.stage[data-m=nest] .credit { display: none; }
.stage[data-m=glaze] { cursor: crosshair; }
.readout { display: flex; justify-content: space-between; align-items: center; gap: 12px; font: 500 12px/1.3 var(--mono); color: var(--muted); }
.readout .ro { font-variant-numeric: tabular-nums; }
.readout .ro b { color: #E5322B; font-weight: 700; }
.again { white-space: nowrap; flex: none; font: 500 12px/1 var(--mono); color: var(--ink); background: transparent; border: 1px solid var(--ink); padding: 0 10px; min-height: 32px; cursor: pointer; }
.again:focus-visible, .proto button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
"""
JS = r"""
{
  const stage = document.querySelector('.stage'), c0 = stage.querySelector('.c0'), c1 = stage.querySelector('.c1');
  const ro = document.querySelector('.readout .ro'), again = document.querySelector('.again');
  const still = new Image(); still.src = stage.dataset.src;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let mode = (location.hash === '#nest') ? 'nest' : 'glaze', raf = 0, W = 0, H = 0, dpr = 1, x0, x1, clay, glazed, done = false;
  const g0 = c0.getContext('2d'), g1 = c1.getContext('2d');
  function size() {
    const r = stage.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height;
    for (const c of [c0, c1]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    g0.setTransform(dpr, 0, 0, dpr, 0, 0); g1.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function say(t) { ro.innerHTML = t; }
  function dot(x, y) {
    g1.clearRect(0, 0, W, H);
    g1.beginPath(); g1.arc(x, y, 9, 0, 7); g1.fillStyle = 'rgba(229,50,43,.18)'; g1.fill();
    g1.beginPath(); g1.arc(x, y, 3.5, 0, 7); g1.fillStyle = '#E5322B'; g1.fill();
  }
  /* glaze: the photo as bare clay, then the laser rasters the glaze back in, boustrophedon, one 6px line at a time */
  function makeClay() {
    const c = document.createElement('canvas'); c.width = c0.width; c.height = c0.height;
    const g = c.getContext('2d'); g.drawImage(still, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const l = (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / 255, k = .62 + .38 * l;
      p[i] = 232 * k; p[i + 1] = 214 * k; p[i + 2] = 190 * k;
    }
    g.putImageData(d, 0, 0); return c;
  }
  function glaze() {
    size(); clay = makeClay(); g0.drawImage(clay, 0, 0, W, H); g1.clearRect(0, 0, W, H);
    if (reduce) { g0.drawImage(still, 0, 0, W, H); say('READY · drag across the tiles'); return; }
    const step = 6, rows = Math.ceil(H / step), per = 5; let row = 0, f = 0;
    const tick = () => {
      const y = row * step, dir = row % 2 ? -1 : 1, a = f / per, b = (f + 1) / per;
      const xa = dir > 0 ? a * W : (1 - b) * W, xb = dir > 0 ? b * W : (1 - a) * W;
      const sx = still.naturalWidth / W, sy = still.naturalHeight / H;
      g0.drawImage(still, xa * sx, y * sy, (xb - xa) * sx, step * sy, xa, y, xb - xa, step);
      const px = dir > 0 ? xb : xa; dot(px, y + step / 2);
      say('<b>LASER ON</b> · line ' + (row + 1) + ' of ' + rows + ' · X ' + Math.round(px) + ' Y ' + Math.round(y));
      if (++f >= per) { f = 0; row++; }
      if (row < rows) raf = requestAnimationFrame(tick); else { g1.clearRect(0, 0, W, H); say('READY · drag across the tiles to glaze them again'); done = true; }
    };
    raf = requestAnimationFrame(tick);
  }
  let drag = false;
  function brush(e) {
    if (mode !== 'glaze' || !drag) return;
    const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, rad = 26;
    g0.save(); g0.beginPath(); g0.arc(x, y, rad, 0, 7); g0.clip(); g0.drawImage(still, 0, 0, W, H); g0.restore();
    dot(x, y); say('<b>LASER ON</b> · X ' + Math.round(x) + ' Y ' + Math.round(y));
  }
  stage.addEventListener('pointerdown', (e) => { if (mode !== 'glaze') return; cancelAnimationFrame(raf); if (!done) { g0.drawImage(clay, 0, 0, W, H); } drag = true; brush(e); });
  stage.addEventListener('pointermove', brush);
  addEventListener('pointerup', () => { if (drag) { drag = false; g1.clearRect(0, 0, W, H); say('READY · drag across the tiles'); } });
  /* nest: a bowl sliced into layers; each layer's points shifted a little and their order jittered, as the G-code muddler did */
  function nest() {
    size(); g0.clearRect(0, 0, W, H); g1.clearRect(0, 0, W, H);
    let s = 20231; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    const L = 64, N = 96, cx = W / 2, base = H * .82, hh = H * .56, R0 = Math.min(W, H) * .12, R1 = Math.min(W, H) * .36, sq = .3;
    const pts = [];
    for (let l = 0; l < L; l++) {
      const z = l / (L - 1), r = R0 + (R1 - R0) * Math.pow(z, .6), j = 1.2 + 6 * z, layer = [];
      for (let n = 0; n < N; n++) { const t = n / N * Math.PI * 2; layer.push([r * Math.cos(t) + (rnd() - .5) * j * 2, r * Math.sin(t) + (rnd() - .5) * j * 2, z]); }
      for (let n = 0; n < N - 1; n++) if (rnd() < .22) { const k = layer[n]; layer[n] = layer[n + 1]; layer[n + 1] = k; }
      layer.push(layer[0]); pts.push(...layer);
    }
    const P = (p) => [cx + p[0], base - p[2] * hh + p[1] * sq];
    g0.strokeStyle = 'rgba(38,36,34,.18)'; g0.lineWidth = 1;
    g0.beginPath(); g0.ellipse(cx, base + 6, R1 * 1.25, R1 * 1.25 * sq, 0, 0, 7); g0.stroke();
    g0.strokeStyle = 'rgba(38,36,34,.62)'; g0.lineWidth = .9; g0.lineJoin = 'round';
    const draw = (a, b) => { g0.beginPath(); let q = P(pts[a]); g0.moveTo(q[0], q[1]); for (let i = a + 1; i <= b; i++) { q = P(pts[i]); g0.lineTo(q[0], q[1]); } g0.stroke(); };
    if (reduce) { draw(0, pts.length - 1); say('G-code muddler · ' + L + ' layers'); return; }
    let i = 0; const per = 34;
    const tick = () => {
      const b = Math.min(i + per, pts.length - 1); draw(i, b); i = b;
      const q = P(pts[i]), p = pts[i];
      g1.clearRect(0, 0, W, H); g1.strokeStyle = '#262422'; g1.lineWidth = 1.2;
      g1.beginPath(); g1.moveTo(q[0], q[1] - 6); g1.lineTo(q[0], q[1] - 40); g1.stroke();
      g1.beginPath(); g1.moveTo(q[0] - 5, q[1] - 14); g1.lineTo(q[0], q[1] - 6); g1.lineTo(q[0] + 5, q[1] - 14); g1.stroke();
      g1.beginPath(); g1.arc(q[0], q[1], 2.6, 0, 7); g1.fillStyle = '#E5322B'; g1.fill();
      say('<b>G1</b> X' + p[0].toFixed(1) + ' Y' + p[1].toFixed(1) + ' Z' + (p[2] * 60).toFixed(1) + ' · layer ' + (Math.floor(i / (N + 1)) + 1) + ' of ' + L);
      if (i < pts.length - 1) raf = requestAnimationFrame(tick); else { g1.clearRect(0, 0, W, H); say('Done · <i>G-code muddler</i>, a bowl printed with its coordinates jittered'); }
    };
    raf = requestAnimationFrame(tick);
  }
  function run() { cancelAnimationFrame(raf); done = false; stage.dataset.m = mode; (mode === 'glaze' ? glaze : nest)(); }
  document.querySelectorAll('.proto [data-m]').forEach((b) => b.addEventListener('click', () => {
    mode = b.dataset.m; document.querySelectorAll('.proto [data-m]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    history.replaceState(null, '', '#' + mode); run();
  }));
  document.querySelectorAll('.proto [data-m]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.m === mode)));
  again.addEventListener('click', run);
  let rt, lw = innerWidth; addEventListener('resize', () => { if (innerWidth === lw) return; lw = innerWidth; clearTimeout(rt); rt = setTimeout(run, 200); });
  /* start when the machine is in view (below the text on a phone), once */
  let seen = false, loaded = false;
  const go = () => { if (seen && loaded) run(); };
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { seen = true; io.disconnect(); go(); } }, {threshold: .4});
  io.observe(stage);
  if (still.complete && still.naturalWidth) { loaded = true; go(); } else { still.onload = () => { loaded = true; go(); }; still.onerror = () => stage.classList.add('nojs'); }
}
"""
page = ('<title>Home motion study</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n'
        '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="%s" rel="stylesheet">\n<style>%s</style>\n%s\n%s\n<script>%s\n%s</script>\n') % (
    font, CSS, bar, app, JS, orphans)
os.makedirs(os.path.join(OUT, 'img', 'site'), exist_ok=True)
files = {}
for f in set(re.findall(r'src="(img/[^"]+)"', page)) | {stage_src for stage_src in re.findall(r'data-src="(img/[^"]+)"', page)}:
    src = os.path.join(V, f)
    shutil.copy(src, os.path.join(OUT, f)); files[f] = os.path.join(OUT, f)
open(os.path.join(OUT, 'index.html'), 'w').write(page)
json.dump(files, open(os.path.join(OUT, 'files.json'), 'w'))
print(len(page), 'bytes;', len(files), 'pictures')
