/* Digital Tools: the Instagram image, and the credit ask before every download, shared by every tool page.

   A tool page loads /tools/share.css and /tools/share.js, then calls YAShare.attach() once its own controls exist:

     const share = YAShare.attach({
       tool: 'G-code muddler',                    // the tool's name, as on its page
       url: 'yardenamir.com/tools/muddler',       // printed on the image, so a repost still leads back
       button: someRow,                           // the "Share image" button is added at the end of this element
       ready: () => true,                         // false while there is nothing to show; the button is disabled then
       picture: (w, h) => canvas,                 // the current result, drawn about w × h pixels (any aspect: it is fitted)
       title: () => 'bowl, muddled',              // set in bold italic over the picture
       details: () => ['Jitter 0.30%', 'Seed 7'], // the settings, in Plex Mono under the title
       file: () => 'bowl muddled j0.3 s7',        // the image's file name, without .png
     });
     share.refresh();                             // call when ready() may have changed

   The image is drawn in the browser, as a post (1080 × 1350) or a story (1080 × 1920): white paper with a grain, a tape
   label with the tool's name, the result in a browser window that carries the tool's address (as the flyer's story does),
   a hand-ruled line, and the test-plate mark with Yarden's name. Nothing is uploaded.

   Before a tool hands over any file, it asks for credit (Yarden, 2026-12-17: the ask shows before the file, every time):

     button.addEventListener('click', async () => {
       if (window.YAShare && !(await YAShare.credit())) return;   // false when they close the dialog without downloading
       ... make and download the file ...
     });
*/
(() => {
  const INK = '#262422', MUTED = '#5F5A52', BAR = '#EFEDEA';
  const SERIF = '"EB Garamond", Garamond, serif', MONO = '"IBM Plex Mono", ui-monospace, monospace';
  const SIZES = { post: [1080, 1350], story: [1080, 1920] };

  // ---------- the drawing ----------
  let grainTile = null;
  function grain(ctx, W, H) {   // the paper grain: ink specks at about 7%, as on the site's ground
    if (!grainTile) {
      grainTile = document.createElement('canvas'); grainTile.width = grainTile.height = 256;
      const g = grainTile.getContext('2d'), im = g.createImageData(256, 256); let s = 9;
      for (let i = 0; i < im.data.length; i += 4) {
        s = (s * 16807) % 2147483647; const r = s / 2147483647;
        im.data[i] = 38; im.data[i + 1] = 36; im.data[i + 2] = 34; im.data[i + 3] = Math.round(r * r * 26);
      }
      g.putImageData(im, 0, 0);
    }
    ctx.save(); ctx.fillStyle = ctx.createPattern(grainTile, 'repeat'); ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  function ruled(ctx, x0, x1, y) {   // a hand-ruled line: it wanders by about a pixel
    const w = x1 - x0, p = (f) => x0 + w * f;
    ctx.save(); ctx.strokeStyle = 'rgba(38,36,34,0.5)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y + 0.2);
    ctx.bezierCurveTo(p(0.15), y - 1.4, p(0.27), y + 1.4, p(0.42), y);
    ctx.bezierCurveTo(p(0.6), y - 1.4, p(0.75), y + 1.2, p(0.83), y + 0.6);
    ctx.bezierCurveTo(p(0.9), y + 1.2, p(0.95), y - 0.4, x1, y - 0.2);
    ctx.stroke(); ctx.restore();
  }
  function tape(ctx, text, x, y) {   // white Plex Mono caps on an ink bar, stuck on by hand
    ctx.save(); ctx.font = '700 28px ' + MONO; const t = text.toUpperCase(), w = ctx.measureText(t).width;
    ctx.translate(x, y); ctx.rotate(-0.6 * Math.PI / 180);
    ctx.fillStyle = INK; ctx.fillRect(0, 0, w + 36, 50);
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(t, 18, 27);
    ctx.restore();
  }
  function lines(ctx, words, max, whole) {  // words into lines no wider than max; the last line never holds one word alone
    const out = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (cur && ctx.measureText(t).width > max) { out.push(cur); cur = w; } else cur = t; }
    if (cur) out.push(cur);
    if (!whole && out.length > 1 && !/ /.test(out[out.length - 1])) {
      const prev = out[out.length - 2].split(' ');
      if (prev.length > 1) { out[out.length - 1] = prev.pop() + ' ' + out[out.length - 1]; out[out.length - 2] = prev.join(' '); }
    }
    return out;
  }
  let markImg = null;
  function mark() {   // the test-plate mark, taken from the page's own header
    if (markImg) return markImg;
    const svg = document.querySelector('.brand svg'); if (!svg) return Promise.resolve(null);
    let s = new XMLSerializer().serializeToString(svg).replace(/currentColor/g, INK);
    if (!/xmlns=/.test(s)) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    s = s.replace(/width="[^"]*"/, 'width="200"').replace(/height="[^"]*"/, 'height="200"');
    markImg = new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); });
    return markImg;
  }
  async function fonts() {
    try { await Promise.all(['italic 600 60px "EB Garamond"', '500 44px "EB Garamond"', '400 24px "IBM Plex Mono"', '700 28px "IBM Plex Mono"'].map((f) => document.fonts.load(f))); } catch (e) { /* system fonts stand in */ }
  }

  async function card(o, kind) {
    await fonts();
    const [W, H] = SIZES[kind], M = 72, story = kind === 'story';
    const top = story ? 230 : M, bottom = story ? 260 : M;        // a story keeps clear of Instagram's own bars
    const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); grain(ctx, W, H);

    tape(ctx, o.tool, M, top);
    // the title, as large as fits on two lines, and the settings under it
    let y = top + 50 + 64, size = 64, tl;
    for (; size >= 40; size -= 4) { ctx.font = 'italic 600 ' + size + 'px ' + SERIF; tl = lines(ctx, String(o.title() || o.tool).split(' '), W - 2 * M); if (tl.length <= 2) break; }
    ctx.fillStyle = INK; ctx.textBaseline = 'alphabetic';
    tl.slice(0, 2).forEach((l, i) => ctx.fillText(l, M, y + i * size * 1.08)); y += (Math.min(2, tl.length) - 1) * size * 1.08;
    ctx.font = '400 24px ' + MONO; ctx.fillStyle = MUTED;
    const ds = o.details() || [], dl = lines(ctx, ds.map((d, i) => i < ds.length - 1 ? d + ' \u00b7' : d), W - 2 * M, true);   // a line breaks only between settings
    dl.slice(0, 2).forEach((l, i) => ctx.fillText(l, M, y + 46 + i * 34)); y += 46 + (Math.min(2, dl.length) - 1) * 34;

    // the window: a browser bar with the tool's address, and the result inside it
    const foot = 150, wy = y + 40, wb = H - bottom - foot - 36, bar = 64, wx = M, ww = W - 2 * M;
    ctx.save(); ctx.shadowColor = 'rgba(38,36,34,0.18)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14; ctx.fillStyle = '#fff'; ctx.fillRect(wx, wy, ww, wb - wy); ctx.restore();
    ctx.fillStyle = BAR; ctx.fillRect(wx, wy, ww, bar); ctx.fillStyle = 'rgba(38,36,34,0.18)'; ctx.fillRect(wx, wy + bar - 2, ww, 2);
    ctx.fillStyle = '#fff'; ctx.fillRect(wx + 20, wy + 13, ww - 40, bar - 26);
    ctx.strokeStyle = MUTED; ctx.fillStyle = MUTED; ctx.lineWidth = 2.4;                   // the padlock, as on the flyer
    ctx.beginPath(); ctx.arc(wx + 48, wy + 29, 5.5, Math.PI, 0); ctx.stroke(); ctx.fillRect(wx + 40.5, wy + 29, 15, 11);
    ctx.font = '400 23px ' + MONO; ctx.fillStyle = INK; ctx.textBaseline = 'middle'; ctx.fillText(o.url, wx + 70, wy + bar / 2 + 1); ctx.textBaseline = 'alphabetic';
    const px = wx + 1, py = wy + bar, pw = ww - 2, ph = wb - py - 1;
    let pic = null; try { pic = o.picture(pw * 2, ph * 2); } catch (e) { pic = null; }
    if (pic && pic.width && pic.height) {   // fitted whole, centred: the tools draw on white, so the margins disappear
      const k = Math.min(pw / pic.width, ph / pic.height), dw = pic.width * k, dh = pic.height * k;
      ctx.save(); ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
      ctx.imageSmoothingQuality = 'high'; ctx.drawImage(pic, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh); ctx.restore();
    }
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(wx, wy, ww, wb - wy);

    // the foot: a hand-ruled line, the mark, the name and where the tool lives
    const fy = H - bottom - foot + 24;
    ruled(ctx, M, W - M, fy);
    const im = await mark(); if (im) ctx.drawImage(im, M, fy + 34, 84, 84);
    ctx.fillStyle = INK; ctx.font = '500 44px ' + SERIF; ctx.fillText('Yarden Amir', M + 108, fy + 74);
    ctx.fillStyle = MUTED; ctx.font = '400 21px ' + MONO; ctx.fillText('Made with my ' + o.tool + ' \u00b7 yardenamir.com/tools', M + 108, fy + 110);
    return c;
  }

  // ---------- the page: a button and a dialog with the picture ----------
  function attach(o) {
    const touch = matchMedia('(pointer: coarse)').matches;
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn ya-share-open'; btn.textContent = 'Share image'; btn.disabled = true;
    btn.title = 'Make a picture of this result for Instagram';
    o.button.appendChild(btn);


    const dlg = document.createElement('dialog'); dlg.className = 'ya-share';
    dlg.setAttribute('aria-label', 'Instagram image');
    dlg.innerHTML = '<div class="ya-share-in">'
      + '<div class="ya-share-top"><span class="tape">Instagram image</span>'
      + '<div class="ya-share-kind" role="radiogroup" aria-label="Shape">'
      + '<button type="button" role="radio" aria-checked="true" data-k="post">Post 4:5</button>'
      + '<button type="button" role="radio" aria-checked="false" data-k="story">Story 9:16</button></div>'
      + '<button type="button" class="ya-share-x" aria-label="Close"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M4 4l12 12M16 4L4 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/></svg></button></div>'
      + '<div class="ya-share-pic"><img alt=""></div>'
      + '<p class="ya-share-ask">If you post it, please tag&nbsp;@yardenamirstudio.</p>'
      + '<div class="row"><button type="button" class="btn primary ya-share-go">' + (touch ? 'Share image' : 'Save image') + '</button>'
      + '<button type="button" class="btn ya-share-close">Close</button></div>'
      + '<p class="ya-share-msg" role="status"></p></div>';
    document.body.appendChild(dlg);
    const img = dlg.querySelector('img'), msg = dlg.querySelector('.ya-share-msg'), go = dlg.querySelector('.ya-share-go');
    let kind = 'post', blob = null, url = '', gen = 0;

    async function make() {
      const n = ++gen; blob = null; go.disabled = true; msg.textContent = 'Drawing\u2026';
      const c = await card(o, kind); if (n !== gen) return;
      blob = await new Promise((r) => c.toBlob(r, 'image/png')); if (n !== gen) return;
      if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob);
      img.src = url; img.alt = o.tool + ': ' + (o.title() || '') + ', as a picture for Instagram'; img.parentNode.dataset.k = kind;
      go.disabled = false; msg.textContent = '';
    }
    function name() { return (o.file ? o.file() : o.tool).replace(/[\\/:*?"<>|]+/g, ' ').trim() + (kind === 'story' ? ' story' : '') + '.png'; }
    btn.addEventListener('click', () => { if (btn.disabled) return; dlg.showModal(); make(); });
    dlg.querySelectorAll('[role=radio]').forEach((b) => b.addEventListener('click', () => {
      kind = b.dataset.k; dlg.querySelectorAll('[role=radio]').forEach((x) => x.setAttribute('aria-checked', x === b)); make();
    }));
    const close = () => dlg.close();
    dlg.querySelector('.ya-share-x').addEventListener('click', close); dlg.querySelector('.ya-share-close').addEventListener('click', close);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });   // a click on the backdrop
    go.addEventListener('click', () => {
      if (!blob) return;
      const f = new File([blob], name(), { type: 'image/png' });
      if (touch && navigator.canShare && navigator.canShare({ files: [f] })) {
        navigator.share({ files: [f], text: 'Made with Yarden Amir\u2019s ' + o.tool + ' \u00b7 yardenamir.com/tools \u00b7 @yardenamirstudio' })
          .then(() => { msg.textContent = 'Shared. Thank you for the credit.'; }).catch(() => {});
        return;
      }
      const a = document.createElement('a'); a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
      msg.textContent = 'Saved as \u201c' + f.name + '\u201d.';
    });
    const api = { refresh() { btn.disabled = !o.ready(); }, card: (k) => card(o, k || 'post') };
    api.refresh();
    return api;
  }

  // ---------- the credit ask: shown before every download; resolves true when they go on to the file ----------
  let creditDlg = null;
  function credit() {
    if (!creditDlg) {
      creditDlg = document.createElement('dialog'); creditDlg.className = 'ya-share ya-ask';
      creditDlg.setAttribute('aria-labelledby', 'ya-ask-t');
      creditDlg.innerHTML = '<div class="ya-share-in">'
        + '<span class="tape" id="ya-ask-t">Before your file</span>'
        + '<p class="ya-ask-p">Made something with this tool? Please credit <b>Yarden&nbsp;Amir</b> and link to <a href="https://yardenamir.com/tools/">yardenamir.com/tools</a>, or tag <a href="https://www.instagram.com/yardenamirstudio/" rel="noopener">@yardenamirstudio</a> on&nbsp;Instagram.</p>'
        + '<div class="row"><button type="button" class="btn primary ya-ask-ok">I\u2019ll credit you. Download</button>'
        + '<button type="button" class="btn ya-ask-no">Cancel</button></div></div>';
      document.body.appendChild(creditDlg);
    }
    const d = creditDlg;
    return new Promise((ok) => {
      const done = (v) => { d.removeEventListener('close', onClose); if (d.open) d.close(); ok(v); };
      const onClose = () => done(false);
      d.querySelector('.ya-ask-ok').onclick = () => done(true);
      d.querySelector('.ya-ask-no').onclick = () => done(false);
      d.onclick = (e) => { if (e.target === d) done(false); };
      d.addEventListener('close', onClose);
      d.showModal(); d.querySelector('.ya-ask-ok').focus();
    });
  }

  window.YAShare = { attach, card, credit };
})();
