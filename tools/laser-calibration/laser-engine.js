/* Laser calibration engine: test coupons and the files that carry them.
   A port of studioya/ruida_tools (examples/make_calibration.py, make_rld.py, make_paper_cal.py;
   src/rldwriter.py, src/rdwriter.py). The .rld and .rd byte layouts are the ones decoded there;
   the .rd command names and number encodings follow MeerK40t's rdjob.py (MIT, (c) 2021 meerk40t).
   Plain script: window.LC in the browser, module.exports in node. No dependencies. */
(function (root) {
'use strict';

// ------------------------------------------------------------------ palette --
// LightBurn's default layer colours C00..C29: one colour = one layer setting
var LB = ['000000', '0000FF', 'FF0000', '00E000', 'D0D000', 'FF8000', '00E0E0', 'FF00FF', 'B4B4B4', '0000A0',
          'A00000', '00A000', 'A0A000', 'C08000', '00A0FF', 'A000A0', '808080', '7D87B9', 'BB7784', '4A6FE3',
          'D33F6A', '8CD78C', 'F0B98D', 'F6C4E1', 'FA9ED4', '500A78', 'B45A00', '004754', '86FA88', 'FFDB66'];
// nearest AutoCAD index colour that still maps back to the same LightBurn colour (ezdxf, from make_calibration.nearest_aci)
var ACI = [250, 5, 1, 3, 40, 30, 4, 6, 9, 172, 12, 92, 52, 42, 140, 212, 8, 143, 233, 171, 243, 91, 31, 7, 221, 204, 32, 136, 91, 41];
var LABEL = 0, FRAME = 29;
var TEST_COLORS = []; for (var c = 1; c < 27; c++) if (c !== 21) TEST_COLORS.push(c);   // 25 cells; C21 has no clean DXF index colour
var MAX_CELLS = TEST_COLORS.length;

// ---------------------------------------------------------- single-stroke text --
// Hershey "futural" (the HersheyFonts package): per character [left side, advance, strokes]; a stroke is
// pairs of characters, each a coordinate offset from 'R'
var FONT = {"cap":-12,"bottom":16,"g":{" ":[-8,16,[]],"!":[-5,10,["RFRT","RYQZR[SZRY"]],"\"":[-8,16,["NFNM","VFVM"]],"#":[-10,21,["SBLb","YBRb","LOZO","KUYU"]],"$":[-10,20,["PBP_","TBT_","YIWGTFPFMGKIKKLMMNOOUQWRXSYUYXWZT[P[MZKX"]],"%":[-12,24,["[FI[","NFPHPJOLMMKMIKIIJGLFNFPGSHVHYG[F","WTUUTWTYV[X[ZZ[X[VYTWT"]],"&":[-13,26,["\\O\\N[MZMYNXPVUTXRZP[L[JZIYHWHUISJRQNRMSKSIRGPFNGMIMKNNPQUXWZY[[[\\Z\\Y"]],"'":[-5,10,["RHQGRFSGSIRKQL"]],"(":[-7,14,["VBTDRGPKOPOTPYR]T`Vb"]],")":[-7,14,["NBPDRGTKUPUTTYR]P`Nb"]],"*":[-8,16,["RLRX","MOWU","WOMU"]],"+":[-13,26,["RIR[","IR[R"]],",":[-4,8,["SWRXQWRVSWSYQ["]],"-":[-13,26,["IR[R"]],".":[-4,8,["RVQWRXSWRV"]],"/":[-11,22,["[BIb"]],"0":[-10,20,["QFNGLJKOKRLWNZQ[S[VZXWYRYOXJVGSFQF"]],"1":[-10,20,["NJPISFS["]],"2":[-10,20,["LKLJMHNGPFTFVGWHXJXLWNUQK[Y["]],"3":[-10,20,["MFXFRNUNWOXPYSYUXXVZS[P[MZLYKW"]],"4":[-10,20,["UFKTZT","UFU["]],"5":[-10,20,["WFMFLOMNPMSMVNXPYSYUXXVZS[P[MZLYKW"]],"6":[-10,20,["XIWGTFRFOGMJLOLTMXOZR[S[VZXXYUYTXQVOSNRNOOMQLT"]],"7":[-10,20,["YFO[","KFYF"]],"8":[-10,20,["PFMGLILKMMONSOVPXRYTYWXYWZT[P[MZLYKWKTLRNPQOUNWMXKXIWGTFPF"]],"9":[-10,20,["XMWPURRSQSNRLPKMKLLINGQFRFUGWIXMXRWWUZR[P[MZLX"]],":":[-4,8,["ROQPRQSPRO","RVQWRXSWRV"]],";":[-4,8,["ROQPRQSPRO","SWRXQWRVSWSYQ["]],"<":[-12,24,["ZIJRZ["]],"=":[-13,26,["IO[O","IU[U"]],">":[-12,24,["JIZRJ["]],"?":[-9,18,["LKLJMHNGPFTFVGWHXJXLWNVORQRT","RYQZR[SZRY"]],"@":[-13,27,["WNVLTKQKOLNMMPMSNUPVSVUUVS","QKOMNPNSOUPV","WKVSVUXVZV\\T]Q]O\\L[JYHWGTFQFNGLHJJILHOHRIUJWLYNZQ[T[WZYYZX","XKWSWUXV"]],"A":[-9,18,["RFJ[","RFZ[","MTWT"]],"B":[-11,21,["KFK[","KFTFWGXHYJYLXNWOTP","KPTPWQXRYTYWXYWZT[K["]],"C":[-10,21,["ZKYIWGUFQFOGMILKKNKSLVMXOZQ[U[WZYXZV"]],"D":[-11,21,["KFK[","KFRFUGWIXKYNYSXVWXUZR[K["]],"E":[-10,19,["LFL[","LFYF","LPTP","L[Y["]],"F":[-10,18,["LFL[","LFYF","LPTP"]],"G":[-10,21,["ZKYIWGUFQFOGMILKKNKSLVMXOZQ[U[WZYXZVZS","USZS"]],"H":[-11,22,["KFK[","YFY[","KPYP"]],"I":[-4,8,["RFR["]],"J":[-8,16,["VFVVUYTZR[P[NZMYLVLT"]],"K":[-11,21,["KFK[","YFKT","POY["]],"L":[-10,17,["LFL[","L[X["]],"M":[-12,24,["JFJ[","JFR[","ZFR[","ZFZ["]],"N":[-11,22,["KFK[","KFY[","YFY["]],"O":[-11,22,["PFNGLIKKJNJSKVLXNZP[T[VZXXYVZSZNYKXIVGTFPF"]],"P":[-11,21,["KFK[","KFTFWGXHYJYMXOWPTQKQ"]],"Q":[-11,22,["PFNGLIKKJNJSKVLXNZP[T[VZXXYVZSZNYKXIVGTFPF","SWY]"]],"R":[-11,21,["KFK[","KFTFWGXHYJYLXNWOTPKP","RPY["]],"S":[-10,20,["YIWGTFPFMGKIKKLMMNOOUQWRXSYUYXWZT[P[MZKX"]],"T":[-8,16,["RFR[","KFYF"]],"U":[-11,22,["KFKULXNZQ[S[VZXXYUYF"]],"V":[-9,18,["JFR[","ZFR["]],"W":[-12,24,["HFM[","RFM[","RFW[","\\FW["]],"X":[-10,20,["KFY[","YFK["]],"Y":[-9,18,["JFRPR[","ZFRP"]],"Z":[-10,20,["YFK[","KFYF","K[Y["]],"[":[-7,14,["OBOb","PBPb","OBVB","ObVb"]],"\\":[-7,14,["KFY^"]],"]":[-7,14,["TBTb","UBUb","NBUB","NbUb"]],"^":[-8,16,["RDJR","RDZR"]],"_":[-9,18,["Ib[b"]],"`":[-4,8,["SKQMQORPSORNQO"]],"a":[-9,19,["XMX[","XPVNTMQMONMPLSLUMXOZQ[T[VZXX"]],"b":[-10,19,["LFL[","LPNNPMSMUNWPXSXUWXUZS[P[NZLX"]],"c":[-9,18,["XPVNTMQMONMPLSLUMXOZQ[T[VZXX"]],"d":[-9,19,["XFX[","XPVNTMQMONMPLSLUMXOZQ[T[VZXX"]],"e":[-9,18,["LSXSXQWOVNTMQMONMPLSLUMXOZQ[T[VZXX"]],"f":[-5,12,["WFUFSGRJR[","OMVM"]],"g":[-9,19,["XMX]W`VaTbQbOa","XPVNTMQMONMPLSLUMXOZQ[T[VZXX"]],"h":[-9,19,["MFM[","MQPNRMUMWNXQX["]],"i":[-4,8,["QFRGSFREQF","RMR["]],"j":[-5,10,["RFSGTFSERF","SMS^RaPbNb"]],"k":[-9,17,["MFM[","WMMW","QSX["]],"l":[-4,8,["RFR["]],"m":[-15,30,["GMG[","GQJNLMOMQNRQR[","RQUNWMZM\\N]Q]["]],"n":[-9,19,["MMM[","MQPNRMUMWNXQX["]],"o":[-9,19,["QMONMPLSLUMXOZQ[T[VZXXYUYSXPVNTMQM"]],"p":[-10,19,["LMLb","LPNNPMSMUNWPXSXUWXUZS[P[NZLX"]],"q":[-9,19,["XMXb","XPVNTMQMONMPLSLUMXOZQ[T[VZXX"]],"r":[-7,13,["OMO[","OSPPRNTMWM"]],"s":[-8,17,["XPWNTMQMNNMPNRPSUTWUXWXXWZT[Q[NZMX"]],"t":[-5,12,["RFRWSZU[W[","OMVM"]],"u":[-9,19,["MMMWNZP[S[UZXW","XMX["]],"v":[-8,16,["LMR[","XMR["]],"w":[-11,22,["JMN[","RMN[","RMV[","ZMV["]],"x":[-8,17,["MMX[","XMM["]],"y":[-8,16,["LMR[","XMR[P_NaLbKb"]],"z":[-8,17,["XMM[","MMXM","M[X["]],"{":[-7,14,["TBRCQDPFPHQJRKSMSOQQ","RCQEQGRISJTLTNSPORSTTVTXSZR[Q]Q_Ra","QSSUSWRYQZP\\P^Q`RaTb"]],"|":[-4,8,["RBRb"]],"}":[-7,14,["PBRCSDTFTHSJRKQMQOSQ","RCSESGRIQJPLPNQPURQTPVPXQZR[S]S_Ra","SSQUQWRYSZT\\T^S`RaPb"]],"~":[-12,24,["IUISJPLONOPPTSVTXTZS[Q","ISJQLPNPPQTTVUXUZT[Q[O"]]}};

function textLines(s, x, y, h, anchor) {
  // cap height h (mm), baseline at y (y-down), as make_calibration.text_lines
  var factor = h / 0.75, sc = factor / (FONT.bottom - FONT.cap), sx = sc, sy = -sc, yofs = FONT.bottom * sc, xofs = 0, segs = [];
  for (var i = 0; i < s.length; i++) {
    var g = FONT.g[s[i]]; if (!g) continue;
    for (var k = 0; k < g[2].length; k++) {
      var st = g[2][k], pts = [];
      for (var j = 0; j + 1 < st.length; j += 2) pts.push([xofs + (st.charCodeAt(j) - 82 - g[0]) * sx, yofs + (st.charCodeAt(j + 1) - 82) * sy]);
      for (j = 0; j + 1 < pts.length; j++) segs.push([pts[j], pts[j + 1]]);
    }
    xofs += 0 + sx * g[1];
  }
  if (!segs.length) return [];
  var base = h / 0.75 * 0.25, mn = Infinity, mx = -Infinity;
  segs.forEach(function (sg) { sg.forEach(function (p) { if (p[0] < mn) mn = p[0]; if (p[0] > mx) mx = p[0]; }); });
  var w = mx - mn, dx = ({ left: 0, center: -w / 2, right: -w })[anchor || 'left'] - mn;
  return segs.map(function (sg) { return [[x + sg[0][0] + dx, y - (sg[0][1] - base)], [x + sg[1][0] + dx, y - (sg[1][1] - base)]]; });
}
function textWidth(s, h) {
  var t = textLines(s, 0, 0, h); if (!t.length) return 0;
  var mn = Infinity, mx = -Infinity; t.forEach(function (sg) { sg.forEach(function (p) { mn = Math.min(mn, p[0]); mx = Math.max(mx, p[0]); }); });
  return mx - mn;
}

// ------------------------------------------------------------------ drawing --
// shapes in mm, y DOWN; one colour index per layer
function Drawing(name, title) { this.name = name; this.title = title; this.layers = {}; this.items = []; this.cells = []; }
Drawing.prototype.poly = function (ci, pts, closed) { this.items.push([ci, pts, closed !== false]); };
Drawing.prototype.rect = function (ci, x, y, w, h) { this.poly(ci, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]); };
Drawing.prototype.text = function (ci, s, x, y, h, anchor) { var me = this; textLines(s, x, y, h, anchor).forEach(function (sg) { me.poly(ci, sg, false); }); };
// text that never runs past `width`: its cap height steps down until it fits
Drawing.prototype.fit = function (ci, s, x, y, h, width, anchor) { var w = textWidth(s, h); this.text(ci, s, x, y, w > width ? h * width / w : h, anchor); };
Drawing.prototype.bounds = function () {
  var a = [Infinity, Infinity, -Infinity, -Infinity];
  this.items.forEach(function (it) { it[1].forEach(function (p) { a[0] = Math.min(a[0], p[0]); a[1] = Math.min(a[1], p[1]); a[2] = Math.max(a[2], p[0]); a[3] = Math.max(a[3], p[1]); }); });
  return a;
};
// layers: { ci: {name, mode: 'cut'|'scan', speed, min, max, interval, bidir, purpose, order} }, run in `order`
Drawing.prototype.layer = function (ci, L) { this.layers[ci] = L; };
Drawing.prototype.runOrder = function () { var L = this.layers; return Object.keys(L).map(Number).sort(function (a, b) { return L[a].order - L[b].order; }); };

// ------------------------------------------------------------------ presets --
// starting points for a 150W CO2 tube (a Ruida machine), not measured; from ruida_tools
var LABEL_SET = { thin: [400, 10, 10], cardboard: [300, 12, 10], wood: [200, 18, 12], acrylic: [200, 16, 12], paper: [700, 10, 10] };
var PRESETS = [
  { key: 'cut-thin', group: 'Cut', name: 'Paper, textile, veneer, up to 1mm', title: 'CUT  paper / textile / veneer  <=1mm', family: 'thin', kind: 'cut',
    powers: [12, 15, 18, 22, 26], speeds: [100, 200, 300, 400, 500] },
  { key: 'cut-paper', group: 'Cut', name: 'Paper and card, 120–250gsm', title: 'PAPER CUT-THROUGH  120-250gsm', family: 'paper', kind: 'cut', constant: true,
    powers: [10, 12, 14, 17, 20], speeds: [100, 200, 300, 400, 500], frame: [150, 18, 18] },
  { key: 'cut-cardboard', group: 'Cut', name: 'Cardboard, greyboard, 1–4mm', title: 'CUT  cardboard / greyboard  1-4mm', family: 'cardboard', kind: 'cut',
    powers: [15, 20, 26, 33, 40], speeds: [30, 50, 80, 120, 180] },
  { key: 'cut-wood-thin', group: 'Cut', name: 'Plywood, MDF, solid wood, 3–5mm', title: 'CUT  plywood / MDF / solid wood  3-5mm', family: 'wood', kind: 'cut',
    powers: [45, 55, 65, 75, 85], speeds: [12, 18, 25, 32, 40] },
  { key: 'cut-wood-thick', group: 'Cut', name: 'Plywood 6–8mm, solid wood 6–10mm', title: 'CUT  plywood 6-8mm / solid wood 6-10mm', family: 'wood', kind: 'cut',
    powers: [58, 66, 74, 82, 90], speeds: [4, 6, 9, 12, 16] },
  { key: 'cut-acrylic-thin', group: 'Cut', name: 'Cast acrylic, 3–5mm', title: 'CUT  cast acrylic  3-5mm', family: 'acrylic', kind: 'cut',
    powers: [45, 55, 65, 75, 85], speeds: [8, 12, 16, 22, 30] },
  { key: 'cut-acrylic-thick', group: 'Cut', name: 'Cast acrylic, 6–8mm', title: 'CUT  cast acrylic  6-8mm', family: 'acrylic', kind: 'cut',
    powers: [58, 66, 74, 82, 90], speeds: [3, 5, 7, 9, 12] },
  { key: 'score-paper', group: 'Score and fold', name: 'Paper and card, 120–250gsm', title: 'PAPER SCORE / FOLD LINE', family: 'paper', kind: 'score', constant: true,
    powers: [10, 11, 12, 13, 14], speeds: [300, 400, 500, 600, 700], frame: [150, 18, 18] },
  { key: 'engrave-wood', group: 'Engrave', name: 'Wood, plywood, acrylic, cardboard', title: 'ENGRAVE  wood / ply / acrylic / cardboard', family: 'wood', kind: 'engrave',
    powers: [12, 18, 25, 35, 50], speeds: [150, 250, 350, 450, 550] },
  { key: 'engrave-thin', group: 'Engrave', name: 'Paper, textile, veneer', title: 'ENGRAVE  paper / textile / veneer', family: 'thin', kind: 'engrave',
    powers: [10, 12, 15, 18, 22], speeds: [200, 300, 400, 500, 600] },
  { key: 'engrave-paper', group: 'Engrave', name: 'Paper and card, 120–250gsm', title: 'PAPER ENGRAVE (scan)', family: 'paper', kind: 'engrave',
    powers: [10, 11, 12, 14, 16], speeds: [200, 300, 400, 500, 600], frame: [150, 18, 18] },
  { key: 'kerf', group: 'Fit and machine', name: 'Kerf and fit comb', test: 'kerf' },
  { key: 'scan', group: 'Fit and machine', name: 'Scan offset (bidirectional engraving)', test: 'scan' },
  { key: 'orient', group: 'Fit and machine', name: 'Orientation check', test: 'orient' }
];
var FILL_INTERVAL = 0.1;

// ------------------------------------------------- material, thickness, purpose --
// What a visitor picks. The suggested ranges are ruida_tools' starting points for a 150W CO2 tube (not measured):
// at 4mm and 8mm (wood, acrylic) they are the repo's two grids; other thicknesses are read between them, speed on a
// log scale. Cardboard's one grid is taken as 2.5mm and its speeds lean with thickness. Paper's middle weight is the
// repo's paper set; the lighter and heavier weights are its neighbours.
var MM = function (a) { return a.map(function (v) { return { v: v, label: num(v) + 'mm', file: num(v) + 'mm' }; }); };
var MATERIALS = [
  { key: 'paper', name: 'Paper and card', word: 'paper', family: 'paper', can: ['cut', 'score', 'engrave'], def: 'mid',
    thick: [{ v: 'light', label: 'Up to 120gsm', file: '120gsm' }, { v: 'mid', label: '120–250gsm', file: '120-250gsm' }, { v: 'heavy', label: '250–400gsm', file: '250-400gsm' }] },
  { key: 'cardboard', name: 'Cardboard and greyboard', word: 'cardboard', family: 'cardboard', can: ['cut', 'score', 'engrave', 'fit'], thick: MM([1, 1.5, 2, 3, 4]), def: 2 },
  { key: 'textile', name: 'Textile', word: 'textile', family: 'thin', can: ['cut', 'engrave'], thick: MM([0.5, 1]), def: 0.5 },
  { key: 'veneer', name: 'Veneer', word: 'veneer', family: 'thin', can: ['cut', 'engrave'], thick: MM([0.6, 1]), def: 0.6 },
  { key: 'plywood', name: 'Plywood', word: 'plywood', family: 'wood', can: ['cut', 'engrave', 'fit'], thick: MM([3, 4, 5, 6, 8, 10]), def: 4 },
  { key: 'mdf', name: 'MDF', word: 'MDF', family: 'wood', can: ['cut', 'engrave', 'fit'], thick: MM([3, 4, 5, 6]), def: 3 },
  { key: 'wood', name: 'Solid wood', word: 'solid wood', family: 'wood', can: ['cut', 'engrave', 'fit'], thick: MM([3, 4, 5, 6, 8, 10]), def: 4 },
  { key: 'acrylic', name: 'Cast acrylic', word: 'cast acrylic', family: 'acrylic', can: ['cut', 'engrave', 'fit'], thick: MM([3, 4, 5, 6, 8]), def: 3 }
];
var PURPOSES = [
  { key: 'cut', name: 'Cutting' }, { key: 'engrave', name: 'Etching' }, { key: 'score', name: 'Scoring folds' },
  { key: 'fit', name: 'Fitting pieces' }, { key: 'scan', name: 'Scan offset', machine: true }
];
var CUT = {
  wood:    { a: [4, [45, 55, 65, 75, 85], [12, 18, 25, 32, 40]], b: [8, [58, 66, 74, 82, 90], [4, 6, 9, 12, 16]] },
  acrylic: { a: [4, [45, 55, 65, 75, 85], [8, 12, 16, 22, 30]],  b: [8, [58, 66, 74, 82, 90], [3, 5, 7, 9, 12]] }
};
function tidy(v) { return v >= 10 ? Math.round(v) : Math.round(v * 2) / 2; }
function uniq(a) { return a.filter(function (v, i) { return a.indexOf(v) === i; }); }
// {kind, title, file, powers, speeds, constant, label: [speed, min, max], frame | null} for a grid; kerf adds cut: [speed, min, max]
function suggest(matKey, t, purpose) {
  var m = MATERIALS.filter(function (x) { return x.key === matKey; })[0] || MATERIALS[0];
  var th = m.thick.filter(function (x) { return String(x.v) === String(t); })[0] || m.thick[0];
  var ls = LABEL_SET[m.family], o = { material: m, thickness: th, label: [ls[0], ls[2], ls[1]], frame: null, constant: false };
  if (m.family === 'paper') { o.constant = true; o.frame = [150, 18, 18]; }
  var word = m.word, asc = function (x) { return x.replace(/–/g, '-'); };
  if (purpose === 'engrave') {
    o.kind = 'engrave'; o.title = 'ENGRAVE  ' + word; o.file = 'engrave-' + m.key; o.constant = false;
    if (m.family === 'paper') { o.powers = [10, 11, 12, 14, 16]; o.speeds = [200, 300, 400, 500, 600]; }
    else if (m.family === 'thin') { o.powers = [10, 12, 15, 18, 22]; o.speeds = [200, 300, 400, 500, 600]; }
    else { o.powers = [12, 18, 25, 35, 50]; o.speeds = [150, 250, 350, 450, 550]; }
    return o;
  }
  if (purpose === 'score') {
    o.kind = 'score'; o.title = 'SCORE  ' + word + '  ' + asc(th.label); o.file = 'score-' + m.key + '-' + th.file;
    if (m.family === 'cardboard') {   // a groove about half way through: the cutting grid's lower powers, run about three times as fast
      var fs = Math.pow(2.5 / th.v, 0.6);
      o.powers = [12, 15, 18, 22, 26]; o.speeds = uniq([100, 150, 200, 300, 400].map(function (v) { return Math.round(v * fs / 10) * 10; }));
    } else { o.powers = [10, 11, 12, 13, 14]; o.speeds = th.v === 'heavy' ? [200, 300, 400, 500, 600] : [300, 400, 500, 600, 700]; }
    // each score is the hinge of a flap, and the flaps' other three sides are cut through: the sheet's strongest cutting suggestion
    var c = suggest(matKey, t, 'cut'), cp = Math.max.apply(null, c.powers);
    o.flaps = true; o.frame = [Math.min.apply(null, c.speeds), c.constant ? cp : Math.max(10, cp - 10), cp];
    return o;
  }
  // cutting, and the cut a fit test is made with
  if (m.family === 'paper') {
    if (th.v === 'light') { o.powers = [10, 11, 12, 14, 16]; o.speeds = [200, 300, 400, 500, 600]; }
    else if (th.v === 'heavy') { o.powers = [12, 15, 18, 22, 26]; o.speeds = [100, 200, 300, 400, 500]; }
    else { o.powers = [10, 12, 14, 17, 20]; o.speeds = [100, 200, 300, 400, 500]; }
  } else if (m.family === 'thin') { o.powers = [12, 15, 18, 22, 26]; o.speeds = [100, 200, 300, 400, 500]; }
  else if (m.family === 'cardboard') {
    var f = Math.pow(2.5 / th.v, 0.6);
    o.powers = [15, 20, 26, 33, 40]; o.speeds = uniq([30, 50, 80, 120, 180].map(function (v) { return tidy(v * f); }));
  } else {
    var c = CUT[m.family], u = (th.v - c.a[0]) / (c.b[0] - c.a[0]), us = Math.max(-0.5, Math.min(1.5, u)), up = Math.max(-0.5, Math.min(1, u));
    o.speeds = uniq(c.a[2].map(function (v, i) { return tidy(v * Math.pow(c.b[2][i] / v, us)); }));
    o.powers = uniq(c.a[1].map(function (v, i) { return Math.max(10, Math.min(90, Math.round(v + (c.b[1][i] - v) * up))); }));
  }
  if (purpose === 'fit') {
    var mid = function (a) { return a[Math.floor(a.length / 2)]; }, pw = mid(o.powers);
    o.kind = 'kerf'; o.file = 'fit-' + m.key + '-' + th.file; o.cut = [mid(o.speeds), Math.max(10, pw - 10), pw]; o.title = 'KERF + FIT';
    return o;
  }
  o.kind = 'cut'; o.title = 'CUT  ' + word + '  ' + asc(th.label); o.file = 'cut-' + m.key + '-' + th.file;
  return o;
}
var KERF_CUT = { 3: [25, 55, 65], 4: [25, 55, 65], 5: [18, 65, 75], 6: [9, 64, 74], 8: [6, 66, 74], 10: [4, 74, 82] };   // plywood: speed, min, max
var SLOT_DELTAS = [-0.4, -0.3, -0.2, -0.1, 0.0, 0.1, 0.2, 0.3];
var SCAN_SPEEDS = [100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 700];

function kerfCut(t) {   // the nearest thickness in the plywood table
  var ks = Object.keys(KERF_CUT).map(Number), best = ks[0];
  ks.forEach(function (k) { if (Math.abs(k - t) < Math.abs(best - t)) best = k; });
  return KERF_CUT[best].slice();
}
function minPower(p, kind, constant) { return kind === 'engrave' || constant ? p : Math.max(10, p - 10); }
function num(v) { return String(Math.round(v * 1000) / 1000); }
function frameAuto(o) {   // the frame frees the coupon: the grid's strongest cut (make_rld.frame_setting)
  if (o.kind === 'engrave') return [18, 75, 85];
  var sp = Math.min.apply(null, o.speeds), pw = Math.max.apply(null, o.powers);
  return [sp, Math.max(10, pw - 10), pw];
}

// power x speed grid (make_calibration.make_grid, with make_paper_cal's score lines and constant power)
// o: {title, sub, kind: cut|score|engrave, powers, speeds, constant, label: [speed, min, max], frame: [speed, min, max] | null, frameOn}
function grid(o) {
  var d = new Drawing('grid', o.title), powers = o.powers, speeds = o.speeds;
  var fill = o.kind === 'engrave', pitch = 22.0, cell = fill ? 16.0 : 12.0, left = 26.0, top = 30.0;
  var W = left + pitch * speeds.length + 4, H = top + pitch * powers.length + 10;
  if (o.tag) { d.fit(LABEL, o.title, 4, 9, 4.0, W - 8); if (o.sub) d.fit(LABEL, o.sub, 4, 16, 2.5, W - 8); }
  else { d.text(LABEL, o.title, 4, 9, 4.0); if (o.sub) d.text(LABEL, o.sub, 4, 16, 2.5); }
  d.text(LABEL, 'SPEED ' + (o.unit || 'mm/s'), left + pitch * speeds.length / 2, 22, 2.5, 'center');
  d.text(LABEL, 'PWR%', 4, top + 2, 2.5);
  speeds.forEach(function (s, j) { d.text(LABEL, num(s), left + pitch * j + pitch / 2, top - 2, 3.0, 'center'); });
  var k = 0;
  powers.forEach(function (p, i) {
    var y = top + pitch * i;
    d.text(LABEL, num(p), left - 4, y + pitch / 2 + 1.5, 3.0, 'right');
    speeds.forEach(function (s, j) {
      var ci = TEST_COLORS[k]; k++;
      var x = left + pitch * j + (pitch - cell) / 2, y0 = y + (pitch - cell) / 2;
      if (o.kind === 'score' && o.flaps) {   // a flap to fold: the score is its hinge, the frame layer cuts its other three sides
        var fx = x - 1, fw = cell + 2, fy = y + 4, fh = 13;
        d.poly(ci, [[fx, fy], [fx + fw, fy]], false);
        d.poly(FRAME, [[fx, fy + 0.6], [fx, fy + fh], [fx + fw, fy + fh], [fx + fw, fy + 0.6]], false);
      }
      else if (o.kind === 'score') d.poly(ci, [[x - 1, y + pitch / 2], [x + cell + 1, y + pitch / 2]], false);
      else d.rect(ci, x, y0, cell, cell);
      var L = { name: 'P' + num(p) + '_S' + num(s), mode: fill ? 'scan' : 'cut', speed: s, max: p, min: minPower(p, o.kind, o.constant), order: k + 1,
                purpose: (o.kind === 'engrave' ? 'engrave' : o.kind) + ' cell, row P' + num(p) + ' / column S' + num(s), power: p, row: i, col: j };
      if (fill) { L.interval = FILL_INTERVAL; L.bidir = true; }
      d.layer(ci, L);
      d.cells.push({ ci: ci, x: x, y: y0, w: cell, h: cell, p: p, s: s });
    });
  });
  if (o.tag) d.text(LABEL, o.tag, 4, H - 3, tagH(o.tag, W - 8, 2.2));
  var lab = o.label;
  d.layer(LABEL, { name: 'labels', mode: 'cut', speed: lab[0], min: lab[1], max: lab[2], order: 1, purpose: 'labels, a light score; runs first' });
  var flaps = o.kind === 'score' && o.flaps;
  if (o.frameOn !== false || flaps) {
    var f = o.frame || frameAuto(o);
    if (o.frameOn !== false) d.rect(FRAME, 0, 0, W, H);
    d.layer(FRAME, flaps ? { name: 'cuts', mode: 'cut', speed: f[0], min: f[1], max: f[2], order: 27, purpose: 'cuts three sides of every flap' + (o.frameOn !== false ? ' and the outer frame' : '') + '; runs last' } : { name: 'frame', mode: 'cut', speed: f[0], min: f[1], max: f[2], order: 27, purpose: 'outer frame, frees the coupon; runs last' });
  }
  return d;
}

// the credit line fits the width it is given: its cap height steps down from h until it does
function tagH(s, width, h) { var w = textWidth(s, h); return w > width ? h * width / w : h; }

// kerf + fit comb for sheet thickness t (make_calibration.make_kerf); with a tag the body is 5mm deeper to hold it
function kerf(t, cut, lab, tag) {
  var d = new Drawing('kerf', 'KERF + FIT  t=' + num(t) + 'mm');
  var INNER = 2, OUTER = 1, depth = Math.max(10.0, 2 * t), gap = 8.0, body_h = tag ? 47.0 : 42.0, x = gap, pts = [[0, 0]], slot_x = [];
  var KS = 20.0;
  SLOT_DELTAS.forEach(function (dl) {
    var w = t + dl;
    pts.push([x, 0], [x, depth], [x + w, depth], [x + w, 0]);
    slot_x.push(x + w / 2); x += w + gap;
  });
  var L = x;
  pts.push([L, 0], [L, depth + body_h], [0, depth + body_h]);
  d.poly(OUTER, pts);
  slot_x.forEach(function (sx, i) {
    var dl = SLOT_DELTAS[i], s = (dl >= 0 ? '+' : '-') + Math.abs(dl).toFixed(1);
    if (tag) d.fit(LABEL, s === '+0.0' ? '0' : s, sx, depth + 6.5, 2.5, t + gap - 2.5, 'center'); else d.text(LABEL, s === '+0.0' ? '0' : s, sx, depth + 6.5, 2.5, 'center');
  });
  var T = function (str, y, h, width) { if (tag) d.fit(LABEL, str, 4, y, h, width); else d.text(LABEL, str, 4, y, h); };
  T('KERF + FIT   t=' + num(t) + 'mm   slot = t + label', depth + 14, 3.0, L - 8);
  var sx0 = L - KS - 6, sy0 = depth + 42.0 - KS - 4;
  d.rect(INNER, sx0, sy0, KS, KS);
  d.text(LABEL, '20', sx0 + KS / 2, sy0 + KS / 2 + 1.5, 3.0, 'center');
  T('kerf = (hole - square) / 2', depth + 22, 2.5, sx0 - 8);
  T('slide strip into slots; tightest', depth + 28, 2.5, sx0 - 8);
  T('slot that fits = your offset', depth + 33, 2.5, sx0 - 8);
  if (tag) d.text(LABEL, tag, 4, depth + 44.5, tagH(tag, L - 8, 2.2));
  var sy = depth + body_h + 6, sh = Math.max(12.0, 2 * t);
  d.rect(OUTER, 0, sy, 70, sh);
  T('TEST STRIP t=' + num(t), sy + sh / 2 + 1.5, 3.0, 62);
  d.layer(LABEL, { name: 'labels', mode: 'cut', speed: lab[0], min: lab[1], max: lab[2], order: 1, purpose: 'labels, a light score; runs first' });
  d.layer(INNER, { name: 'kerf square', mode: 'cut', speed: cut[0], min: cut[1], max: cut[2], order: 2, purpose: 'kerf square, your cut setting; runs second' });
  d.layer(OUTER, { name: 'comb and strip', mode: 'cut', speed: cut[0], min: cut[1], max: cut[2], order: 3, purpose: 'comb and strip outlines, the same cut; runs last' });
  return d;
}

// scan offset rows (make_calibration.make_scan)
function scan(speeds, power, lab, tag) {
  var d = new Drawing('scan', 'SCAN OFFSET  bidirectional engrave');
  d.text(LABEL, 'SCAN OFFSET  bidirectional fill', 4, 9, 4.0);
  d.text(LABEL, 'look for doubled / jagged vertical edges', 4, 16, 2.5);
  var top = 24.0, rowh = 14.0;
  speeds.forEach(function (s, i) {
    var ci = TEST_COLORS[i], y = top + i * rowh, x = 22.0;
    d.text(LABEL, num(s), 18, y + 7, 3.0, 'right');
    [0.6, 1.0, 1.5, 2.0, 3.0].forEach(function (w) { d.rect(ci, x, y, w, 9); x += w + 2.0; });
    d.rect(ci, x + 1, y, 20, 9);
    var cx = x + 32;
    d.poly(ci, [[cx, y], [cx + 4.5, y + 4.5], [cx, y + 9], [cx - 4.5, y + 4.5]]);
    d.layer(ci, { name: 'scan_S' + num(s), mode: 'scan', speed: s, min: power, max: power, interval: FILL_INTERVAL, bidir: true, order: i + 2,
                  purpose: 'scan row at ' + num(s) + 'mm/s; note the offset for the controller table', power: power, row: i });
    d.cells.push({ ci: ci, x: 22, y: y, w: cx + 4.5 - 22, h: 9, p: power, s: s });
  });
  d.text(LABEL, 'mm/s', 18, top - 3, 2.5, 'right');
  if (tag) d.text(LABEL, tag, 4, top + speeds.length * rowh + 2, tagH(tag, 86, 2.2));
  d.layer(LABEL, { name: 'labels', mode: 'cut', speed: lab[0], min: lab[1], max: lab[2], order: 1, purpose: 'labels, a light score; runs first' });
  return d;
}

// a small asymmetric job that shows at once if a machine cuts mirrored (make_rld.orientation_check)
function orient(tag) {
  var d = new Drawing('orient', 'orientation');
  if (tag) d.text(0, tag, 4, 32.2, tagH(tag, 62, 1.6));
  d.text(0, 'TOP  F', 4, 14, 8.0);
  d.poly(0, [[4, 24], [40, 24]], false);
  d.poly(0, [[34, 20], [40, 24], [34, 28]], false);
  d.text(0, 'RIGHT', 44, 27, 4.0);
  d.rect(1, 0, 0, 70, 34);
  d.layer(0, { name: 'text', mode: 'cut', speed: 400, min: 8, max: 10, order: 1, purpose: 'text, very light; only for checking orientation' });
  d.layer(1, { name: 'frame', mode: 'cut', speed: 400, min: 8, max: 10, order: 2, purpose: 'frame, very light' });
  return d;
}

// join a layer's two-point label strokes into polylines (fewer objects; make_rld.merge_segments)
function merged(items) {
  var out = [];
  items.forEach(function (it) {
    var ci = it[0], pts = it[1], closed = it[2], last = out[out.length - 1];
    if (!closed && last && last[0] === ci && !last[2] && Math.abs(last[1][last[1].length - 1][0] - pts[0][0]) < 1e-9 && Math.abs(last[1][last[1].length - 1][1] - pts[0][1]) < 1e-9)
      for (var i = 1; i < pts.length; i++) last[1].push(pts[i]);
    else out.push([ci, pts.slice(), closed]);
  });
  return out;
}

// ---------------------------------------------------------------------- SVG --
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function f3(v) { return v.toFixed(3); }
function svg(d) {
  var b = d.bounds(), m = 2, W = b[2] - b[0] + 2 * m, H = b[3] - b[1] + 2 * m;
  var out = ['<svg xmlns="http://www.w3.org/2000/svg" width="' + f3(W) + 'mm" height="' + f3(H) + 'mm" viewBox="' + f3(b[0] - m) + ' ' + f3(b[1] - m) + ' ' + f3(W) + ' ' + f3(H) + '">',
             '<title>' + esc(d.title) + '</title>'];
  if (d.credit) out.push('<desc>' + esc(d.credit) + '</desc>');
  Object.keys(d.layers).map(Number).sort(function (a, b) { return a - b; }).forEach(function (ci) {
    var L = d.layers[ci], col = '#' + LB[ci], fill = L.mode === 'scan' ? col : 'none';
    var set = L.name + ': ' + num(L.speed) + 'mm/s, ' + num(L.min) + '-' + num(L.max) + '%' + (L.mode === 'scan' ? ', engrave ' + L.interval + 'mm' : '');
    out.push('<g id="C' + (ci < 10 ? '0' : '') + ci + '" data-setting="' + esc(set) + '" stroke="' + col + '" stroke-width="0.1" fill="' + fill + '" fill-rule="evenodd">');
    d.items.forEach(function (it) {
      if (it[0] !== ci) return;
      out.push('<path d="M' + it[1].map(function (p) { return f3(p[0]) + ',' + f3(p[1]); }).join(' L') + (it[2] ? ' Z' : '') + '"/>');
    });
    out.push('</g>');
  });
  out.push('</svg>');
  return out.join('\n');
}

// ---------------------------------------------------------------------- DXF --
// AutoCAD R12 (AC1009): the version every laser program reads. One DXF layer per colour, mm, y up.
function dxf(d) {
  var o = [], p = function (code, v) { o.push(String(code), String(v)); };
  var lname = function (ci) { return ('C' + (ci < 10 ? '0' : '') + ci + '_' + d.layers[ci].name).replace(/[^A-Za-z0-9_\-]/g, '_').slice(0, 60); };
  if (d.credit) p(999, d.credit);
  p(0, 'SECTION'); p(2, 'HEADER'); p(9, '$ACADVER'); p(1, 'AC1009'); p(9, '$INSUNITS'); p(70, 4); p(9, '$MEASUREMENT'); p(70, 1); p(0, 'ENDSEC');
  p(0, 'SECTION'); p(2, 'TABLES'); p(0, 'TABLE'); p(2, 'LAYER'); p(70, Object.keys(d.layers).length);
  d.runOrder().forEach(function (ci) { p(0, 'LAYER'); p(2, lname(ci)); p(70, 0); p(62, ACI[ci]); p(6, 'CONTINUOUS'); });
  p(0, 'ENDTAB'); p(0, 'ENDSEC');
  p(0, 'SECTION'); p(2, 'ENTITIES');
  var g = function (v) { return (Math.round(v * 1e4) / 1e4).toString(); };
  merged(d.items).forEach(function (it) {
    var ci = it[0], pts = it[1];
    p(0, 'POLYLINE'); p(8, lname(ci)); p(62, ACI[ci]); p(66, 1); p(10, 0); p(20, 0); p(30, 0); p(70, it[2] ? 1 : 0);
    pts.forEach(function (q) { p(0, 'VERTEX'); p(8, lname(ci)); p(10, g(q[0])); p(20, g(-q[1])); p(30, 0); });
    p(0, 'SEQEND'); p(8, lname(ci));
  });
  p(0, 'ENDSEC'); p(0, 'EOF');
  return o.join('\r\n') + '\r\n';
}

// --------------------------------------------------------------- LightBurn --
// .lbrn2 project: each colour a layer with its speed and power already set; mm, y up
function lbrn(d, notes) {
  var b = d.bounds(), o = [], g = function (v) { return String(Math.round(v * 1e4) / 1e4); };
  var X = function (x) { return g(x - b[0] + 10); }, Y = function (y) { return g(b[3] - y + 10); };
  o.push('<?xml version="1.0" encoding="UTF-8"?>');
  o.push('<LightBurnProject AppVersion="1.4.03" FormatVersion="1" MaterialHeight="0" MirrorX="False" MirrorY="False">');
  o.push('    <Thumbnail Source=""/>');
  d.runOrder().forEach(function (ci, k) {
    var L = d.layers[ci], v = function (n, x) { o.push('        <' + n + ' Value="' + x + '"/>'); };
    o.push('    <CutSetting type="' + (L.mode === 'scan' ? 'Scan' : 'Cut') + '">');
    v('index', ci); v('name', esc(L.name)); v('minPower', num(L.min)); v('maxPower', num(L.max)); v('minPower2', num(L.min)); v('maxPower2', num(L.max));
    v('speed', num(L.speed)); v('priority', k); v('doOutput', 1); v('runBlower', 1);
    if (L.mode === 'scan') { v('scanOpt', 'mergeAll'); v('bidir', L.bidir ? 1 : 0); v('crossHatch', 0); v('overscan', 1); v('overscanPercent', 2.5); v('interval', L.interval); v('angle', 0); }
    o.push('    </CutSetting>');
  });
  merged(d.items).forEach(function (it) {
    var pts = it[1].slice(); if (it[2] && pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
    var n = pts.length, prims = [];
    for (var i = 0; i + 1 < n; i++) prims.push('L' + i + ' ' + (i + 1));
    if (it[2]) prims.push('L' + (n - 1) + ' 0');
    o.push('    <Shape Type="Path" CutIndex="' + it[0] + '">');
    o.push('        <XForm>1 0 0 1 0 0</XForm>');
    o.push('        <VertList>' + pts.map(function (q) { return 'V' + X(q[0]) + ' ' + Y(q[1]) + 'c0x1c1x1'; }).join('') + '</VertList>');
    o.push('        <PrimList>' + prims.join('') + '</PrimList>');
    o.push('    </Shape>');
  });
  o.push('    <Notes ShowOnLoad="' + (notes ? 1 : 0) + '" Notes="' + esc(notes || '') + '"/>');
  o.push('</LightBurnProject>');
  return o.join('\n') + '\n';
}

// ------------------------------------------------------------- RDWorks .rld --
// see ruida_tools docs/FORMAT.md. Built on two files saved by the target RDWorks: an empty project
// (header + 256-colour layer table) and one rectangle on the default layer (shape-block constants).
var TABLE_OFF = 0x191, REC = 0x26B, GROUP = 0x26D, SEG = 74, MODES = { scan: 0, cut: 1, dot: 2 };
var F_OUTPUT = 0x04, F_SPEED = 0x08, F_AIR = 0x30, F_MODE = 0x124, F_BIDIR = 0x134, F_INTERVAL = 0x135;
var OPTIONAL_FIELDS = { power2_on: [0x064, 'b'], speed_default: [0x068, 'b'], power_default: [0x06C, 'b'], seal: [0x18D, 'd'], close_delay: [0x195, 'd'],
                        open_delay: [0x19D, 'd'], sew_comp: [0x1A5, 'b'], through_mode: [0x1B3, 'b'], through_power1: [0x1B7, 'd'] };
// values for fields a layer doesn't set, so nothing is inherited from the template machine's palette history
var NEUTRAL = { power2_on: false, speed_default: false, power_default: false, seal: 0.06, close_delay: 0.0, open_delay: 0.0, sew_comp: false, through_mode: true, through_power1: 0.0 };

function u32(b, o) { return (b[o] | b[o + 1] << 8 | b[o + 2] << 16) + b[o + 3] * 16777216; }
function headerShift(b) { var t = b[0xFE], fo = 0x129 + t, f = b[fo], sh = b[fo + 1 + f]; return (t - 1) + (f - 8) + (sh - 6); }
function Template(empty, oneRect) {
  var e = new Uint8Array(empty), r = new Uint8Array(oneRect);
  if (String.fromCharCode.apply(null, e.subarray(1, 16)) !== 'RDFILEVER8.0.01') throw new Error('Not an RDWorks V8 project (.rld).');
  this.shift = headerShift(e); this.table = TABLE_OFF + this.shift; this.sec = 0x449C3 + this.shift;
  if (u32(e, this.sec) !== 0) throw new Error('The first file must be an empty RDWorks project.');
  this.prefix = e.slice(0, this.sec); this.trailer = e.slice(this.sec + 8);
  if (this.trailer.length !== 48) throw new Error('The empty project ends in an unexpected way.');
  var dv = new DataView(e.buffer, e.byteOffset, e.byteLength); this.bed = [dv.getFloat64(0x14, true), dv.getFloat64(0x1C, true)];
  var rsec = 0x449C3 + headerShift(r), ob = rsec + 4 + GROUP + 4, seg0 = ob + 53;
  this.shape_head = r.slice(ob, ob + 5);
  if ((r[seg0] | r[seg0 + 1] << 8) !== 0) throw new Error('The second file must hold one plain rectangle.');
  this.line_tag = r.slice(seg0 + 2, seg0 + 6); this.line_junk = r.slice(seg0 + 38, seg0 + 70); this.line_end = r.slice(seg0 + 70, seg0 + 74);
  this.shape_tail = r.slice(seg0 + 4 * SEG, r.length - 48);
  if (this.shape_tail.length !== 188) throw new Error('The rectangle project ends in an unexpected way.');
}
Template.prototype.color = function (i) { var o = this.table + i * REC; return this.prefix.slice(o, o + 4); };

function Buf() { this.parts = []; this.n = 0; }
Buf.prototype.bytes = function (a) { this.parts.push(a instanceof Uint8Array ? a : new Uint8Array(a)); this.n += a.length; return this; };
Buf.prototype.u32 = function (v) { var a = new Uint8Array(4); new DataView(a.buffer).setUint32(0, v, true); return this.bytes(a); };
Buf.prototype.f64 = function () { var a = new Uint8Array(8 * arguments.length), dv = new DataView(a.buffer); for (var i = 0; i < arguments.length; i++) dv.setFloat64(8 * i, arguments[i], true); return this.bytes(a); };
Buf.prototype.out = function () { var o = new Uint8Array(this.n), k = 0; this.parts.forEach(function (p) { o.set(p, k); k += p.length; }); return o; };

function layerPatch(buf, o, L) {
  var dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  buf[o + F_OUTPUT] = L.output === false ? 0 : 1;
  [L.speed, L.min, L.max, L.min2 === undefined ? 30 : L.min2, L.max2 === undefined ? 30 : L.max2].forEach(function (v, i) { dv.setFloat64(o + F_SPEED + 8 * i, +v, true); });
  buf[o + F_AIR] = L.air === false ? 0 : 1;
  buf[o + F_MODE] = MODES[L.mode];
  if ('bidir' in L) buf[o + F_BIDIR] = L.bidir ? 1 : 0;
  if ('interval' in L) dv.setFloat64(o + F_INTERVAL, +L.interval, true);
  Object.keys(OPTIONAL_FIELDS).forEach(function (k) {
    if (!(k in L)) return;
    var f = OPTIONAL_FIELDS[k];
    if (f[1] === 'd') dv.setFloat64(o + f[0], +L[k], true); else buf[o + f[0]] = L[k] ? 1 : 0;
  });
}
function assign(a, b) { var o = {}; Object.keys(a).forEach(function (k) { o[k] = a[k]; }); Object.keys(b).forEach(function (k) { o[k] = b[k]; }); return o; }

// layers: [{palette, speed, min, max, mode, output, air, bidir, interval}] in run order; shapes: [layerPos, [[x, y]...], closed] (mm, y up)
function buildRld(tpl, layers, shapes) {
  var buf = tpl.prefix.slice(), groups = [], colors = [];
  layers.forEach(function (L) {
    var o = tpl.table + L.palette * REC;
    layerPatch(buf, o, assign(NEUTRAL, L));
    groups.push(buf.slice(o, o + GROUP - 4)); colors.push(buf.slice(o, o + 4));
  });
  var b = new Buf().bytes(buf).u32(groups.length);
  groups.forEach(function (g) { b.bytes([0, 0, 0, 0]).bytes(g); });
  b.u32(shapes.length);
  shapes.forEach(function (sh, si) {
    var pts = sh[1].slice(), closed = sh[2];
    if (closed && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
    var segs = []; for (var i = 0; i + 1 < pts.length; i++) segs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
    if (closed) segs.push([pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]]);
    var xs = [], ys = []; segs.forEach(function (v) { xs.push(v[0], v[2]); ys.push(v[1], v[3]); });
    b.bytes(tpl.shape_head).u32(si + 1).bytes(colors[sh[0]]);
    b.f64(Math.min.apply(null, xs), Math.max.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, ys));
    b.u32(closed ? 1 : 0).u32(segs.length);
    segs.forEach(function (v) { b.bytes([0, 0]).bytes(tpl.line_tag).f64(v[0], v[1], v[2], v[3]).bytes(tpl.line_junk).bytes(tpl.line_end); });
    b.bytes(tpl.shape_tail);
  });
  b.bytes(tpl.trailer);
  return b.out();
}

function round4(v) { return Number(v.toFixed(4)); }
var MARGIN = 10.0;   // art placed this far from the top-right machine origin, mm
// the drawing as an RDWorks project, layers in run order (make_rld.to_rld); yDown: the --y-down variant
function rld(tpl, d, yDown) {
  var order = d.runOrder(), pos = {}, layers = order.map(function (ci, k) {
    var L = d.layers[ci]; pos[ci] = k;
    var e = { palette: k, speed: L.speed, min: L.min, max: L.max, mode: L.mode, output: true, air: true };
    if (L.mode === 'scan') { e.interval = L.interval; e.bidir = !!L.bidir; }
    return e;
  });
  var b = d.bounds(), x0 = b[0], y0 = b[1], x1 = b[2], y1 = b[3], ox = tpl.bed[0] - MARGIN - (x1 - x0), oy = tpl.bed[1] - MARGIN;
  var tr = function (p) { return [round4(p[0] - x0 + ox), round4(yDown ? (p[1] - y0 + oy - (y1 - y0)) : (oy - (p[1] - y0)))]; };
  var shapes = merged(d.items).map(function (it) { return [pos[it[0]], it[1].map(tr), it[2]]; });
  shapes = shapes.map(function (s, i) { return [s, i]; }).sort(function (a, b) { return a[0][0] - b[0][0] || a[1] - b[1]; }).map(function (a) { return a[0]; });
  return buildRld(tpl, layers, shapes);
}

// ---------------------------------------------------------------- Ruida .rd --
// see ruida_tools docs/RD_FORMAT.md. Vector cut layers only: scan (engrave) layers are not decoded yet.
var REL_LIMIT = 8191;
var E7_32 = [0xe7, 0x32, 0x01, 0x50, 0x2c, 0x3a, 0x0b, 0x01, 0x50, 0x2c, 0x3a, 0x0b];
var E7_04 = [0xe7, 0x04, 0x00, 0x01, 0x00, 0x01, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
function sw(x) { return (x & 0x7E) | ((x & 1) << 7) | ((x & 0x80) >> 7); }
function scramble(a) { var o = new Uint8Array(a.length); for (var i = 0; i < a.length; i++) o[i] = ((sw(a[i]) ^ 0x88) + 1) & 0xFF; return o; }
function unscramble(a) { var o = new Uint8Array(a.length); for (var i = 0; i < a.length; i++) o[i] = sw(((a[i] - 1) & 0xFF) ^ 0x88); return o; }
function rnd(x) { var r = Math.round(x); if (Math.abs(x % 1) === 0.5) r = 2 * Math.round(x / 2); return r; }   // Python round: halves to even
function e35(v) { var M = 34359738368; v = Math.trunc(v); v = ((v % M) + M) % M; var o = []; for (var i = 4; i >= 0; i--) { o.unshift(v % 128); v = Math.floor(v / 128); } return o; }
function e14(v) { v = Math.trunc(v) & 0x3FFF; return [(v >> 7) & 0x7F, v & 0x7F]; }
function rdPower(p) { return e14(p * 16383 / 100.0); }
function rdSpeed(s) { return e35(rnd(s * 1000)); }

// layers: [{speed, min, max, color, air, seal}] (index = part number = run order); paths: [layerIndex, [[x, y]...] mm y DOWN, closed]
function buildRd(layers, paths, raw) {
  var all = []; paths.forEach(function (p) { p[1].forEach(function (q) { all.push(q); }); });
  var xs = all.map(function (q) { return q[0]; }), ys = all.map(function (q) { return q[1]; });
  var mxx = Math.max.apply(null, xs), mnx = Math.min.apply(null, xs), mxy = Math.max.apply(null, ys), mny = Math.min.apply(null, ys);
  var anchor = [mxx, mny], w = rnd((mxx - mnx) * 1000), h = rnd((mxy - mny) * 1000);
  var b = [], add = function () { for (var i = 0; i < arguments.length; i++) { var a = arguments[i]; for (var j = 0; j < a.length; j++) b.push(a[j]); } };
  add([0xd8, 0x12], E7_32, [0xd8, 0x00], [0xe7, 0x06], e35(0), e35(0), [0xe7, 0x38, 0x00]);
  add([0xe7, 0x03], e35(-w), e35(0), [0xe7, 0x07], e35(0), e35(h), E7_04, [0xe7, 0x05, 0x00]);
  layers.forEach(function (L, i) {
    add([0xc9, 0x04, i], rdSpeed(L.speed), [0xc6, 0x31, i], rdPower(L.min), [0xc6, 0x32, i], rdPower(L.max),
        [0xc6, 0x41, i], rdPower(30), [0xc6, 0x42, i], rdPower(30), [0xca, 0x06, i], e35(L.color));
  });
  add([0xca, 0x22, layers.length - 1]);
  var pos = null;
  var go = function (pt, cut) {
    var x = pt[0], y = pt[1];
    if (pos === null) add([cut ? 0xa8 : 0x88], e35(x), e35(y));
    else {
      var dx = x - pos[0], dy = y - pos[1];
      if (dx === 0 && dy === 0) return;
      if (Math.abs(dx) > REL_LIMIT || Math.abs(dy) > REL_LIMIT) add([cut ? 0xa8 : 0x88], e35(x), e35(y));
      else if (dy === 0) add([cut ? 0xaa : 0x8a], e14(dx));
      else if (dx === 0) add([cut ? 0xab : 0x8b], e14(dy));
      else add([cut ? 0xa9 : 0x89], e14(dx), e14(dy));
    }
    pos = [x, y];
  };
  layers.forEach(function (L, i) {
    var mine = paths.filter(function (p) { return p[0] === i; });
    if (!mine.length) return;
    var tp = 10.0;
    add([0xca, 0x01, 0x00], [0xca, 0x02, i], [0xca, 0x01, 0x30], [0xca, 0x01, 0x10], L.air === false ? [0xca, 0x01, 0x12] : [0xca, 0x01, 0x13],
        [0xc9, 0x02], rdSpeed(L.speed), [0xc6, 0x12], e35(0), [0xc6, 0x13], e35(0),
        [0xc6, 0x50], rdPower(tp), [0xc6, 0x51], rdPower(tp), [0xc6, 0x01], rdPower(L.min), [0xc6, 0x02], rdPower(L.max),
        [0xc6, 0x21], rdPower(30), [0xc6, 0x22], rdPower(30), [0xca, 0x03, 0x31], [0xca, 0x10, 0x00]);
    pos = null;
    mine.forEach(function (p) {
      var um = p[1].map(function (q) { return [rnd((q[0] - anchor[0]) * 1000), rnd((q[1] - anchor[1]) * 1000)]; });
      if (p[2] && (um[0][0] !== um[um.length - 1][0] || um[0][1] !== um[um.length - 1][1])) um.push(um[0]);
      go(um[0], false);
      for (var k = 1; k < um.length; k++) go(um[k], true);
      var seal = L.seal || 0;
      if (p[2] && seal > 0 && um.length > 1) {
        var x0 = um[0][0], y0 = um[0][1], x1 = um[1][0], y1 = um[1][1], seg = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
        if (seg > 0) { var kk = Math.min(seal * 1000, seg) / seg; go([rnd(x0 + (x1 - x0) * kk), rnd(y0 + (y1 - y0) * kk)], true); }
      }
    });
  });
  add([0xe7, 0x00], [0xd7]);
  var out = new Uint8Array(b);
  return raw ? out : scramble(out);
}
// the drawing as a Ruida job: runs from the laser head, which is the artwork's top-right corner (make_paper_cal.to_rd)
function rd(tpl, d) {
  var order = d.runOrder(), pos = {};
  if (order.some(function (ci) { return d.layers[ci].mode === 'scan'; })) return null;
  var layers = order.map(function (ci, k) {
    var L = d.layers[ci], c = tpl.color(k); pos[ci] = k;
    return { speed: L.speed, min: L.min, max: L.max, color: c[0] | c[1] << 8 | c[2] << 16, air: true, seal: NEUTRAL.seal };
  });
  return buildRd(layers, merged(d.items).map(function (it) { return [pos[it[0]], it[1], it[2]]; }));
}

// ------------------------------------------------- Illustrator, Universal Laser --
// Universal's printer driver (it prints from Illustrator) knows eight pen colours, takes any line of 0.001in or
// less as a vector and anything else as raster, and sets power and speed per pen in percent. So a grid cannot be
// one job: here each row (one power) gets a pen, and each column (one speed) its own file, on the same artboard.
var ULS = [['Black', 0, 0, 0], ['Red', 255, 0, 0], ['Green', 0, 255, 0], ['Yellow', 255, 255, 0], ['Blue', 0, 0, 255], ['Magenta', 255, 0, 255], ['Cyan', 0, 255, 255], ['Orange', 255, 102, 0]];
var ULS_TEST = [1, 2, 3, 4, 5, 7], ULS_FRAME = 6;   // six test pens; black for the labels, cyan for the frame

// an .ai that is a PDF (as every .ai since Illustrator 9): RGB, hairline strokes, one page the size of the coupon plus 5mm
function ai(d, items, pen, title) {
  var b = d.bounds(), m = 5, K = 72 / 25.4, W = (b[2] - b[0] + 2 * m) * K, H = (b[3] - b[1] + 2 * m) * K, c = [];
  var X = function (x) { return ((x - b[0] + m) * K).toFixed(3); }, Y = function (y) { return (H - (y - b[1] + m) * K).toFixed(3); };
  var col = function (i) { return ULS[i].slice(1).map(function (v) { return (v / 255).toFixed(4).replace(/\.?0+$/, '') || '0'; }).join(' '); };
  c.push('0.072 w 1 j 1 J');
  items.forEach(function (it) {
    var L = d.layers[it[0]], fill = L.mode === 'scan', pi = pen(it[0]);
    c.push(col(pi) + (fill ? ' rg' : ' RG'));
    c.push(it[1].map(function (q, i) { return X(q[0]) + ' ' + Y(q[1]) + (i ? ' l' : ' m'); }).join(' ') + (fill ? ' h f' : it[2] ? ' h S' : ' S'));
  });
  var stream = c.join('\n') + '\n', pe = function (t) { return String(t).replace(/[\\()]/g, '\\$&').replace(/[^\x20-\x7e]/g, '-'); };
  var objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W.toFixed(3) + ' ' + H.toFixed(3) + '] /Resources << >> /Contents 4 0 R >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream',
    '<< /Title (' + pe(title) + ') /Creator (' + pe(d.credit || 'yardenamir.com/tools/laser-calibration') + ') >>'];
  var out = '%PDF-1.4\n', offs = [];
  objs.forEach(function (o, i) { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  var xref = out.length;
  out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(function (o) { return ('0000000000' + o).slice(-10) + ' 00000 n \n'; }).join('');
  out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R /Info 5 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return out;
}

// Universal's settings file (.LAS), as its driver's Save button writes it. The layout is read from twelve real files
// (VLS4.60 and VLS6.60, 2010s drivers): text, CRLF, a machine name in brackets, then Key=values with a trailing space;
// the Pen keys hold eight values in pen order. Power and speed are percent x 10, PenRates is PPI, PenMode 1 = raster, 2 = vector.
// pens: eight of {power, speed, mode} or null for a pen the drawing doesn't use.
var LAS_MODELS = { 'VLS4.60': [6096, 4572], 'VLS6.60': [8128, 4572] };   // page, in tenths of a mm
function las(model, pens) {
  var page = LAS_MODELS[model], z16 = '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0', L = ['[' + model + ']'];
  var kv = function (k, v) { L.push(k + '=' + v + ' '); }, row = function (k, f) { L.push(k + '=' + pens.map(f).join(' ') + '        '); };
  var x10 = function (v) { return Math.max(1, Math.min(1000, Math.round(v * 10))); };
  [['VectorPerformance', 1], ['VectorOptimizer', 3], ['RasterOptimizer', 2], ['DitherType', 1], ['MechTweak', 0], ['PrintMode', 0], ['PrintDir', 68],
    ['FixtureType', 0], ['ShoulderResourceID', 0], ['ImageDensity', 53], ['RastMarkingAdj', 0], ['VectMarkingAdj', 0], ['VectCuttingAdj', 0],
    ['FrameRasters', 0], ['LaserWatts1', 60], ['LaserWatts2', 0], ['LaserMode', 0], ['PageHeight', page[0]], ['PageWidth', page[1]],
    ['RotaryOverlap', 19200], ['RotorCircumference', 0], ['RotaryFactor', 10000], ['VectorXScale', 10000], ['VectorYScale', 10000],
    ['Enhanced', 0], ['Definition', 0], ['Contrast', 0], ['Density', 0], ['MaterialCode', 0], ['MaterialOrigin', 0], ['ShoulderMils', 0],
    ['CustomHeightMils', 0], ['MaterialThickness', 0], ['Texture', '0 0']].forEach(function (p) { kv(p[0], p[1]); });
  L.push('3DPwrCalib=' + z16 + '                ');
  '0123456789ABCDEF'.split('').forEach(function (h) { L.push('ShoulderProfile' + h + '0=' + z16 + '                '); });
  [['ShoulderName', ''], ['InvertColor', 0], ['MetricPage', 0], ['Mirror', 0], ['DualHeadInstalled', 0], ['SuperMode', 0], ['UseZPos', 0]].forEach(function (p) { kv(p[0], p[1]); });
  row('PenPowers', function (p) { return p ? x10(p.power) : 500; });
  row('PenSpeedsCips', function (p) { return p ? x10(p.speed) : 1000; });
  row('PenRates', function () { return 500; });
  row('PenKHz', function () { return 30000; });
  row('PenSimmer', function () { return 200; });
  row('PenWaveform', function () { return 0; });
  row('PenZDisp', function () { return 0; });
  row('PenColorOrder', function (p, i) { return i; });
  row('PenAirAssist', function () { return 0; });
  row('PenLaser', function () { return 1; });
  row('PenMode', function (p) { return p ? p.mode : 0; });
  kv('Language', 'English');
  return L.join('\r\n') + '\r\n';
}

// the drawing for Universal's driver: {files: [{name, text}], why} — files is null when the pens don't suffice
function uls(d, name) {
  var order = d.runOrder(), tests = order.filter(function (ci) { return ci !== LABEL && ci !== FRAME; });
  var grid = tests.length && tests.every(function (ci) { return d.layers[ci].col !== undefined; });
  var items = merged(d.items), files = [], pens = {}, lines = [];
  var keyOf = function (ci) { var L = d.layers[ci]; return grid ? 'r' + L.row : 's' + ci; };
  var keys = []; tests.forEach(function (ci) { var k = keyOf(ci); if (keys.indexOf(k) < 0) keys.push(k); });
  if (keys.length > ULS_TEST.length) return { files: null, why: 'Universal’s driver has eight pens: six ' + (grid ? 'powers (rows)' : 'settings') + ' at most, and this test has ' + keys.length + '.' };
  var pen = function (ci) { return ci === LABEL ? 0 : ci === FRAME ? ULS_FRAME : ULS_TEST[keys.indexOf(keyOf(ci))]; };
  var cols = grid ? tests.map(function (ci) { return d.layers[ci].col; }).filter(function (v, i, a) { return a.indexOf(v) === i; }) : [null];
  var base = [null, null, null, null, null, null, null, null], over = false;
  var set = function (i, L, speed) { if (L.max > 100 || speed > 100) over = true; base[i] = { power: L.max, speed: speed, mode: L.mode === 'scan' ? 1 : 2 }; };
  if (d.layers[LABEL]) set(0, d.layers[LABEL], d.layers[LABEL].speed);
  var pct = function (v) { return num(v) + '%'; }, pad = function (t, n) { t = String(t); while (t.length < n) t += ' '; return t; };
  lines.push(d.title, '', 'For a Universal laser, printed from Illustrator through its driver (manual control).',
    'The driver has eight pens. Lines are hairlines (0.001in), which it cuts as vectors; filled shapes are engraved.',
    'Its power and speed are in percent of the machine, not mm/s: the numbers here are the ones on the coupon. Change them to suit.', '');
  var lab = d.layers[LABEL];
  lines.push(pad('Pen', 9) + pad('Mode', 8) + pad('Power', 8) + 'Speed', pad('Black', 9) + pad('Vector', 8) + pad(lab ? pct(lab.max) : 'low', 8) + (lab ? pct(lab.speed) : 'fast') + '     labels: mark the surface only');
  keys.forEach(function (k, i) {
    var ci = tests.filter(function (c) { return keyOf(c) === k; })[0], L = d.layers[ci];
    set(ULS_TEST[i], L, L.speed);
    lines.push(pad(ULS[ULS_TEST[i]][0], 9) + pad(L.mode === 'scan' ? 'Raster' : 'Vector', 8) + pad(pct(L.max), 8) + (grid ? 'see below' : pct(L.speed)) + (grid ? '' : '     ' + L.name));
  });
  if (d.layers[FRAME]) set(ULS_FRAME, d.layers[FRAME], d.layers[FRAME].speed);
  if (d.layers[FRAME]) lines.push(pad('Cyan', 9) + pad('Vector', 8) + pad(pct(d.layers[FRAME].max), 8) + pct(d.layers[FRAME].speed) + '     frame: cuts the coupon free, in the last file');
  if (grid) {
    lines.push('', 'One file per speed. Leave the sheet where it is, open the files in order, and before each print set this speed on the ' +
      keys.length + ' test pens (' + keys.map(function (k, i) { return ULS[ULS_TEST[i]][0]; }).join(', ') + '):', '');
  }
  cols.forEach(function (cj, n) {
    var sp = null, mine = items.filter(function (it) {
      var ci = it[0], L = d.layers[ci];
      if (ci === LABEL) return n === 0;
      if (ci === FRAME) return n === cols.length - 1;
      if (cj === null || L.col === cj) { sp = L.speed; return true; }
      return false;
    });
    var fn = name + (grid ? '-' + (n + 1) + '-speed-' + num(sp) : '') + '.ai';
    files.push({ name: fn, text: ai(d, mine, pen, d.title + (grid ? ', speed ' + num(sp) : '')) });
    Object.keys(LAS_MODELS).forEach(function (m) {
      var pens = base.map(function (p, i) {
        if (!p) return null;
        if (i === 0) return n === 0 ? p : null;
        if (i === ULS_FRAME) return n === cols.length - 1 ? p : null;
        return { power: p.power, speed: grid ? sp : p.speed, mode: p.mode };
      });
      files.push({ name: 'driver-settings-' + m + '/' + fn.replace(/\.ai$/, '.LAS'), text: las(m, pens) });
    });
    if (grid) lines.push(pad(fn, 44) + 'speed ' + pct(sp) + (n === 0 ? ', with the labels' : '') + (n === cols.length - 1 && d.layers[FRAME] ? ', with the frame' : ''));
  });
  lines.push('', 'Driver settings (.LAS): each drawing has a settings file of the same name, in a folder per machine (' + Object.keys(LAS_MODELS).join(', ') + ').',
    'In the driver’s manual control tab press Load, pick the file for your machine, look the pens over, then print.',
    'The layout follows settings files saved by real VLS4.60 and VLS6.60 drivers. These ones have not been loaded on a machine yet:',
    'check the pens against this list the first time. The files say a 60W laser and move no Z: focus by hand as usual.',
    'Pens the drawing doesn’t use are left at the driver’s 50% power, 100% speed.');
  if (over) lines.push('A number above 100 was written as 100%.');
  if (d.credit) lines.push('', d.credit);
  files.push({ name: name + '-pens.txt', text: lines.join('\r\n') + '\r\n' });
  return { files: files };
}

// a zip of text files, stored (not compressed)
var CRC = null;
function crc32(a) {
  if (!CRC) { CRC = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC.push(c >>> 0); } }
  var v = 0xFFFFFFFF; for (var i = 0; i < a.length; i++) v = CRC[(v ^ a[i]) & 0xFF] ^ (v >>> 8);
  return (v ^ 0xFFFFFFFF) >>> 0;
}
function utf8(t) { if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(t); return new Uint8Array(Buffer.from(t, 'utf8')); }
function zip(files) {
  var b = new Buf(), central = [], off = 0;
  var rec = function (sig, f, extra) {
    var h = new Uint8Array(sig === 0x04034b50 ? 30 : 46), dv = new DataView(h.buffer), o = 4;
    dv.setUint32(0, sig, true);
    if (sig !== 0x04034b50) { dv.setUint16(o, 20, true); o += 2; }
    dv.setUint16(o, 20, true); dv.setUint16(o + 2, 0x0800, true); dv.setUint16(o + 4, 0, true); dv.setUint16(o + 6, 0, true); dv.setUint16(o + 8, 0x21, true);
    dv.setUint32(o + 10, f.crc, true); dv.setUint32(o + 14, f.data.length, true); dv.setUint32(o + 18, f.data.length, true); dv.setUint16(o + 22, f.nm.length, true);
    if (sig !== 0x04034b50) dv.setUint32(42, extra, true);
    return h;
  };
  files.forEach(function (f) {
    var e = { nm: utf8(f.name), data: f.data || utf8(f.text) }; e.crc = crc32(e.data); e.off = off;
    var h = rec(0x04034b50, e); b.bytes(h).bytes(e.nm).bytes(e.data); off += h.length + e.nm.length + e.data.length; central.push(e);
  });
  var start = off, size = 0;
  central.forEach(function (e) { var h = rec(0x02014b50, e, e.off); b.bytes(h).bytes(e.nm); size += h.length + e.nm.length; });
  var end = new Uint8Array(22), dv = new DataView(end.buffer);
  dv.setUint32(0, 0x06054b50, true); dv.setUint16(8, central.length, true); dv.setUint16(10, central.length, true); dv.setUint32(12, size, true); dv.setUint32(16, start, true);
  return b.bytes(end).out();
}

// ---------------------------------------------------------------------- CSV --
function csv(d) {
  var rows = [['order', 'colour', 'hex', 'mode', 'speed_mm_s', 'min_power', 'max_power', 'interval_mm', 'bidirectional', 'purpose']];
  d.runOrder().forEach(function (ci, k) {
    var L = d.layers[ci];
    rows.push([k + 1, 'C' + (ci < 10 ? '0' : '') + ci, '#' + LB[ci], L.mode === 'scan' ? 'engrave (scan)' : 'cut', num(L.speed), num(L.min), num(L.max),
               L.mode === 'scan' ? L.interval : '', L.mode === 'scan' ? (L.bidir ? 'yes' : 'no') : '', L.purpose]);
  });
  if (d.credit) rows.push([d.credit]);
  return rows.map(function (r) { return r.map(function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n') + '\r\n';
}

var LC = { LB: LB, ACI: ACI, TEST_COLORS: TEST_COLORS, MAX_CELLS: MAX_CELLS, LABEL_SET: LABEL_SET, PRESETS: PRESETS, KERF_CUT: KERF_CUT, SCAN_SPEEDS: SCAN_SPEEDS,
  FILL_INTERVAL: FILL_INTERVAL, NEUTRAL: NEUTRAL, MATERIALS: MATERIALS, PURPOSES: PURPOSES, suggest: suggest, textLines: textLines, textWidth: textWidth, Drawing: Drawing, grid: grid, kerf: kerf, kerfCut: kerfCut, scan: scan,
  orient: orient, frameAuto: frameAuto, merged: merged, svg: svg, dxf: dxf, lbrn: lbrn, Template: Template, buildRld: buildRld, rld: rld, buildRd: buildRd, rd: rd,
  scramble: scramble, unscramble: unscramble, csv: csv, ai: ai, uls: uls, las: las, zip: zip, num: num };
if (typeof module !== 'undefined' && module.exports) module.exports = LC; else root.LC = LC;
})(typeof self !== 'undefined' ? self : this);
