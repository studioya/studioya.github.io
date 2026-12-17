/* The weaving encoder's bench: the message is set on a canvas, the engine (weave-engine.js) weaves around it, and the
   result is drawn on the graphics card, to turn and save as an STL or as a weaving draft. Nothing leaves the browser. */
(() => {
  const $ = (id) => document.getElementById(id);
  const E = window.WeaveEngine;
  const KEYS = ['text', 'size', 'track', 'angle', 'font', 'fontName', 'weight', 'float', 'L', 'D', 'gap', 'flat', 'wave', 'bump', 'drift', 'seed'];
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
    if (o.font === '__other') o.font = o.fontName.trim() || 'Rubik';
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
    put('track', (o.track > 0 ? '+' : '') + o.track + 'mm');
    $('w_fontNameField').hidden = $('w_font').value !== '__other';
    fontIn(o.font).then(() => { $('w_text').style.fontFamily = '"' + o.font + '", "IBM Plex Sans Hebrew", sans-serif'; $('w_text').style.fontWeight = o.wt; });
    $('w_seedField').hidden = !o.drift;
    for (const r of document.querySelectorAll('.bench input[type=range]')) r.style.setProperty('--p', ((r.value - r.min) / ((r.max - r.min) || 1) * 100).toFixed(1) + '%');
  }

  // a Google Font's stylesheet, added to the page the first time the font is chosen
  const fontsIn = {};
  function fontIn(name) {
    if (name !== 'Rubik') return Promise.resolve();      // every other font is the visitor's own, already installed
    if (!fontsIn[name]) fontsIn[name] = new Promise((done) => {
      const l = document.createElement('link'); l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Rubik:wght@400;700&display=swap';
      l.onload = l.onerror = () => done(); document.head.appendChild(l);
    });
    return fontsIn[name];
  }
  // is a font installed? text in it must measure differently from the browser's fallbacks
  const probe = document.createElement('canvas').getContext('2d');
  function installed(name) {
    if (name === 'Rubik') return true;
    const c = probe, s = 'HANDMADE mmwwlli עבודת יד 0123';
    return ['monospace', 'serif', 'sans-serif'].some((fb) => {
      c.font = '72px ' + fb; const a = c.measureText(s).width;
      c.font = '72px "' + name + '", ' + fb; return c.measureText(s).width !== a;
    });
  }
  // The fonts on this computer, in the menu from the start. Browsers don't give a page the font list without asking, so
  // first the well-known fonts of Windows, macOS and Linux (Hebrew ones included) are tried one by one, and those that
  // are installed go in. Where the browser can list every font (Chrome and Edge), "All my fonts" asks once; after a yes,
  // the whole list comes in by itself on every visit.
  const KNOWN = ['Arial', 'Arial Black', 'Arial Narrow', 'Arial Rounded MT Bold', 'Bahnschrift', 'Bookman Old Style', 'Calibri', 'Cambria', 'Candara',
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
  function fill(names) {
    const g = $('w_fontsHere'), keep = $('w_font').value, have = new Set([...g.children].map((x) => x.value));
    for (const f of names) if (!have.has(f) && f !== 'Rubik') have.add(f);
    const all = [...have].sort((a, b) => a.localeCompare(b));
    g.textContent = '';
    for (const f of all) { const op = document.createElement('option'); op.value = f; op.textContent = f; op.dataset.w = '400,700'; g.appendChild(op); }
    if ([...$('w_font').options].some((x) => x.value === keep)) $('w_font').value = keep;
  }
  async function allFonts() {
    const fams = [...new Set((await window.queryLocalFonts()).map((f) => f.family))];
    fill(fams); $('w_fontsLoad').hidden = true;
  }
  fill([...new Set(KNOWN)].filter(installed));
  if ('queryLocalFonts' in window) {
    $('w_fontsLoad').hidden = false;
    navigator.permissions && navigator.permissions.query({ name: 'local-fonts' }).then((s) => { if (s.state === 'granted') allFonts().catch(() => {}); }).catch(() => {});
  }
  $('w_fontsLoad').addEventListener('click', () => {
    allFonts().then(() => $('w_font').focus()).catch(() => { $('w_fontsLoad').hidden = true; });
  });

  // ---------- the message, set on a canvas: mask.a is the letters' alpha, one byte a pixel ----------
  const tc = document.createElement('canvas'), tx = tc.getContext('2d', { willReadFrequently: true });
  let inkKey = '', inkMask = null;
  async function inker(o) {
    if (!o.text) { S.warn = ''; return null; }
    const c = E.counts(o), key = [o.text, o.size, o.track, o.angle, o.font, o.wt, o.L, c.n].join('|');
    if (key === inkKey) return inkMask;                      // the letters only change with these
    const fam = '"' + o.font + '", "IBM Plex Sans Hebrew", sans-serif', sc = Math.min(3, 1500 / o.L);
    await fontIn(o.font);
    try { await document.fonts.load(o.wt + ' 100px "' + o.font + '"', o.text); } catch (e) { /* the fallback font draws instead */ }
    const W = Math.ceil(o.L * sc);
    tc.width = tc.height = W;
    tx.setTransform(1, 0, 0, 1, 0, 0); tx.clearRect(0, 0, W, W);
    const cx = o.L / 2, cy = (c.n - 1) * c.s / 2, a = o.angle * Math.PI / 180;
    tx.translate(cx * sc, (o.L - cy) * sc); tx.rotate(-a);
    tx.font = o.wt + ' ' + (o.size / 0.7 * sc) + 'px ' + fam; tx.letterSpacing = (o.track * sc) + 'px'; tx.textAlign = 'center'; tx.textBaseline = 'alphabetic'; tx.fillStyle = '#000';
    if ('letterSpacing' in tx || !o.track) tx.fillText(o.text, o.track * sc / 2, o.size * sc / 2);   // the spacing also trails the last letter
    else {                                                // browsers without canvas letter spacing: letter by letter
      const ch = [...o.text], ws = ch.map((x) => tx.measureText(x).width), tw = ws.reduce((a, b) => a + b, 0) + o.track * sc * (ch.length - 1);
      let x = -tw / 2; tx.textAlign = 'left';
      for (let i = 0; i < ch.length; i++) { tx.fillText(ch[i], x, o.size * sc / 2); x += ws[i] + o.track * sc; }
      tx.textAlign = 'center';
    }
    // does the message fit? the corners of the letters' own box, turned, must stay on the weave (2mm to spare)
    const mt = tx.measureText(o.text), x0 = -mt.actualBoundingBoxLeft / sc, x1 = mt.actualBoundingBoxRight / sc;
    const y0 = (mt.actualBoundingBoxDescent / sc) - o.size / 2, y1 = (mt.actualBoundingBoxAscent / sc) - o.size / 2;
    S.warn = [[x0, -y0], [x1, -y0], [x1, y1], [x0, y1]].some(([u, v]) => {
      const x = cx + u * Math.cos(a) - v * Math.sin(a), y = cy + u * Math.sin(a) + v * Math.cos(a);
      return x < -2 || y < -2 || x > o.L + 2 || y > o.L + 2;
    }) ? 'The message runs past the edge of the weave: make the letters smaller or the weave larger.' : '';
    if (!installed(o.font)) S.warn = (S.warn ? S.warn + ' ' : '') + '“' + o.font + '” isn’t on this computer, so a stand-in font is used.';
    const px = tx.getImageData(0, 0, W, W).data, al = new Uint8Array(W * W);
    for (let i = 0; i < al.length; i++) al[i] = px[i * 4 + 3];
    inkKey = key; inkMask = { a: al, W, sc, L: o.L };
    return inkMask;
  }

  // ---------- weaving: the pieces are worked out here (a few milliseconds even at 240 strands); the STL in the worker ----------
  const worker = new Worker('weave-worker.js?v=6');
  const inkOf = (mask) => mask ? (x, y) => { const i = Math.floor(x * mask.sc), j = Math.floor((mask.L - y) * mask.sc); return i >= 0 && j >= 0 && i < mask.W && j < mask.W && mask.a[j * mask.W + i] > 127; } : null;
  async function make() {
    const seq = ++S.seq, o = opts(), mask = await inker(o);
    if (seq !== S.seq) return;
    const first = !S.m;
    S.mask = mask; S.m = E.pieces(o, inkOf(mask)); S.plain = null;
    if (!S.held) upload(S.m);
    if (first) fit();
    report(); draw();
  }
  worker.onmessage = (ev) => {
    const m = ev.data;
    if (m.stl) { saving = false; $('bSave').textContent = 'Save STL'; save(m.stl, 'handmade-weave-' + slug() + '.stl', 'model/stl'); report(); }
  };
  let saving = false;
  const stlMB = (o) => { const n = E.counts(o).n, f = 6.4 * n * n * 3 * 12, d = f <= 6e6 ? { q: 3, segs: 12 } : E.detailFor(Object.assign({}, E.DEF, o), 6e6), t = 6.4 * n * n * d.q * d.segs; return Math.max(1, Math.round((84 + t * 50) / 1048576)); };
  let timer = 0;
  function later() { cancelAnimationFrame(timer); timer = requestAnimationFrame(() => make()); }   // at most once a frame
  function report() {
    const m = S.m, n = m.n - 2;
    $('readout').classList.remove('busy');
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
  let prog = null, vao = null, nIdx = 0, U = {};
  if (gl) {
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; };
    prog = gl.createProgram();
    // one small tube, bent on the graphics card into each piece of strand: its centre runs from A to B, rising or falling
    // between them in an S (how round: `bend`, from the .gh's fillet), its section an ellipse R.x wide and R.y thick
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, `#version 300 es
      in vec2 q; in vec3 A; in vec3 B; in float w; uniform mat4 M; uniform vec2 R; uniform float bend;
      out vec3 vn; out vec3 vp; out float vw;
      void main(){
        float t = q.x, f = q.y, dz = B.z - A.z;
        float s = mix(t, t * t * (3.0 - 2.0 * t), bend), ds = mix(1.0, 6.0 * t * (1.0 - t), bend);
        vec2 d = B.xy - A.xy;
        vec3 c = vec3(A.xy + d * t, A.z + dz * s);
        vec3 T = normalize(vec3(d, dz * ds));
        vec3 side = normalize(vec3(-d.y, d.x, 0.0));
        vec3 up = normalize(cross(side, T)); if (up.z < 0.0) up = -up;
        float cs = cos(f), sn = sin(f);
        vp = c + side * R.x * cs + up * R.y * sn;
        vn = normalize(side * cs / R.x + up * sn / R.y);
        vw = w;
        gl_Position = M * vec4(vp, 1.0);
      }`));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float; in vec3 vn; in vec3 vp; in float vw; uniform vec3 C; uniform vec2 Z; uniform vec3 E; out vec4 o;
      void main(){
        vec3 n = normalize(vn), V = normalize(E - vp), L = normalize(vec3(-0.45, 0.55, 0.75));
        if (dot(n, V) < 0.0) n = -n;                                          // the open end of a strand, seen from inside
        float d = max(dot(n, L), 0.0), sky = 0.5 + 0.5 * n.z;
        float occ = mix(0.38, 1.0, smoothstep(Z.x, Z.y, vp.z));               // where a strand dips under another, it is in shade
        float rim = 1.0 - max(dot(n, V), 0.0);                                // each strand's edge darkens, so strands stay apart
        float sp = pow(max(dot(reflect(-L, n), V), 0.0), 24.0) * 0.18;        // a little sheen on the top of each float
        vec3 col = C * mix(1.0, 0.8, vw);                                     // the warp a shade darker than the weft
        vec3 c = col * (0.30 + 0.24 * sky + 0.70 * d) * occ * (1.0 - 0.45 * rim * rim) + sp * occ;
        o = vec4(pow(c, vec3(0.95)), 1.0);
      }`));
    gl.bindAttribLocation(prog, 0, 'q'); gl.bindAttribLocation(prog, 1, 'A'); gl.bindAttribLocation(prog, 2, 'B'); gl.bindAttribLocation(prog, 3, 'w');
    gl.linkProgram(prog);
    for (const k of ['M', 'R', 'bend', 'C', 'Z', 'E']) U[k] = gl.getUniformLocation(prog, k);
    vao = gl.createVertexArray();
  } else {
    $('readText').textContent = 'THIS BROWSER CAN’T DRAW IN 3D';
  }
  const buf = gl ? { tube: gl.createBuffer(), idx: gl.createBuffer(), inst: gl.createBuffer() } : {};
  let tubeKey = '';
  // the tube's own detail: finer when there are few pieces, coarser when there are many (about 1.2 million triangles at
  // most; at 200 strands and more a strand is two or three pixels wide on screen, where a three-sided tube looks round)
  function tube(count) {
    let Ln = 8, Rn = 12;
    while (count * 2 * Ln * Rn > 1.2e6 && (Ln > 2 || Rn > 3)) { if (Rn > 3 && Rn >= Ln * 1.4) Rn--; else if (Ln > 2) Ln--; else Rn--; }
    const key = Ln + 'x' + Rn;
    if (key === tubeKey) return;
    tubeKey = key;
    const v = [], f = [];
    for (let i = 0; i <= Ln; i++) for (let j = 0; j <= Rn; j++) v.push(i / Ln, j / Rn * Math.PI * 2);
    for (let i = 0; i < Ln; i++) for (let j = 0; j < Rn; j++) { const a = i * (Rn + 1) + j, b = a + Rn + 1; f.push(a, b, a + 1, a + 1, b, b + 1); }
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.tube); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf.idx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(f), gl.STATIC_DRAW);
    nIdx = f.length;
  }
  function upload(m) {
    if (!gl) return;
    tube(m.count);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.inst); gl.bufferData(gl.ARRAY_BUFFER, m.inst, gl.DYNAMIC_DRAW);
    for (const [loc, size, off] of [[1, 3, 0], [2, 3, 12], [3, 1, 24]]) {
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 28, off); gl.vertexAttribDivisor(loc, 1);
    }
    S.shown = m;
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
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.useProgram(prog); gl.bindVertexArray(vao);
    const m = S.shown, c = COL[S.colour];
    gl.uniformMatrix4fv(U.M, false, matrix(w, h));
    gl.uniform2f(U.Z, m.zmin, m.zmax); gl.uniform3fv(U.E, S.eye); gl.uniform3fv(U.C, c);
    gl.uniform2f(U.R, m.a, m.b); gl.uniform1f(U.bend, m.bend);
    gl.drawElementsInstanced(gl.TRIANGLES, nIdx, gl.UNSIGNED_SHORT, 0, m.count);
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
    if (on) { if (!S.plain) S.plain = E.pieces(Object.assign({}, S.m.o, { plain: true }), null); upload(S.plain); }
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
    worker.postMessage({ seq: S.seq, o: S.m.o, mask: S.mask, stl: true });
  });
  $('bDraft').addEventListener('click', () => { if (S.m) save(E.svg(S.m), 'weaving-draft-' + slug() + '.svg', 'image/svg+xml'); });
  $('bReset').addEventListener('click', () => { reset(); fit(); make(false); });
  $('w_seedNew').addEventListener('click', () => { $('w_seed').value = 1 + Math.floor(Math.random() * 99999); if (!$('w_drift').valueAsNumber) { $('w_drift').value = 0.5; } outs(); make(false); });

  for (const k of KEYS) {
    const el = $('w_' + k);
    el.addEventListener('input', () => { outs(); if (el.type === 'range') moving(); later(); });
    el.addEventListener('change', () => { outs(); later(); });
  }
  reset();
  make(false);
})();
