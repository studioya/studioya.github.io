/* The weaving encoder's bench: the message is set on a canvas, the engine (weave-engine.js) weaves around it, and the
   result is drawn on the graphics card, to turn and save as an STL or as a weaving draft. Nothing leaves the browser. */
(() => {
  const $ = (id) => document.getElementById(id);
  const E = window.WeaveEngine;
  const KEYS = ['mode', 'text', 'size', 'track', 'psize', 'cut', 'angle', 'font', 'L', 'D', 'gap', 'flat', 'wave', 'bump', 'drift', 'seed'];
  const DEF = Object.assign({}, E.DEF, { mode: 'words', font: 'Archivo Black', psize: 160, cut: 50 });
  const S = { m: null, plain: null, held: false, colour: 'pine', which: 'both', key: { warp: 'pine', weft: 'pine' }, own: { warp: null, weft: null }, yaw: 0, tilt: 0.55, zoom: 1, px: 0, py: 0, drag: null, warn: '', seq: 0 };
  const COL = { pine: [0.86, 0.71, 0.48], oak: [0.78, 0.6, 0.36], clay: [0.71, 0.35, 0.23], white: [0.93, 0.91, 0.88] };
  const cv = $('cv');

  // ---------- settings ----------
  function opts() {
    const o = {};
    for (const k of KEYS) {
      const el = $('w_' + k);
      o[k] = el.type === 'checkbox' ? el.checked : (el.type === 'range' || el.type === 'number') ? +el.value : el.value;
    }
    o.text = o.mode === 'words' ? o.text.trim() : '';
    if (o.font === '__upload') o.font = DEF.font;
    const ws = $('w_font').selectedOptions[0].dataset.w.split(',');   // always the font's heaviest weight
    o.wt = +ws[ws.length - 1];
    o.float = true;                                                    // the letters always float
    return o;
  }
  function reset() {
    for (const k of KEYS) {
      const el = $('w_' + k), v = DEF[k];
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
    put('psize', o.psize + 'mm'); put('cut', o.cut + '%');
    const pic = o.mode === 'picture';
    $('w_wordsBox').hidden = pic; $('w_picBox').hidden = !pic;
    for (const b of $('w_modes').querySelectorAll('button')) b.setAttribute('aria-checked', b.dataset.m === o.mode ? 'true' : 'false');
    fontIn(o.font, o.text).then(() => { $('w_text').style.fontFamily = family(o.font); $('w_text').style.fontWeight = o.wt; });
    $('w_seedField').hidden = !o.drift;
    for (const r of document.querySelectorAll('.bench input[type=range]')) r.style.setProperty('--p', ((r.value - r.min) / ((r.max - r.min) || 1) * 100).toFixed(1) + '%');
  }

  // The fonts: ten Google Fonts picked because they still read at about 8 strands a letter and at 45°, Rubik from the
  // Grasshopper file, and any font file the visitor uploads (it stays in the browser). Each Google Font's stylesheet is
  // added the first time the font is chosen; Hebrew typed in a Latin font comes from Noto Sans Hebrew.
  const GOOGLE = { 'Archivo Black': '', 'Rubik Mono One': '', 'Bungee': '', 'Tiny5': '', 'Kode Mono': ':wght@400;700', 'Noto Sans Hebrew': ':wght@400;900',
    'Heebo': ':wght@400;900', 'Miriam Libre': ':wght@400;700', 'Suez One': '', 'Fredoka': ':wght@400;700', 'Rubik': ':wght@400;700' };
  const family = (name) => '"' + name + '", "Noto Sans Hebrew", sans-serif';
  const fontsIn = {};
  function sheet(name) {
    if (!(name in GOOGLE)) return Promise.resolve();
    if (!fontsIn[name]) fontsIn[name] = new Promise((done) => {
      const l = document.createElement('link'); l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=' + name.replace(/ /g, '+') + GOOGLE[name] + '&display=swap';
      l.onload = l.onerror = () => done(); document.head.appendChild(l);
    });
    return fontsIn[name];
  }
  function fontIn(name, text) {
    return Promise.all([sheet(name), /[\u0590-\u05ff]/.test(text || '') ? sheet('Noto Sans Hebrew') : null]);
  }
  let owned = 0, lastFont = DEF.font;
  $('w_font').addEventListener('change', () => {
    if ($('w_font').value === '__upload') { $('w_font').value = lastFont; $('w_fontFile').click(); } else lastFont = $('w_font').value;
  });
  $('w_fontFile').addEventListener('change', async () => {
    const f = $('w_fontFile').files[0]; $('w_fontFile').value = '';
    if (!f) return;
    const name = 'Uploaded font ' + (++owned), label = f.name.replace(/\.[^.]+$/, '');
    try {
      const face = new FontFace(name, await f.arrayBuffer()); await face.load(); document.fonts.add(face);
    } catch (e) { S.warn = '“' + f.name + '” could not be read as a font. TTF, OTF, WOFF, and WOFF2 files work.'; report(); return; }
    const op = document.createElement('option'); op.value = name; op.textContent = label; op.dataset.w = '400';
    $('w_fontsOwn').appendChild(op); $('w_fontsOwn').hidden = false;
    $('w_font').value = lastFont = name; outs(); later();
  });

  // ---------- a picture: decoded once, turned to two tones at the cut-off; pic is black where it weaves in ----------
  const pic = { lum: null, alpha: null, W: 0, H: 0, cv: document.createElement('canvas'), name: '', ver: 0, cut: -1, inv: false, done: '', useAlpha: false };
  function picTones(cut) {
    if (!pic.lum || pic.done === cut + '|' + pic.inv) return;
    const { W, H } = pic, x = pic.cv.getContext('2d'), im = x.createImageData(W, H), t = cut * 2.55;
    for (let i = 0; i < W * H; i++) im.data[i * 4 + 3] = ((pic.useAlpha ? pic.alpha[i] > 255 - t : pic.lum[i] < t) !== pic.inv) ? 255 : 0;
    x.putImageData(im, 0, 0); pic.done = cut + '|' + pic.inv; pic.ver++;
    const th = $('w_thumb'), g = th.getContext('2d'), k = Math.min(th.width / W, th.height / H);
    g.fillStyle = '#fff'; g.fillRect(0, 0, th.width, th.height);
    g.drawImage(pic.cv, (th.width - W * k) / 2, (th.height - H * k) / 2, W * k, H * k);
  }
  async function picLoad(f) {
    let url, svg = /svg/i.test(f.type) || /\.svg$/i.test(f.name);
    if (svg) {                                            // an SVG with only a viewBox has no size of its own: give it one
      const doc = new DOMParser().parseFromString(await f.text(), 'image/svg+xml'), r = doc.documentElement;
      if (r.nodeName !== 'svg') throw new Error('not an svg');
      const vb = (r.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
      let w = parseFloat(r.getAttribute('width')), h = parseFloat(r.getAttribute('height'));
      if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) { const k = 1600 / Math.max(vb[2], vb[3]); w = vb[2] * k; h = vb[3] * k; }
      else if (!(w > 0 && h > 0)) { w = h = 1600; }
      r.setAttribute('width', w); r.setAttribute('height', h);
      url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(r)], { type: 'image/svg+xml' }));
    } else url = URL.createObjectURL(f);
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
    URL.revokeObjectURL(url);
    const k = 1200 / Math.max(img.naturalWidth, img.naturalHeight), W = Math.max(1, Math.round(img.naturalWidth * k)), H = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data, lum = new Uint8Array(W * H), alpha = new Uint8Array(W * H);
    let tinted = 0, seeThrough = 0;
    const hist = new Float64Array(256);
    for (let i = 0; i < W * H; i++) {
      const a = d[i * 4 + 3] / 255, l = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
      lum[i] = Math.round(l * a + 255 * (1 - a)); alpha[i] = d[i * 4 + 3];     // see-through counts as white paper
      hist[lum[i]]++; if (lum[i] < 200) tinted++; if (a < 0.5) seeThrough++;
    }
    // a white drawing on a see-through ground (a white logo, say) has nothing darker than the paper: its shape weaves in
    const useAlpha = tinted < W * H * 0.002 && seeThrough > W * H * 0.05;
    Object.assign(pic, { lum, alpha, W, H, name: f.name, done: '', useAlpha });
    // the cut-off starts where the picture splits best into two tones (Otsu's method), so a colour drawing works at once
    let best = 128, top = -1, sum = 0, sumB = 0, nB = 0;
    for (let v = 0; v < 256; v++) sum += v * hist[v];
    for (let v = 0; v < 255; v++) {
      nB += hist[v]; if (!nB) continue; const nF = W * H - nB; if (!nF) break;
      sumB += v * hist[v]; const mB = sumB / nB, mF = (sum - sumB) / nF, b = nB * nF * (mB - mF) * (mB - mF);
      if (b > top) { top = b; best = v + 1; }
    }
    $('w_cut').value = useAlpha ? 50 : Math.max(5, Math.min(95, Math.round(best / 2.55)));
    pic.cv.width = W; pic.cv.height = H;
    $('w_picName').textContent = f.name;
  }
  $('w_inv').addEventListener('click', () => {      // black for white: the ground weaves in and the shape stays plain
    pic.inv = !pic.inv; $('w_inv').setAttribute('aria-pressed', pic.inv ? 'true' : 'false'); later();
  });
  $('w_picFile').addEventListener('change', async () => {
    const f = $('w_picFile').files[0]; $('w_picFile').value = '';
    if (!f) return;
    try { await picLoad(f); } catch (e) { S.warn = '“' + f.name + '” could not be opened. SVG, PNG, JPG, and WebP files work.'; report(); return; }
    outs(); later();
  });

  // ---------- the message, set on a canvas: mask.a is the letters' alpha, one byte a pixel ----------
  const tc = document.createElement('canvas'), tx = tc.getContext('2d', { willReadFrequently: true });
  let inkKey = '', inkMask = null;
  async function inker(o) {
    if (o.mode === 'picture') return pictured(o);
    if (!o.text) { S.warn = ''; return null; }
    const c = E.counts(o), key = [o.text, o.size, o.track, o.angle, o.font, o.wt, o.L, c.n].join('|');
    if (key === inkKey) return inkMask;                      // the letters only change with these
    const fam = family(o.font), sc = Math.min(3, 1500 / o.L);
    await fontIn(o.font, o.text);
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
    }) ? 'The message runs past the edge of the weave: make the letters smaller or tighter, or the weave larger.' : '';
    const px = tx.getImageData(0, 0, W, W).data, al = new Uint8Array(W * W);
    for (let i = 0; i < al.length; i++) al[i] = px[i * 4 + 3];
    inkKey = key; inkMask = { a: al, W, sc, L: o.L };
    return inkMask;
  }

  // the picture on the same canvas: its longer side is psize mm, centred on the weave and turned like the letters
  function pictured(o) {
    if (!pic.lum) { S.warn = 'Choose an SVG, PNG, or JPG to weave in.'; inkKey = ''; return null; }
    picTones(o.cut);
    const c = E.counts(o), key = ['pic', pic.ver, o.psize, o.angle, o.L, c.n].join('|');
    if (key === inkKey) return inkMask;
    const sc = Math.min(3, 1500 / o.L), W = Math.ceil(o.L * sc);
    tc.width = tc.height = W;
    tx.setTransform(1, 0, 0, 1, 0, 0); tx.clearRect(0, 0, W, W);
    const cx = o.L / 2, cy = (c.n - 1) * c.s / 2, a = o.angle * Math.PI / 180, k = o.psize / Math.max(pic.W, pic.H), w = pic.W * k, h = pic.H * k;
    tx.translate(cx * sc, (o.L - cy) * sc); tx.rotate(-a);
    tx.drawImage(pic.cv, -w / 2 * sc, -h / 2 * sc, w * sc, h * sc);
    S.warn = [[-1, -1], [1, -1], [1, 1], [-1, 1]].some(([u, v]) => {
      const x = cx + u * w / 2 * Math.cos(a) - v * h / 2 * Math.sin(a), y = cy + u * w / 2 * Math.sin(a) + v * h / 2 * Math.cos(a);
      return x < -2 || y < -2 || x > o.L + 2 || y > o.L + 2;
    }) ? 'The picture runs past the edge of the weave: make it smaller, or the weave larger.' : '';
    const px = tx.getImageData(0, 0, W, W).data, al = new Uint8Array(W * W);
    for (let i = 0; i < al.length; i++) al[i] = px[i * 4 + 3];
    inkKey = key; inkMask = { a: al, W, sc, L: o.L };
    return inkMask;
  }

  // ---------- weaving: the pieces are worked out here (a few milliseconds even at 240 strands); the STL in the worker ----------
  const worker = new Worker('weave-worker.js?v=7');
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
    $('readText').textContent = n + ' × ' + n + ' STRANDS · ' + m.o.L + 'MM' + (m.o.text ? ' · “\u2068' + m.o.text.toUpperCase() + '\u2069”' : m.o.mode === 'picture' && pic.name ? ' · \u2068' + pic.name.toUpperCase() + '\u2069' : '');
    const rows = [['Strands', n + ' warp, ' + n + ' weft'],
      ['Floating', m.pressed ? m.pressed.toLocaleString('en') + ' of ' + (n * n).toLocaleString('en') : 'none'],
      ['STL', 'about ' + stlMB(m.o) + 'MB, ' + (m.zmax - m.zmin).toFixed(1) + 'mm deep']];
    $('numbers').querySelector('tbody').innerHTML = rows.map(([a, b]) => '<tr><td>' + a + '</td><td>' + b + '</td></tr>').join('');
    $('numbers').hidden = false;
    const warn = S.warn || (m.o.mode === 'picture' && pic.lum && !m.pressed ? 'No crossing falls inside the dark parts: make the picture larger, move the cut-off, or use filled shapes.' : '');
    const msg = $('msg');
    msg.hidden = !warn; msg.textContent = warn;
    if (share) share.refresh();
    $('bSave').disabled = saving; $('bDraft').disabled = false;
  }

  // ---------- drawing ----------
  const gl = cv.getContext('webgl2', { antialias: true });
  let prog = null, vao = null, nIdx = 0, U = {};
  const T = { w: 0, h: 0 }, B = { cur: null, to: null, from: null, t0: 0 };
  if (gl) {
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; };
    prog = gl.createProgram();
    // one small tube, bent on the graphics card into each piece of strand: its centre runs from A to B, rising or falling
    // between them in an S (how round: `bend`, from the .gh's fillet), its section an ellipse R.x wide and R.y thick
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, `#version 300 es
      in vec2 q; in vec3 A; in vec3 B; in float w; in vec4 TT; uniform mat4 M; uniform vec2 R; uniform float bend;
      out vec3 vn; out vec3 vp; out float vw;
      void main(){
        float t = q.x, f = q.y, dz = B.z - A.z;
        // the rise between two crossings: straight in the middle, rounded over "bend" of the piece (half at each end), and
        // level at both ends, so two pieces meet on top of a crossing without a crease (bend 0 keeps the sharp zigzag)
        float r = max(bend * 0.5, 1e-4), k = 1.0 / (1.0 - r), u = min(t, 1.0 - t);
        float ds = u < r ? k * u / r : k, su = u < r ? k * u * u / (2.0 * r) : k * (u - r * 0.5), s = t < 0.5 ? su : 1.0 - su;
        float t2 = t * t, t3 = t2 * t;                                        // across the cloth the centre follows a smooth curve through the crossings
        vec2 xy = (2.0 * t3 - 3.0 * t2 + 1.0) * A.xy + (t3 - 2.0 * t2 + t) * TT.xy + (-2.0 * t3 + 3.0 * t2) * B.xy + (t3 - t2) * TT.zw;
        vec2 d = (6.0 * t2 - 6.0 * t) * A.xy + (3.0 * t2 - 4.0 * t + 1.0) * TT.xy + (-6.0 * t2 + 6.0 * t) * B.xy + (3.0 * t2 - 2.0 * t) * TT.zw;
        vec3 c = vec3(xy, A.z + dz * s);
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
      precision highp float; in vec3 vn; in vec3 vp; in float vw; uniform vec3 C; uniform vec3 C2; uniform vec2 Z; uniform vec3 E; out vec4 o;
      void main(){
        vec3 n = normalize(vn), V = normalize(E - vp), L = normalize(vec3(-0.45, 0.55, 0.75));
        if (dot(n, V) < 0.0) n = -n;                                          // the open end of a strand, seen from inside
        float d = max(dot(n, L), 0.0), sky = 0.5 + 0.5 * n.z;
        float occ = mix(0.38, 1.0, smoothstep(Z.x, Z.y, vp.z));               // where a strand dips under another, it is in shade
        float rim = 1.0 - max(dot(n, V), 0.0);                                // each strand's edge darkens, so strands stay apart
        float sp = pow(max(dot(reflect(-L, n), V), 0.0), 24.0) * 0.18;        // a little sheen on the top of each float
        vec3 col = mix(C, C2, vw);                                            // C the weft, C2 the warp
        vec3 c = col * (0.30 + 0.24 * sky + 0.70 * d) * occ * (1.0 - 0.45 * rim * rim) + sp * occ;
        o = vec4(pow(c, vec3(0.95)), 1.0);
      }`));
    gl.bindAttribLocation(prog, 0, 'q'); gl.bindAttribLocation(prog, 1, 'A'); gl.bindAttribLocation(prog, 2, 'B'); gl.bindAttribLocation(prog, 3, 'w'); gl.bindAttribLocation(prog, 4, 'TT');
    gl.linkProgram(prog);
    for (const k of ['M', 'R', 'bend', 'C', 'C2', 'Z', 'E']) U[k] = gl.getUniformLocation(prog, k);
    vao = gl.createVertexArray();
    // The tilt shift, as on the other tools: a still frame is drawn into a sheet first, then laid on the stage through
    // a lens that is sharp in a band across the middle and soft towards the top and bottom. Only while the strands are
    // too fine to follow one by one; zoomed in, or while turning, the weave is drawn straight and sharp.
    T.prog = gl.createProgram();
    gl.attachShader(T.prog, sh(gl.VERTEX_SHADER, `#version 300 es
      out vec2 uv; void main() { vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)); uv = c; gl_Position = vec4(c * 2.0 - 1.0, 0.0, 1.0); }`));
    gl.attachShader(T.prog, sh(gl.FRAGMENT_SHADER, `#version 300 es
      precision mediump float; in vec2 uv; uniform sampler2D pic; uniform vec3 soft; out vec4 o;
      void main() {
        float d = smoothstep(0.2, 0.5, abs(uv.y - soft.z)); vec2 r = soft.xy * d;       // the middle 40% of the height stays sharp
        if (r.y <= 0.0) { o = texture(pic, uv); return; }
        vec4 c = texture(pic, uv) * 2.0;
        for (int i = 0; i < 12; i++) { float a = float(i) * 2.399963, q = sqrt((float(i) + 0.5) / 12.0); c += texture(pic, uv + r * q * vec2(cos(a), sin(a))); }
        o = c / 14.0; }`));
    gl.linkProgram(T.prog);
    T.soft = gl.getUniformLocation(T.prog, 'soft'); T.fbo = gl.createFramebuffer(); T.tex = gl.createTexture(); T.depth = gl.createRenderbuffer(); T.vao = gl.createVertexArray(); T.max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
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
    for (const [loc, size, off] of [[1, 3, 0], [2, 3, 12], [3, 1, 24], [4, 4, 28]]) {
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 44, off); gl.vertexAttribDivisor(loc, 1);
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
  // The ground behind the weave. One colour: charcoal behind a light one, white behind a dark one. Two colours: the
  // ground has to stand apart from both, so of charcoal, white, and a mid grey, the one whose weaker contrast (against
  // the warp or the weft) is highest wins; a white and a black strand together, say, sit on the grey.
  const GROUNDS = [[0x3d / 255, 0x3b / 255, 0x38 / 255], [1, 1, 1], [0x8c / 255, 0x88 / 255, 0x82 / 255]];
  const lumOf = (c) => { const f = (v) => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const contrast = (a, b) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  function ground(a, b) {
    if (a.every((v, i) => Math.abs(v - b[i]) < 0.004)) { const lum = 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; return lum > 0.42 ? GROUNDS[0] : GROUNDS[1]; }
    let best = GROUNDS[0], top = 0;
    GROUNDS.forEach((g, i) => { const k = Math.min(contrast(g, a), contrast(g, b)) * (i === 2 ? 0.8 : 1); if (k > top) { top = k; best = g; } });   // the grey only when clearly better
    return best;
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
    const dpr = window.devicePixelRatio || 1, d = S.moving ? Math.min(dpr, 1.5) : Math.min(3, Math.max(2, dpr * 1.5)), w = S.shot ? S.shot[0] : Math.round(cv.clientWidth * d), h = S.shot ? S.shot[1] : Math.round(cv.clientHeight * d);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    // how soft: by the strands' spacing on the screen, in CSS pixels (22 and wider: sharp; 10 and finer: the full 1.6%)
    const m0 = S.shown, L0 = m0.o.L, ch = S.shot ? Math.min(S.shot[1], 900) : cv.clientHeight, cwid = S.shot ? ch * w / h : cv.clientWidth;
    const dist0 = L0 * 0.9 / Math.tan(0.25) / S.zoom * Math.max(1, ch / cwid), pitch = (ch / 2) / Math.tan(0.25) / dist0 * (L0 / (m0.n - 1));
    // The amount: the blur must stay well under one strand, or the weave turns to a flat tint. So its radius at the very
    // top and bottom is 0.4 of the strand spacing, and never more than 0.5% of the height (the muddler's 1.6% wiped the strands here).
    const tt = S.moving ? 0 : Math.max(0, Math.min(1, (22 - pitch) / 12)), soft = tt * tt * (3 - 2 * tt) * Math.min(0.005, 0.4 * pitch / ch), lens = soft > 0 && w <= T.max && h <= T.max;
    if (lens) {
      if (T.w !== w || T.h !== h) {
        gl.bindTexture(gl.TEXTURE_2D, T.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindRenderbuffer(gl.RENDERBUFFER, T.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
        gl.bindFramebuffer(gl.FRAMEBUFFER, T.fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.tex, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.depth);
        T.w = w; T.h = h;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.fbo);
    } else gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h); const cw = tint('weft'), cp = tint('warp'), to = ground(cw, cp), now = performance.now();
    // the ground eases to its new colour over a quarter of a second, not in one jump
    if (!B.cur || S.shot || matchMedia('(prefers-reduced-motion: reduce)').matches) { if (!S.shot) { B.cur = to.slice(); B.to = to; } }
    else if (!B.to || to.some((v, i) => v !== B.to[i])) { B.from = B.cur.slice(); B.to = to; B.t0 = now; }
    if (!S.shot && B.from) {
      const k = Math.min(1, (now - B.t0) / 250), e = k * k * (3 - 2 * k);
      B.cur = B.from.map((v, i) => v + (B.to[i] - v) * e);
      if (k < 1) draw(); else B.from = null;
    }
    const bg = S.shot ? to : B.cur; gl.clearColor(bg[0], bg[1], bg[2], 1); $('stage').classList.toggle('dark', bg[0] + bg[1] + bg[2] < 1.5); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.useProgram(prog); gl.bindVertexArray(vao);
    const m = S.shown, same = cw.every((v, i) => Math.abs(v - cp[i]) < 0.004);   // compared by colour, not by swatch: two own colours differ
    gl.uniformMatrix4fv(U.M, false, matrix(w, h));
    gl.uniform2f(U.Z, m.zmin, m.zmax); gl.uniform3fv(U.E, S.eye); gl.uniform3fv(U.C, cw); gl.uniform3fv(U.C2, same ? cw.map((v) => v * 0.8) : cp);   // one colour: the warp a shade darker
    gl.uniform2f(U.R, m.a, m.b); gl.uniform1f(U.bend, m.bend);
    gl.drawElementsInstanced(gl.TRIANGLES, nIdx, gl.UNSIGNED_SHORT, 0, m.count);
    if (lens) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST);
      gl.useProgram(T.prog); gl.bindVertexArray(T.vao); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.tex);
      gl.uniform3f(T.soft, soft * h / w, soft, 0.5); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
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

  // colours: one for both directions, or the warp and the weft each their own. Pick Both, Warp, or Weft, then a swatch.
  const hex = (c) => '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  function tint(t) { return S.key[t] === 'own' ? S.own[t] : COL[S.key[t]]; }
  function colours() {
    const t = S.which === 'both' ? 'weft' : S.which, k = S.which === 'both' && S.key.warp !== S.key.weft ? '' : S.key[t];
    for (const x of $('wColour').querySelectorAll('button')) x.setAttribute('aria-checked', x.dataset.c === k ? 'true' : 'false');
    $('wPick').parentNode.setAttribute('aria-checked', k === 'own' ? 'true' : 'false');
    if (k === 'own') { $('wPick').parentNode.style.setProperty('--c', hex(S.own[t])); $('wPick').value = hex(S.own[t]); }
    for (const x of $('wWhich').querySelectorAll('button')) {
      x.setAttribute('aria-checked', x.dataset.t === S.which ? 'true' : 'false');
      const i = x.querySelector('i'), wp = hex(tint('warp')), wf = hex(tint('weft'));
      i.style.background = x.dataset.t === 'warp' ? wp : x.dataset.t === 'weft' ? wf : 'linear-gradient(90deg,' + wp + ' 50%,' + wf + ' 50%)';
    }
    draw();
  }
  function setColour(key, rgb) {
    for (const t of S.which === 'both' ? ['warp', 'weft'] : [S.which]) { S.key[t] = key; if (rgb) S.own[t] = rgb; }
    colours();
  }
  for (const b of $('wColour').querySelectorAll('button')) b.addEventListener('click', () => setColour(b.dataset.c));
  const picked = () => { const h = $('wPick').value; setColour('own', [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255)); };
  $('wPick').addEventListener('input', picked);
  $('wPick').addEventListener('change', picked);
  $('wPick').addEventListener('click', picked);     // opening the picker already applies its colour to the chosen direction

  for (const b of $('wWhich').querySelectorAll('button')) b.addEventListener('click', () => { S.which = b.dataset.t; colours(); });
  colours();

  // ---------- the Instagram image (/tools/share.js): the weave as it is turned now, drawn at the card's size ----------
  let share = null;
  function snapshot(w, h) {
    const k = Math.min(1, 2400 / Math.max(w, h));
    S.shot = [Math.round(w * k), Math.round(h * k)]; const z = S.zoom; S.zoom = z * 1.15;   // a little closer than on the page
    try { paint(); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); return c; }
    finally { S.shot = null; S.zoom = z; draw(); }
  }
  const NAMES = { pine: 'pine', oak: 'oak', clay: 'clay', white: 'white', own: 'own colour' };
  share = window.YAShare ? YAShare.attach({
    tool: 'Handmade Encoder: weave', url: 'yardenamir.com/tools/weaving-encoder', button: $('bReset').parentNode,
    ready: () => !!S.m && !S.held, picture: snapshot,
    title: () => S.m.o.text ? '“' + S.m.o.text + '”, woven' : S.m.o.mode === 'picture' && pic.name ? pic.name.replace(/\.[^.]+$/, '') + ', woven' : 'Plain weave',
    details: () => {
      const o = S.m.o, n = S.m.n - 2, c = S.key.warp === S.key.weft ? NAMES[S.key.weft] : NAMES[S.key.warp] + ' warp, ' + NAMES[S.key.weft] + ' weft';
      return [n + ' × ' + n + ' strands, ' + o.L + 'mm', 'Strand ' + o.D + 'mm, gap ' + o.gap + 'mm', o.mode === 'picture' ? 'Picture ' + o.psize + 'mm, turned ' + o.angle + '°' : o.font + ', ' + o.size + 'mm, turned ' + o.angle + '°', c];
    },
    file: () => 'handmade-weave-' + slug(),
  }) : null;

  // ---------- saving ----------
  const slug = () => (S.m.o.text || (S.m.o.mode === 'picture' && pic.name.replace(/\.[^.]+$/, '')) || 'plain').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'weave';
  function save(data, name, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  $('bSave').addEventListener('click', async () => {      // the STL is made at full detail, in the worker
    if (!S.m || saving) return;
    if (window.YAShare && !(await YAShare.credit())) return;   // the credit note first; the file after it is acknowledged
    if (saving) return;
    saving = true; $('bSave').disabled = true; $('bSave').textContent = 'Making the STL…';
    worker.postMessage({ seq: S.seq, o: S.m.o, mask: S.mask, stl: true });
  });
  $('bDraft').addEventListener('click', async () => { if (window.YAShare && !(await YAShare.credit())) return; if (S.m) save(E.svg(S.m), 'weaving-draft-' + slug() + '.svg', 'image/svg+xml'); });
  $('bReset').addEventListener('click', () => { reset(); pic.inv = false; $('w_inv').setAttribute('aria-pressed', 'false'); fit(); make(false); });
  $('w_seedNew').addEventListener('click', () => { $('w_seed').value = 1 + Math.floor(Math.random() * 99999); if (!$('w_drift').valueAsNumber) { $('w_drift').value = 0.5; } outs(); make(false); });

  for (const b of $('w_modes').querySelectorAll('button')) b.addEventListener('click', () => {
    if ($('w_mode').value === b.dataset.m) return;
    $('w_mode').value = b.dataset.m; outs(); later();
    if (b.dataset.m === 'picture' && !pic.lum) $('w_picFile').click();   // no picture yet: straight to choosing one
  });
  for (const k of KEYS) {
    const el = $('w_' + k);
    el.addEventListener('input', () => { outs(); if (el.type === 'range') moving(); later(); });
    el.addEventListener('change', () => { outs(); later(); });
  }
  reset();
  make(false);
})();
