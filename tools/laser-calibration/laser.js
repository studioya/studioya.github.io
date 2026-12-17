/* The laser calibration bench: picks a test, draws the coupon, saves it in five formats.
   The coupons and the file writers are in laser-engine.js (window.LC). */
(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var TAG = 'YARDEN AMIR  @yardenamirstudio  yardenamir.com/tools';
var CREDIT = 'Made with Yarden Amir\'s laser calibration tool, yardenamir.com/tools/laser-calibration (@yardenamirstudio)';
var MAXC = LC.MAX_CELLS;
var dirty = {};          // trios the visitor has typed into (frame, kerf cut): no longer follow the grid
var drawing = null, tplLab = null, tplOwn = null, share = null;

// ------------------------------------------------------------------ tooltips --
// every description is a tooltip: shown on hover or keyboard focus, and on a tap on phones
var TIPS = {
  pwBox: 'One row per power. Set a range and a number of steps, or type exact values in the box below. 25 squares at most: each is a layer of its own.',
  spBox: 'One column per speed. Set a range and a number of steps, or type exact values in the box below.',
  constTick: 'A Ruida ramps toward min power in corners. On thin material near the tube’s firing threshold, about 10%, set min = max or corners stay uncut.',
  labelBox: 'The title and numbers are single-stroke text on the first layer. It should mark the surface, not cut it.',
  frameBox: 'A rectangle round the coupon on the last layer, at the strongest cut of the grid unless you change it.',
  titleBox: 'Scored along the top of the coupon. Latin letters and numbers.',
  subBox: 'A smaller line under the title, for your own notes: the machine, the lens, the material’s batch.',
  matField: 'What is on the bed. The tool suggests powers and speeds for it; every number can be changed.',
  thickField: 'The suggestion follows the thickness: thicker sheets get more power and less speed. A fit test cuts its slots around this thickness.',
  kcTrio: 'The cut that went through cleanly on your cutting test. Prefilled with the middle of the suggested range.',
  scBox: 'One engraved row per speed, 25 at most, all at the same power: enough to mark the surface.',
  sRld: 'An RDWorks project with every layer’s speed, power, and mode set. It matches RDWorks’ own bytes; one generated project cut mirrored top to bottom, so try it on scrap first.',
  sRd: 'A job for the controller’s USB or memory. It runs from the laser head: jog to where the coupon’s top-right corner should be, then Start. Not yet run on a machine; try it on scrap first.',
  sLb: 'A LightBurn project (.lbrn2): each square on its own layer, speed and power set.',
  sSvg: 'One colour per setting, in LightBurn’s layer colours. Set the speeds and powers by hand from the settings file.',
  sDxf: 'One DXF layer and colour per setting, in millimetres. Set the speeds and powers by hand from the settings file.',
  sAi: 'Illustrator files for a Universal laser’s driver: its eight pen colours, hairline strokes, one file per speed, a driver settings file (.LAS) for each, and a list of the pen settings. Its power and speed are in percent, not mm/s.',
  sCsv: 'A table of every layer: colour, mode, speed, min and max power, in run order.',
  tplField: 'An .rld carries its machine’s bed size and layer colours. The built-in one is from a 150W machine with a 1300 × 900mm bed.',
  flipTick: 'If a coupon’s text cuts upside down on your machine, save the .rld flipped.',
  bReset: 'Back to the suggested values for this material, thickness, and purpose.',
  under: 'Your tag is scored along the bottom of every coupon, on the labels layer.'
};
var tipBox = document.createElement('div'); tipBox.className = 'tip'; tipBox.setAttribute('role', 'tooltip'); tipBox.id = 'lcTip'; tipBox.hidden = true; document.body.appendChild(tipBox);
var tipFor = null;
function tip(el, text) { if (el) { el.setAttribute('data-tip', text); if (tipFor === el) showTip(el); } }
function showTip(el) {
  tipFor = el; tipBox.textContent = el.getAttribute('data-tip'); tipBox.hidden = false;
  var r = el.getBoundingClientRect(), w = tipBox.offsetWidth, h = tipBox.offsetHeight, vw = document.documentElement.clientWidth;
  var x = Math.max(8, Math.min(r.left, vw - w - 8)), y = r.top - h - 8;
  if (y < 8) y = r.bottom + 8;
  tipBox.style.left = (x + window.scrollX) + 'px'; tipBox.style.top = (y + window.scrollY) + 'px';
}
function hideTip() { tipFor = null; tipBox.hidden = true; }
function tipTarget(e) { return e.target.closest ? e.target.closest('[data-tip]') : null; }
document.addEventListener('pointerover', function (e) { var t = tipTarget(e); if (t) { if (t !== tipFor) showTip(t); } else if (e.pointerType === 'mouse') hideTip(); });
document.addEventListener('focusin', function (e) { var t = tipTarget(e); if (t) showTip(t); });
document.addEventListener('focusout', hideTip);
document.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse' && !tipTarget(e)) hideTip(); });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hideTip(); });
window.addEventListener('scroll', hideTip, { passive: true });

// ------------------------------------------------------------- reading inputs --
function val(id) { var v = parseFloat($(id).value); return isFinite(v) ? v : NaN; }
function list(id) {
  return $(id).value.split(/[\s,;]+/).map(parseFloat).filter(function (v) { return isFinite(v) && v > 0; });
}
function trio(k) { return [val(k + 'Speed'), val(k + 'Min'), val(k + 'Max')]; }
function setTrio(k, t) { $(k + 'Speed').value = LC.num(t[0]); $(k + 'Min').value = LC.num(t[1]); $(k + 'Max').value = LC.num(t[2]); }
function nice(v, span) { var q = span >= 20 ? 1 : span >= 2 ? 0.5 : 0.1; return Math.round(v / q) * q; }
function spread(a, b, n) {
  var o = [];
  for (var i = 0; i < n; i++) { var v = nice(a + (b - a) * i / (n - 1), Math.abs(b - a) / (n - 1) * 4); if (o.indexOf(v) < 0) o.push(v); }
  return o;
}
function showAxis(k, vals) {
  $(k + 'List').value = vals.map(LC.num).join(', ');
  $(k + 'From').value = LC.num(Math.min.apply(null, vals)); $(k + 'To').value = LC.num(Math.max.apply(null, vals)); $(k + 'Steps').value = vals.length;
}
function test() {   // what the three fields ask for, with its suggested settings
  var pu = $('lPurpose').value;
  if (pu === 'scan' || pu === 'orient') return { kind: pu, test: pu, file: pu === 'scan' ? 'scan-offset' : 'orientation-check' };
  var o = LC.suggest($('lMat').value, $('lThick').value, pu);
  if (o.kind === 'kerf') o.test = 'kerf';
  return o;
}
function isGrid(p) { return !p.test; }
function material() { return LC.MATERIALS.filter(function (m) { return m.key === $('lMat').value; })[0]; }
function fillThick() {   // the thicknesses this material comes in, and the purposes it allows
  var m = material(), was = $('lThick').value;
  $('lThick').innerHTML = m.thick.map(function (t) { return '<option value="' + t.v + '">' + t.label + '</option>'; }).join('');
  $('lThick').value = m.thick.some(function (t) { return String(t.v) === was; }) ? was : m.def;
  $('thickLab').textContent = m.family === 'paper' ? 'Weight' : 'Thickness';
  var pu = $('lPurpose');
  [].forEach.call(pu.options, function (o) { var P = LC.PURPOSES.filter(function (x) { return x.key === o.value; })[0]; o.disabled = !P.machine && m.can.indexOf(o.value) < 0; });
  if (pu.selectedOptions[0].disabled) pu.value = 'cut';
}

// ------------------------------------------------------------------ suggested --
function load(p) {
  dirty = {};
  var machine = p.test === 'scan' || p.test === 'orient';
  $('lMat').disabled = $('lThick').disabled = machine;
  $('lThick').disabled = machine || p.kind === 'engrave';
  $('gridBox').hidden = !isGrid(p); $('kerfBox').hidden = p.test !== 'kerf'; $('scanBox').hidden = p.test !== 'scan';
  $('labelBox').hidden = p.test === 'orient'; $('titleBox').hidden = $('subBox').hidden = !isGrid(p);
  $('frameBox').hidden = !isGrid(p);
  if (p.label) setTrio('lb', p.label); else if (p.test === 'scan') setTrio('lb', [200, 12, 16]);
  if (isGrid(p)) {
    showAxis('pw', p.powers); showAxis('sp', p.speeds);
    $('lConst').checked = !!p.constant;
    $('lTitle').value = p.title; $('lFrame').checked = true;
    setTrio('fr', p.frame || LC.frameAuto(gridSpec()));
  } else if (p.test === 'kerf') {
    setTrio('kc', p.cut);
  } else if (p.test === 'scan') {
    $('scList').value = LC.SCAN_SPEEDS.join(', '); $('scPower').value = 20;
  }
  update();
}
function gridSpec(unit) {
  var p = test();
  return { unit: unit, tag: TAG, title: $('lTitle').value, sub: $('lSub').value, kind: p.kind, powers: list('pwList').map(function (v) { return Math.min(v, 100); }),
           speeds: list('spList'), constant: $('lConst').checked, label: trio('lb'), frame: trio('fr'), frameOn: $('lFrame').checked, flaps: !!p.flaps };
}

// ------------------------------------------------------------------- drawing --
function build(unit) {
  var p = test(), d;
  if (p.test === 'kerf') d = LC.kerf(p.thickness.v, trio('kc'), trio('lb'), TAG);
  else if (p.test === 'scan') d = LC.scan(list('scList').slice(0, MAXC), val('scPower') || 20, trio('lb'), TAG);
  else if (p.test === 'orient') d = LC.orient(TAG);
  else {
    var g = gridSpec(unit);
    if (!g.powers.length || !g.speeds.length) return null;
    d = LC.grid(g);
  }
  d.credit = CREDIT;
  return d;
}
function bad(t) { return t.some(function (v) { return !isFinite(v); }); }
function check() {
  var p = test();
  if (isGrid(p)) {
    var n = list('pwList').length * list('spList').length;
    if (!list('pwList').length || !list('spList').length) return 'Give at least one power and one speed.';
    if (n > MAXC) return n + ' squares: 25 at most, one layer colour each.';
    if (bad(trio('lb')) || (($('lFrame').checked || test().flaps) && bad(trio('fr')))) return 'Every speed and power needs a number.';
  }
  if (p.test === 'kerf' && (bad(trio('kc')) || bad(trio('lb')))) return 'Every speed and power needs a number.';
  if (p.test === 'scan' && bad(trio('lb'))) return 'Every speed and power needs a number.';
  if (p.test === 'scan' && !list('scList').length) return 'Give at least one speed.';
  return '';
}
var SVGNS = 'http://www.w3.org/2000/svg';
function render(d) {
  var sheet = $('sheet'); sheet.textContent = '';
  if (!d) return;
  var b = d.bounds(), m = 4, svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', [b[0] - m, b[1] - m, b[2] - b[0] + 2 * m, b[3] - b[1] + 2 * m].join(' '));
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  Object.keys(d.layers).map(Number).forEach(function (ci) {
    var L = d.layers[ci], g = document.createElementNS(SVGNS, 'g'), col = '#' + LC.LB[ci];
    g.setAttribute('stroke', col); g.setAttribute('fill', L.mode === 'scan' ? col : 'none'); g.setAttribute('class', ci === 0 ? 'lab' : 'cut');
    if (L.mode === 'scan') g.setAttribute('fill-opacity', '.75');
    d.items.forEach(function (it) {
      if (it[0] !== ci) return;
      var path = document.createElementNS(SVGNS, 'path');
      path.setAttribute('d', 'M' + it[1].map(function (q) { return q[0].toFixed(3) + ',' + q[1].toFixed(3); }).join('L') + (it[2] ? 'Z' : ''));
      g.appendChild(path);
    });
    svg.appendChild(g);
  });
  var order = d.runOrder();
  d.cells.forEach(function (c) {
    var r = document.createElementNS(SVGNS, 'rect');
    r.setAttribute('x', c.x - 3); r.setAttribute('y', c.y - 3); r.setAttribute('width', c.w + 6); r.setAttribute('height', c.h + 6);
    r.setAttribute('class', 'hit'); r.setAttribute('data-ci', c.ci);
    svg.appendChild(r);
  });
  svg.addEventListener('pointerover', function (e) {
    var ci = e.target.getAttribute && e.target.getAttribute('data-ci');
    if (ci === null || ci === undefined) return;
    var L = d.layers[ci], k = order.indexOf(+ci) + 1;
    readout('C' + (ci < 10 ? '0' : '') + ci + ' · ' + LC.num(L.max) + '% · ' + LC.num(L.speed) + 'mm/s · ' + (L.mode === 'scan' ? 'ENGRAVE' : 'MIN ' + LC.num(L.min) + '%') + ' · RUNS ' + k + ' OF ' + order.length, true);
  });
  svg.addEventListener('pointerleave', function () { readout(summary(d)); });
  sheet.appendChild(svg);
}
function summary(d) {
  var b = d.bounds();
  return 'READY · ' + Math.round(b[2] - b[0]) + ' × ' + Math.round(b[3] - b[1]) + 'mm · ' + d.runOrder().length + ' LAYERS';
}
function readout(t, live) { $('readText').textContent = t; $('readout').classList.toggle('busy', !!live); }

function update() {
  var p = test(), err = check();
  if (isGrid(p)) {
    var np = list('pwList').length, ns = list('spList').length;
    $('pwSteps').max = Math.max(2, Math.floor(MAXC / Math.max(1, ns))); $('spSteps').max = Math.max(2, Math.floor(MAXC / Math.max(1, np)));
    if (!dirty.fr && list('pwList').length && list('spList').length) setTrio('fr', p.frame || LC.frameAuto(gridSpec()));
    $('frameSet').hidden = !$('lFrame').checked && !p.flaps;
    tip($('frameBox'), p.flaps ? 'These cutting settings also cut the three free sides of every flap, so they must go right through the sheet. Tick to cut the coupon free as well.' : TIPS.frameBox);
  }
  msg(err);
  drawing = err ? null : build();
  render(drawing);
  if (drawing) readout(summary(drawing)); else readout('CHECK THE SETTINGS');
  var scanning = drawing && drawing.runOrder().some(function (ci) { return drawing.layers[ci].mode === 'scan'; });
  ['sRld', 'sLb', 'sSvg', 'sDxf', 'sCsv'].forEach(function (id) { $(id).disabled = !drawing; });
  var u = drawing ? LC.uls(drawing, slug()) : null;
  $('sAi').disabled = !u || !u.files;
  tip($('sAi'), u && !u.files ? u.why : TIPS.sAi);
  $('sRd').disabled = !drawing || scanning;
  tip($('sRd'), scanning ? 'Engraving is not decoded for Ruida jobs yet, so this test has no .rd. Open the .rld in RDWorks and send it from there.' : TIPS.sRd);
  tip($('purposeField'), p.test === 'orient' ? 'A 70 × 34mm card with TOP F and an arrow to the right, at very low power. Run it once on scrap: if the F reads backwards or upside down, the machine mirrors the file.'
    : p.test === 'kerf' ? 'A comb of eight slots from 0.4mm under to 0.3mm over the sheet thickness, a test strip, and a 20mm square. The tightest slot the strip fits is your offset.'
    : p.test === 'scan' ? 'Rows of bars engraved in both directions, one speed each. Doubled or jagged vertical edges show the scan offset to enter in the controller for that speed.'
    : p.kind === 'score' ? 'A grid of small flaps. Three sides of each are cut through, and the fourth is scored at its own power and speed. Fold every flap up: the right setting bends easily into a sharp, straight crease without cracking or tearing off.'
    : p.kind === 'engrave' ? 'A grid of filled squares, each etched at its own power and speed, 0.1mm between lines.'
    : 'A grid of squares, each cut at its own power and speed. The fastest square that drops out cleanly is your setting.');
  if (drawing) {
    var b = drawing.bounds();
    $('under').textContent = 'Layer order: ' + drawing.runOrder().map(function (ci) { return drawing.layers[ci]; }).filter(function (L, i, a) { return i === 0 || i === a.length - 1 || a.length < 5; })
      .map(function (L) { return L.name; }).join(', ').replace(/, ([^,]*)$/, drawing.runOrder().length >= 5 ? ', the squares row by row, $1' : ', $1');
  } else $('under').textContent = '';
  if (share) share.refresh();
}
function msg(t, warn) { var m = $('msg'); m.hidden = !t; m.textContent = t || ''; m.classList.toggle('warn', !!warn); }

// --------------------------------------------------------------------- saving --
function slug() { return 'laser-' + test().file; }
function save(data, ext, type) {
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: type || 'application/octet-stream' }));
  a.download = slug() + ext; document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function gunzip(url) {
  return fetch(url).then(function (r) {
    if (!r.ok) throw new Error('Could not load ' + url);
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot unpack the RDWorks machine file. Try a current Chrome, Edge, Firefox, or Safari.');
    return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  });
}
function template() {
  if ($('lTpl').value === 'own') {
    if (tplOwn) return Promise.resolve(tplOwn);
    return Promise.reject(new Error('Choose your two RDWorks files under Ruida options first.'));
  }
  if (tplLab) return Promise.resolve(tplLab);
  return Promise.all([gunzip('rdworks-empty.rld.gz'), gunzip('rdworks-one-rect.rld.gz')]).then(function (f) { return (tplLab = new LC.Template(f[0], f[1])); });
}
function notes() {
  var d = drawing;
  return 'Run order = layer order: labels first (a light score), the test, the frame last. ' +
         'Settings are starting points for a 150W CO2 tube; scale them for your machine. ' + CREDIT + '.' + (d ? '' : '');
}
function readFile(input) {
  return new Promise(function (ok, no) { var f = input.files[0]; if (!f) return no(new Error('')); var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsArrayBuffer(f); });
}
function loadOwn() {
  tplOwn = null;
  if (!$('fEmpty').files[0] || !$('fRect').files[0]) return;
  Promise.all([readFile($('fEmpty')), readFile($('fRect'))]).then(function (f) {
    tplOwn = new LC.Template(f[0], f[1]);
    msg('Your RDWorks files are read: bed ' + Math.round(tplOwn.bed[0]) + ' × ' + Math.round(tplOwn.bed[1]) + 'mm.');
  }).catch(function (e) { msg(e.message || 'Those files could not be read.', true); });
}

$('sRld').addEventListener('click', async function () { if (window.YAShare && !(await YAShare.credit())) return;
  template().then(function (t) { save(LC.rld(t, drawing, $('lFlip').checked), '.rld'); }).catch(function (e) { msg(e.message, true); });
});
$('sRd').addEventListener('click', async function () { if (window.YAShare && !(await YAShare.credit())) return;
  template().then(function (t) { var b = LC.rd(t, drawing); if (b) save(b, '.rd'); }).catch(function (e) { msg(e.message, true); });
});
$('sLb').addEventListener('click', async function () { if (window.YAShare && !(await YAShare.credit())) return; save(LC.lbrn(drawing, notes()), '.lbrn2', 'application/xml'); });
$('sSvg').addEventListener('click', async function () { if (window.YAShare && !(await YAShare.credit())) return; save(LC.svg(drawing), '.svg', 'image/svg+xml'); });
$('sDxf').addEventListener('click', async function () { if (window.YAShare && !(await YAShare.credit())) return; save(LC.dxf(drawing), '.dxf', 'application/dxf'); });
$('sAi').addEventListener('click', async function () { if (window.YAShare && !(await YAShare.credit())) return;
  var u = LC.uls(build('%'), slug());   // Universal's driver takes speed in percent: the coupon says so
  if (u.files) save(LC.zip(u.files), '-illustrator.zip', 'application/zip');
});
$('sCsv').addEventListener('click', async function () { if (window.YAShare && !(await YAShare.credit())) return; save(LC.csv(drawing), '-settings.csv', 'text/csv'); });

// -------------------------------------------------------------------- wiring --
$('lMat').addEventListener('change', function () { fillThick(); load(test()); });
$('lThick').addEventListener('change', function () { load(test()); });
$('lPurpose').addEventListener('change', function () { load(test()); });
$('bReset').addEventListener('click', function () { load(test()); });
['pw', 'sp'].forEach(function (k) {
  var other = k === 'pw' ? 'sp' : 'pw';
  var regen = function () {
    var a = val(k + 'From'), b = val(k + 'To'), n = Math.round(val(k + 'Steps'));
    if (!isFinite(a) || !isFinite(b) || !isFinite(n)) return;
    var cap = Math.max(1, Math.floor(MAXC / Math.max(1, list(other + 'List').length)));
    n = Math.max(1, Math.min(n, cap, 12)); $(k + 'Steps').value = n;     // stops at the last count that fits 25 squares
    if (k === 'pw') { a = Math.min(a, 100); b = Math.min(b, 100); }
    var v = n === 1 ? [nice(a, 1)] : spread(a, b, n);
    $(k + 'List').value = v.map(LC.num).join(', ');
    update();
  };
  [k + 'From', k + 'To', k + 'Steps'].forEach(function (id) { $(id).addEventListener('input', regen); });
  $(k + 'List').addEventListener('input', update);
  $(k + 'List').addEventListener('change', function () { var v = list(k + 'List'); if (v.length) showAxis(k, v); update(); });
});
['fr', 'kc'].forEach(function (k) { ['Speed', 'Min', 'Max'].forEach(function (s) { $(k + s).addEventListener('input', function () { dirty[k] = true; update(); }); }); });
['lbSpeed', 'lbMin', 'lbMax', 'lTitle', 'lSub', 'scList', 'scPower', 'lConst', 'lFrame'].forEach(function (id) { $(id).addEventListener('input', update); });
$('lTpl').addEventListener('change', function () { $('ownTpl').hidden = $('lTpl').value !== 'own'; });
$('fEmpty').addEventListener('change', loadOwn); $('fRect').addEventListener('change', loadOwn);

// ------------------------------------------------------- the Instagram image --
function picture(w, h) {   // the coupon on white, each layer in its colour, at about w × h
  var d = drawing, b = d.bounds(), bw = b[2] - b[0], bh = b[3] - b[1], k = Math.min(w / bw, h / bh);
  var cv = document.createElement('canvas'); cv.width = Math.round(bw * k + 2 * 8); cv.height = Math.round(bh * k + 2 * 8);
  var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
  g.lineJoin = g.lineCap = 'round';
  d.runOrder().forEach(function (ci) {
    var L = d.layers[ci], col = '#' + LC.LB[ci];
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = Math.max(1.5, k * (ci === 0 ? 0.22 : 0.3));
    d.items.forEach(function (it) {
      if (it[0] !== ci) return;
      g.beginPath();
      it[1].forEach(function (q, i) { var x = 8 + (q[0] - b[0]) * k, y = 8 + (q[1] - b[1]) * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
      if (it[2]) g.closePath();
      if (L.mode === 'scan') { g.globalAlpha = 0.8; g.fill('evenodd'); g.globalAlpha = 1; }
      g.stroke();
    });
  });
  return cv;
}
function shareTitle() {
  var p = test();
  if (p.test === 'scan') return 'Scan offset';
  if (p.test === 'orient') return 'Orientation check';
  var what = ({ cut: 'Cut', score: 'Score', engrave: 'Etch', kerf: 'Fit' })[p.kind];
  return what + ': ' + p.material.name.charAt(0).toLowerCase() + p.material.name.slice(1) + (p.kind === 'engrave' ? '' : ', ' + p.thickness.label);
}
function range(v, u) { var a = Math.min.apply(null, v), b = Math.max.apply(null, v); return (a === b ? LC.num(a) : LC.num(a) + '–' + LC.num(b)) + u + ', ' + v.length + ' step' + (v.length > 1 ? 's' : ''); }
function shareDetails() {
  var p = test(), d = drawing, b = d.bounds(), o = [];
  if (isGrid(p)) { o.push('Power ' + range(list('pwList'), '%')); o.push('Speed ' + range(list('spList'), 'mm/s')); }
  else if (p.test === 'kerf') o.push('Sheet ' + p.thickness.label + ', slots −0.4 to +0.3mm');
  else if (p.test === 'scan') o.push('Speed ' + range(list('scList').slice(0, MAXC), 'mm/s') + ', power ' + LC.num(val('scPower')) + '%');
  o.push(d.runOrder().length + ' layers, ' + Math.round(b[2] - b[0]) + ' × ' + Math.round(b[3] - b[1]) + 'mm');
  return o;
}
share = window.YAShare ? YAShare.attach({ tool: 'Laser calibration', url: 'yardenamir.com/tools/laser-calibration', button: $('moreRow'),
  ready: function () { return !!drawing; }, picture: picture, title: shareTitle, details: shareDetails, file: slug }) : null;

Object.keys(TIPS).forEach(function (id) { tip($(id), TIPS[id]); });
$('lMat').innerHTML = LC.MATERIALS.map(function (m) { return '<option value="' + m.key + '">' + m.name + '</option>'; }).join('');
$('lPurpose').innerHTML = LC.PURPOSES.filter(function (x) { return !x.machine; }).map(function (x) { return '<option value="' + x.key + '">' + x.name + '</option>'; }).join('') +
  '<optgroup label="The machine itself">' + LC.PURPOSES.filter(function (x) { return x.machine; }).map(function (x) { return '<option value="' + x.key + '">' + x.name + '</option>'; }).join('') + '</optgroup>';
$('lMat').value = 'plywood'; $('lPurpose').value = 'cut';
fillThick();
load(test());
})();
