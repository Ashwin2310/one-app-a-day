'use strict';

/* ============================================================
   Lathewell: guilloché engraving studio
   Geometry -> point arrays -> Canvas preview + SVG export
   ============================================================ */

const TAU = Math.PI * 2;
const STORE_KEY = 'lathewell.v1';
const POINT_BUDGET = 1200000;
const DRAW_MS = 1400;
const MAX_LAYERS = 16;
const HEX_RE = /^#[0-9a-f]{6}$/i;

const FORMATS = {
  square: {w: 1000, h: 1000, label: 'Square'},
  certificate: {w: 1414, h: 1000, label: 'Certificate'},
  ticket: {w: 1600, h: 700, label: 'Ticket'}
};

/* [min, max, step] for every numeric layer field */
const LIMITS = {
  radius: [4, 100, 0.5], cx: [-90, 90, 1], amp: [0, 30, 0.1], waves: [0, 240, 1],
  harmWaves: [0, 480, 1], harmAmp: [0, 12, 0.1], lines: [1, 120, 1], twist: [0, 4, 0.01],
  spread: [-3, 3, 0.01], inset: [1, 45, 0.5], corner: [0, 60, 0.5], R: [3, 160, 1],
  r: [1, 120, 1], d: [0, 120, 1], weight: [0.2, 4, 0.05], opacity: [0.1, 1, 0.01]
};

const LABELS = {
  radius: 'Radius', cx: 'Offset X', amp: 'Amplitude', waves: 'Waves', harmWaves: 'Harmonic waves',
  harmAmp: 'Harmonic amp', lines: 'Lines', twist: 'Twist', spread: 'Spread', inset: 'Inset',
  corner: 'Corner', R: 'Ring teeth (R)', r: 'Wheel teeth (r)', d: 'Pen offset (d)',
  weight: 'Line weight', opacity: 'Opacity'
};

const FIELDS = {
  ring: ['radius', 'cx', 'amp', 'waves', 'harmWaves', 'harmAmp', 'lines', 'twist', 'spread', 'weight', 'opacity'],
  border: ['inset', 'corner', 'amp', 'waves', 'harmWaves', 'harmAmp', 'lines', 'twist', 'spread', 'weight', 'opacity'],
  spiro: ['radius', 'cx', 'R', 'r', 'd', 'lines', 'twist', 'weight', 'opacity']
};

const TYPE_NAMES = {ring: 'Ring', border: 'Border', spiro: 'Spiro'};

const DEFAULT_LAYER = {
  ring: {radius: 60, cx: 0, amp: 6, waves: 18, harmWaves: 54, harmAmp: 1, lines: 30, twist: 1, spread: 0, weight: 0.7, opacity: 1},
  border: {inset: 6, corner: 6, amp: 2.5, waves: 120, harmWaves: 0, harmAmp: 0, lines: 10, twist: 1, spread: 0, weight: 0.6, opacity: 1},
  spiro: {radius: 40, cx: 0, R: 60, r: 23, d: 18, lines: 2, twist: 1, weight: 0.5, opacity: 0.9}
};

/* ---------------- presets ---------------- */

const L = (type, name, props) => ({type, name, ...DEFAULT_LAYER[type], visible: true, useInk: true, color: '#1e2a55', ...props});

const PRESETS = {
  heritage: {
    label: 'Heritage seal', format: 'square', paper: '#f4eedf', ink: '#1e2a55',
    layers: [
      L('border', 'Frame', {inset: 5, corner: 10, amp: 2, waves: 160, harmWaves: 0, lines: 6, weight: 0.5, opacity: 0.8}),
      L('ring', 'Outer ring', {radius: 80, amp: 7, waves: 24, harmWaves: 72, harmAmp: 1.4, lines: 40, twist: 1, weight: 0.55}),
      L('ring', 'Middle band', {radius: 60, amp: 3.5, waves: 40, harmWaves: 8, harmAmp: 3, lines: 26, twist: 1, spread: 0.18, weight: 0.5}),
      L('spiro', 'Rosette', {radius: 44, R: 60, r: 23, d: 19, lines: 2, twist: 1, weight: 0.45, opacity: 0.9}),
      L('ring', 'Core', {radius: 17, amp: 2.4, waves: 18, harmWaves: 54, harmAmp: 0.5, lines: 16, twist: 0.5, weight: 0.45, useInk: false, color: '#9a3b2f'})
    ]
  },
  certificate: {
    label: 'Stock certificate', format: 'certificate', paper: '#f1ebdb', ink: '#24493a',
    layers: [
      L('border', 'Outer border', {inset: 5, corner: 12, amp: 3, waves: 150, harmWaves: 450, harmAmp: 0.5, lines: 14, weight: 0.5}),
      L('border', 'Inner border', {inset: 14, corner: 8, amp: 1.6, waves: 230, harmWaves: 0, harmAmp: 0, lines: 6, spread: 0.3, weight: 0.45, opacity: 0.8}),
      L('ring', 'Medallion', {radius: 60, amp: 7, waves: 22, harmWaves: 66, harmAmp: 1.2, lines: 40, weight: 0.45}),
      L('ring', 'Inner band', {radius: 44, amp: 3, waves: 36, harmWaves: 9, harmAmp: 2, lines: 18, twist: 0.5, weight: 0.4, opacity: 0.85}),
      L('spiro', 'Centre', {radius: 33, R: 48, r: 17, d: 14, lines: 3, weight: 0.4, opacity: 0.85})
    ]
  },
  voucher: {
    label: 'Gift voucher', format: 'ticket', paper: '#fbf3ea', ink: '#7a2e3b',
    layers: [
      L('border', 'Lace edge', {inset: 7, corner: 16, amp: 4, waves: 110, harmWaves: 330, harmAmp: 0.8, lines: 16, weight: 0.5}),
      L('ring', 'Left rosette', {radius: 70, cx: -56, amp: 8, waves: 16, harmWaves: 48, harmAmp: 1.5, lines: 34, weight: 0.45}),
      L('spiro', 'Left flower', {radius: 44, cx: -56, R: 42, r: 15, d: 13, lines: 3, weight: 0.4}),
      L('ring', 'Right medallion', {radius: 58, cx: 58, amp: 7, waves: 22, harmWaves: 66, harmAmp: 1.4, lines: 30, twist: 0.5, weight: 0.4, opacity: 0.9}),
      L('ring', 'Right core', {radius: 30, cx: 58, amp: 5, waves: 12, harmWaves: 36, harmAmp: 0.8, lines: 22, weight: 0.4, opacity: 0.85})
    ]
  },
  ticket: {
    label: 'Event ticket', format: 'ticket', paper: '#11141d', ink: '#d9b76a',
    layers: [
      L('border', 'Gold edge', {inset: 6, corner: 6, amp: 2.4, waves: 180, harmWaves: 0, harmAmp: 0, lines: 10, weight: 0.5}),
      L('ring', 'Halo', {radius: 82, cx: 55, amp: 9, waves: 30, harmWaves: 90, harmAmp: 1.2, lines: 44, weight: 0.45, opacity: 0.85}),
      L('ring', 'Halo inner', {radius: 54, cx: 55, amp: 4, waves: 44, harmWaves: 11, harmAmp: 2.5, lines: 24, spread: 0.2, weight: 0.45, useInk: false, color: '#8fb3c9'}),
      L('spiro', 'Star', {radius: 34, cx: 55, R: 75, r: 28, d: 22, lines: 2, weight: 0.4})
    ]
  },
  wax: {
    label: 'Wax medallion', format: 'square', paper: '#6b1a20', ink: '#f0d9a8',
    layers: [
      L('ring', 'Rim', {radius: 86, amp: 4, waves: 60, harmWaves: 15, harmAmp: 3, lines: 30, weight: 0.6}),
      L('ring', 'Petals', {radius: 64, amp: 12, waves: 10, harmWaves: 40, harmAmp: 1.5, lines: 48, twist: 1, weight: 0.5}),
      L('ring', 'Inner weave', {radius: 36, amp: 6, waves: 14, harmWaves: 42, harmAmp: 1, lines: 36, twist: 2, weight: 0.5}),
      L('spiro', 'Heart', {radius: 18, R: 30, r: 11, d: 9, lines: 2, weight: 0.5})
    ]
  },
  doily: {
    label: 'Lace doily', format: 'square', paper: '#1b2233', ink: '#f2efe6',
    layers: [
      L('spiro', 'Lace outer', {radius: 88, R: 96, r: 37, d: 33, lines: 3, weight: 0.35, opacity: 0.75}),
      L('ring', 'Scallop', {radius: 62, amp: 10, waves: 12, harmWaves: 36, harmAmp: 2, lines: 30, weight: 0.4, useInk: false, color: '#c9a45c'}),
      L('spiro', 'Lace inner', {radius: 42, R: 56, r: 21, d: 18, lines: 4, weight: 0.35, opacity: 0.85}),
      L('ring', 'Bud', {radius: 10, amp: 3, waves: 8, harmWaves: 0, harmAmp: 0, lines: 16, weight: 0.5})
    ]
  }
};

const INK_PAIRS = [
  ['#f4eedf', '#1e2a55'], ['#f1ebdb', '#24493a'], ['#fbf3ea', '#7a2e3b'], ['#11141d', '#d9b76a'],
  ['#6b1a20', '#f0d9a8'], ['#1b2233', '#f2efe6'], ['#efe9f2', '#4a2a6a'], ['#e9f0ec', '#1f5e5b'],
  ['#0f1a17', '#9fd8c1'], ['#f6efe2', '#3a2a1a']
];
const ACCENTS = ['#9a3b2f', '#c9a45c', '#2f6b8a', '#6b4d8a', '#3d7a52'];

/* ---------------- state ---------------- */

let state = null;
let uid = 0;
const geoCache = new Map();
let anim = {start: 0, running: false};

const $ = (id) => document.getElementById(id);
const el = {
  board: $('board'), wrap: $('boardWrap'), empty: $('empty'), stats: $('stats'),
  preset: $('preset'), formats: $('formats'), paper: $('paper'), ink: $('ink'),
  engrave: $('engrave'), exportBtn: $('exportBtn'), exportList: $('exportList'),
  layerList: $('layerList'), inspector: $('inspector'), dup: $('dupLayer'), del: $('delLayer'), toast: $('toast')
};

const newId = () => `l${Date.now().toString(36)}${(uid++).toString(36)}`;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function designFromPreset(key) {
  const p = PRESETS[key];
  const layers = p.layers.map((layer) => ({...layer, id: newId()}));
  return {preset: key, format: p.format, paper: p.paper, ink: p.ink, layers, selected: layers[layers.length - 1].id};
}

/* ---------------- validation ---------------- */

function validLayer(raw) {
  if (!raw || typeof raw !== 'object' || !FIELDS[raw.type]) return null;
  const base = {...DEFAULT_LAYER[raw.type]};
  const nums = Object.fromEntries(FIELDS[raw.type].map((k) => {
    const [lo, hi, step] = LIMITS[k];
    const v = Number(raw[k]);
    const val = Number.isFinite(v) ? clamp(v, lo, hi) : base[k];
    return [k, step >= 1 ? Math.round(val) : val];
  }));
  return {
    id: newId(), type: raw.type, ...nums,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.slice(0, 40) : TYPE_NAMES[raw.type],
    visible: raw.visible !== false, useInk: raw.useInk !== false,
    color: HEX_RE.test(raw.color) ? raw.color : '#1e2a55'
  };
}

function validDesign(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.layers)) return null;
  const layers = raw.layers.slice(0, MAX_LAYERS).map(validLayer).filter(Boolean);
  return {
    preset: PRESETS[raw.preset] ? raw.preset : 'custom',
    format: FORMATS[raw.format] ? raw.format : 'square',
    paper: HEX_RE.test(raw.paper) ? raw.paper : '#f4eedf',
    ink: HEX_RE.test(raw.ink) ? raw.ink : '#1e2a55',
    layers,
    selected: layers.length ? layers[layers.length - 1].id : null
  };
}

/* ---------------- geometry ---------------- */

function unit(board) { return Math.min(board.w, board.h) / 200; }

function sampleCount(layer) {
  if (layer.type === 'spiro') {
    const turns = layer.r / gcd(layer.R, layer.r);
    return clamp(Math.round(turns * 260), 720, 16000);
  }
  const hi = Math.max(layer.waves, layer.harmWaves);
  const cap = layer.type === 'border' ? 7000 : 4500;
  return clamp(hi * 16, 900, cap);
}

function circleBase(layer, board, S) {
  const u = unit(board);
  const cx = board.w / 2 + (layer.cx / 100) * (board.w / 2);
  const cy = board.h / 2;
  const R = layer.radius * u;
  const base = {x: new Float64Array(S), y: new Float64Array(S), nx: new Float64Array(S), ny: new Float64Array(S)};
  for (let j = 0; j < S; j++) {
    const a = (j / S) * TAU - Math.PI / 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    base.x[j] = cx + R * c; base.y[j] = cy + R * s; base.nx[j] = c; base.ny[j] = s;
  }
  return base;
}

/* Rounded rectangle sampled by arc length so waves stay even around corners. */
function rectBase(layer, board, S) {
  const u = unit(board);
  const ins = layer.inset * u;
  const x0 = ins; const y0 = ins; const x1 = board.w - ins; const y1 = board.h - ins;
  const cr = Math.min(layer.corner * u, (x1 - x0) / 2, (y1 - y0) / 2);
  const sw = x1 - x0 - 2 * cr; const sh = y1 - y0 - 2 * cr; const arc = (cr * Math.PI) / 2;
  const segs = [
    {len: sw, at: (d) => [x0 + cr + d, y0, 0, -1]},
    {len: arc, at: (d) => arcPt(x1 - cr, y0 + cr, cr, -Math.PI / 2, d)},
    {len: sh, at: (d) => [x1, y0 + cr + d, 1, 0]},
    {len: arc, at: (d) => arcPt(x1 - cr, y1 - cr, cr, 0, d)},
    {len: sw, at: (d) => [x1 - cr - d, y1, 0, 1]},
    {len: arc, at: (d) => arcPt(x0 + cr, y1 - cr, cr, Math.PI / 2, d)},
    {len: sh, at: (d) => [x0, y1 - cr - d, -1, 0]},
    {len: arc, at: (d) => arcPt(x0 + cr, y0 + cr, cr, Math.PI, d)}
  ];
  const total = segs.reduce((sum, sg) => sum + sg.len, 0);
  const base = {x: new Float64Array(S), y: new Float64Array(S), nx: new Float64Array(S), ny: new Float64Array(S)};
  let si = 0; let acc = 0;
  for (let j = 0; j < S; j++) {
    const dist = (j / S) * total;
    while (si < segs.length - 1 && dist > acc + segs[si].len) { acc += segs[si].len; si++; }
    const [x, y, nx, ny] = segs[si].at(dist - acc);
    base.x[j] = x; base.y[j] = y; base.nx[j] = nx; base.ny[j] = ny;
  }
  return base;
}

function arcPt(cx, cy, r, a0, d) {
  const a = r > 0 ? a0 + d / r : a0;
  const c = Math.cos(a); const s = Math.sin(a);
  return [cx + r * c, cy + r * s, c, s];
}

/* N phase-shifted copies of a wave pushed along the base path's normals. */
function waveLines(base, layer, u) {
  const S = base.x.length;
  const N = layer.lines;
  const amp = layer.amp * u; const hAmp = layer.harmAmp * u;
  const step = (TAU / N) * layer.twist;
  const lines = [];
  for (let i = 0; i < N; i++) {
    const phase = i * step;
    const off0 = (i - (N - 1) / 2) * layer.spread * u;
    const pts = new Float32Array((S + 1) * 2);
    for (let j = 0; j <= S; j++) {
      const k = j % S;
      const s = (k / S) * TAU;
      const o = off0 + amp * Math.sin(layer.waves * s + phase) + hAmp * Math.sin(layer.harmWaves * s - phase);
      pts[j * 2] = base.x[k] + base.nx[k] * o;
      pts[j * 2 + 1] = base.y[k] + base.ny[k] * o;
    }
    lines.push(pts);
  }
  return lines;
}

/* Hypotrochoid: closes after r / gcd(R, r) turns; copies rotate within one lobe. */
function spiroLines(layer, board, S) {
  const u = unit(board);
  const {R, r, d} = layer;
  const g = gcd(R, r);
  const T = TAU * (r / g);
  const lobes = R / g;
  const ext = Math.abs(R - r) + d || 1;
  const scale = (layer.radius * u) / ext;
  const cx = board.w / 2 + (layer.cx / 100) * (board.w / 2);
  const cy = board.h / 2;
  const k = (R - r) / r;
  const lines = [];
  for (let i = 0; i < layer.lines; i++) {
    const rot = (i / layer.lines) * (TAU / lobes) * layer.twist - Math.PI / 2;
    const cr = Math.cos(rot); const sr = Math.sin(rot);
    const pts = new Float32Array((S + 1) * 2);
    for (let j = 0; j <= S; j++) {
      const t = (j / S) * T;
      const x = (R - r) * Math.cos(t) + d * Math.cos(k * t);
      const y = (R - r) * Math.sin(t) - d * Math.sin(k * t);
      pts[j * 2] = cx + (x * cr - y * sr) * scale;
      pts[j * 2 + 1] = cy + (x * sr + y * cr) * scale;
    }
    lines.push(pts);
  }
  return lines;
}

function sampleScale(layers) {
  const want = layers.filter((l) => l.visible).reduce((sum, l) => sum + sampleCount(l) * l.lines, 0);
  return want > POINT_BUDGET ? POINT_BUDGET / want : 1;
}

function layerGeometry(layer, board, scale) {
  const {name, visible, color, useInk, id, ...shape} = layer;
  const key = JSON.stringify([shape, board.w, board.h, scale.toFixed(3)]);
  const hit = geoCache.get(id);
  if (hit && hit.key === key) return hit.lines;
  const S = Math.max(240, Math.round(sampleCount(layer) * scale));
  const u = unit(board);
  const lines = layer.type === 'spiro' ? spiroLines(layer, board, S)
    : waveLines(layer.type === 'ring' ? circleBase(layer, board, S) : rectBase(layer, board, S), layer, u);
  geoCache.set(id, {key, lines});
  return lines;
}

function visibleGeometry(design) {
  const board = FORMATS[design.format];
  const scale = sampleScale(design.layers);
  return design.layers.filter((l) => l.visible).map((layer) => ({layer, lines: layerGeometry(layer, board, scale)}));
}

const strokeOf = (layer, design) => (layer.useInk ? design.ink : layer.color);
const weightOf = (layer, board) => layer.weight * (Math.min(board.w, board.h) / 1000);

/* ---------------- rendering ---------------- */

function paint(ctx, design, geo, k, progress) {
  const board = FORMATS[design.format];
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.fillStyle = design.paper;
  ctx.fillRect(0, 0, board.w, board.h);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  geo.forEach(({layer, lines}, li) => {
    ctx.globalAlpha = layer.opacity;
    ctx.strokeStyle = strokeOf(layer, design);
    ctx.lineWidth = weightOf(layer, board);
    ctx.beginPath();
    lines.forEach((pts, i) => {
      const n = pts.length / 2;
      const delay = (li * 0.08 + (i / lines.length) * 0.25);
      const p = progress >= 1 ? 1 : clamp((progress - delay) / (1 - Math.min(0.6, delay)), 0, 1);
      const m = p >= 1 ? n : Math.floor(n * easeOut(p));
      if (m < 2) return;
      ctx.moveTo(pts[0], pts[1]);
      for (let j = 1; j < m; j++) ctx.lineTo(pts[j * 2], pts[j * 2 + 1]);
    });
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
}

const easeOut = (t) => 1 - Math.pow(1 - t, 3);

function fitCanvas() {
  const board = FORMATS[state.format];
  const box = el.wrap.getBoundingClientRect();
  const maxW = Math.max(120, box.width);
  const narrow = window.innerWidth <= 760;
  const maxH = narrow ? maxW * (board.h / board.w) : Math.max(200, box.height);
  const cssW = Math.floor(Math.min(maxW, maxH * (board.w / board.h)));
  const cssH = Math.floor(cssW * (board.h / board.w));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  el.board.style.width = `${cssW}px`;
  el.board.style.height = `${cssH}px`;
  el.board.width = Math.round(cssW * dpr);
  el.board.height = Math.round(cssH * dpr);
  return el.board.width / board.w;
}

let canvasScale = 1;

function render(progress = 1) {
  const ctx = el.board.getContext('2d');
  const geo = visibleGeometry(state);
  paint(ctx, state, geo, canvasScale, progress);
  el.empty.hidden = geo.length > 0;
  updateStats(geo);
}

function animateIn() {
  if (reducedMotion()) { render(1); return; }
  anim = {start: performance.now(), running: true};
  const tick = (now) => {
    if (!anim.running) return;
    const p = Math.min(1, (now - anim.start) / DRAW_MS);
    render(p);
    if (p < 1) requestAnimationFrame(tick); else anim.running = false;
  };
  requestAnimationFrame(tick);
}

function refresh() {
  anim.running = false;
  render(1);
  scheduleSave();
}

function updateStats(geo) {
  const lines = geo.reduce((s, g) => s + g.lines.length, 0);
  const pts = geo.reduce((s, g) => s + g.lines.reduce((a, p) => a + p.length / 2, 0), 0);
  const kb = Math.round((pts * 8.5) / 1024);
  const size = kb > 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} kB`;
  el.stats.textContent = `${geo.length} visible layer${geo.length === 1 ? '' : 's'} · ${lines} lines · ${pts.toLocaleString()} points · SVG ≈ ${size}`;
}

/* ---------------- export ---------------- */

const tenth = (v) => {
  const s = (v / 10).toString();
  return s.startsWith('0.') ? s.slice(1) : s.startsWith('-0.') ? `-${s.slice(2)}` : s;
};

function pathData(pts) {
  let px = Math.round(pts[0] * 10); let py = Math.round(pts[1] * 10);
  const parts = [`M${tenth(px)} ${tenth(py)}l`];
  for (let j = 2; j < pts.length; j += 2) {
    const x = Math.round(pts[j] * 10); const y = Math.round(pts[j + 1] * 10);
    if (x === px && y === py) continue;
    parts.push(`${tenth(x - px)} ${tenth(y - py)}`);
    px = x; py = y;
  }
  return `${parts.join(' ')}z`;
}

function toSVG(design) {
  const board = FORMATS[design.format];
  const geo = visibleGeometry(design);
  const groups = geo.map(({layer, lines}) => {
    const name = layer.name.replace(/[<>&"]/g, '');
    const paths = lines.map((pts) => `<path d="${pathData(pts)}"/>`).join('');
    return `<g id="${name.replace(/\s+/g, '-').toLowerCase()}" fill="none" stroke="${strokeOf(layer, design)}" stroke-width="${weightOf(layer, board).toFixed(2)}" stroke-linejoin="round" stroke-linecap="round" opacity="${layer.opacity.toFixed(2)}">${paths}</g>`;
  }).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${board.w} ${board.h}" width="${board.w}" height="${board.h}">\n<title>Lathewell guilloché</title>\n<rect width="${board.w}" height="${board.h}" fill="${design.paper}"/>\n${groups}\n</svg>\n`;
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function fileBase() {
  const name = state.preset !== 'custom' && PRESETS[state.preset] ? PRESETS[state.preset].label : 'design';
  return `lathewell-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (!ok) console.warn('Clipboard copy failed', err);
    return ok;
  }
}

function exportPNG(mult) {
  const board = FORMATS[state.format];
  const c = document.createElement('canvas');
  c.width = board.w * mult; c.height = board.h * mult;
  paint(c.getContext('2d'), state, visibleGeometry(state), mult, 1);
  c.toBlob((blob) => {
    if (!blob) { toast('PNG export failed: canvas too large for this browser'); return; }
    download(blob, `${fileBase()}@${mult}x.png`);
    toast(`PNG ${c.width}×${c.height} downloaded`);
  }, 'image/png');
}

function encodeDesign(design) {
  const {selected, ...rest} = design;
  const slim = {...rest, layers: rest.layers.map(({id, ...l}) => l)};
  const bytes = new TextEncoder().encode(JSON.stringify(slim));
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeDesign(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

async function runExport(kind) {
  if (!state.layers.some((l) => l.visible)) { toast('Nothing to export yet: add or show a layer'); return; }
  if (kind === 'svg') {
    const svg = toSVG(state);
    download(new Blob([svg], {type: 'image/svg+xml'}), `${fileBase()}.svg`);
    toast(`SVG downloaded (${Math.round(svg.length / 1024)} kB)`);
  } else if (kind === 'copysvg') {
    const ok = await copyText(toSVG(state));
    toast(ok ? 'SVG markup copied to clipboard' : 'Copy failed: use Download SVG instead');
  } else if (kind === 'png2' || kind === 'png4') {
    exportPNG(kind === 'png2' ? 2 : 4);
  } else if (kind === 'link') {
    const url = `${location.href.split('#')[0]}#d=${encodeDesign(state)}`;
    const ok = await copyText(url);
    toast(ok ? 'Share link copied' : 'Copy failed');
  }
}

/* ---------------- persistence ---------------- */

let saveTimer = 0;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORE_KEY, encodeDesign(state));
    } catch (err) {
      console.warn('Autosave failed', err);
    }
  }, 300);
}

function loadInitial() {
  const hash = location.hash.match(/#d=([\w-]+)/);
  if (hash) {
    history.replaceState(null, '', location.pathname + location.search);
    try {
      const d = validDesign(decodeDesign(hash[1]));
      if (d) return {design: d, note: 'Design loaded from link'};
    } catch (err) {
      console.warn('Bad share link', err);
    }
    return {design: designFromPreset('heritage'), note: 'That link could not be read, so the default seal is shown'};
  }
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (saved) {
      const d = validDesign(decodeDesign(saved));
      if (d && d.layers.length) return {design: d, note: ''};
    }
  } catch (err) {
    console.warn('Saved design unreadable, using default', err);
  }
  return {design: designFromPreset('heritage'), note: ''};
}

/* ---------------- engrave new (seeded) ---------------- */

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function engraveNew(seed, format) {
  const rnd = mulberry32(seed);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
  const [paper, ink] = pick(INK_PAIRS);
  const layers = [];
  if (format !== 'square' || rnd() < 0.55) {
    const waves = int(80, 200);
    layers.push(L('border', 'Border', {
      inset: 4 + rnd() * 6, corner: pick([0, 3, 8, 16, 24]), amp: 1.5 + rnd() * 2.5, waves,
      harmWaves: rnd() < 0.5 ? waves * 3 : 0, harmAmp: rnd() * 0.8, lines: int(6, 16), weight: 0.5, opacity: 0.85
    }));
  }
  const cx = format === 'square' ? 0 : pick([0, -55, 55]);
  let radius = format === 'square' ? int(76, 86) : int(64, 78);
  const rings = int(2, 3);
  for (let i = 0; i < rings && radius > 22; i++) {
    const amp = 3 + rnd() * 7;
    const waves = int(8, 40);
    layers.push(L('ring', `Ring ${i + 1}`, {
      radius, cx, amp, waves, harmWaves: rnd() < 0.7 ? waves * int(2, 4) : int(4, 12), harmAmp: rnd() * 2.4,
      lines: int(18, 46), twist: pick([0.5, 1, 1, 1, 2]), spread: rnd() < 0.3 ? rnd() * 0.25 : 0, weight: 0.45 + rnd() * 0.2,
      useInk: i !== 1 || rnd() < 0.6, color: pick(ACCENTS)
    }));
    radius -= amp * 2 + int(6, 14);
  }
  const R = int(30, 96);
  const r = int(7, Math.max(8, Math.floor(R * 0.45)));
  layers.push(L('spiro', 'Rosette', {radius: clamp(radius - 2, 14, 46), cx, R, r, d: int(Math.floor(r * 0.5), r), lines: int(1, 4), weight: 0.42, opacity: 0.9}));
  const withIds = layers.map((l) => ({...l, id: newId()}));
  return {preset: 'custom', format, paper, ink, layers: withIds, selected: withIds[withIds.length - 1].id};
}

/* ---------------- UI ---------------- */

function setState(next, {animate = false, rebuild = true} = {}) {
  state = next;
  if (rebuild) { buildLayerList(); buildInspector(); syncTop(); }
  if (animate) { canvasScale = fitCanvas(); animateIn(); scheduleSave(); } else refresh();
}

function updateLayer(id, patch) {
  setState({...state, preset: 'custom', layers: state.layers.map((l) => (l.id === id ? {...l, ...patch} : l))}, {rebuild: false});
  syncPresetSelect();
}

function syncPresetSelect() { el.preset.value = state.preset; }

function syncTop() {
  syncPresetSelect();
  el.paper.value = state.paper;
  el.ink.value = state.ink;
  el.formats.querySelectorAll('input').forEach((inp) => { inp.checked = inp.value === state.format; });
  const has = state.layers.length > 0;
  el.dup.disabled = !has || state.layers.length >= MAX_LAYERS;
  el.del.disabled = !has;
}

const ICONS = {
  eye: '<svg viewBox="0 0 20 20"><path d="M1.5 10S5 4 10 4s8.5 6 8.5 6-3.5 6-8.5 6-8.5-6-8.5-6z" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="10" r="2.6" fill="currentColor"/></svg>',
  eyeOff: '<svg viewBox="0 0 20 20"><path d="M3 3l14 14M8 4.4A8 8 0 0110 4c5 0 8.5 6 8.5 6a15 15 0 01-2.6 3.2M5 6.2A14 14 0 001.5 10S5 16 10 16a7.7 7.7 0 003.2-.7" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  up: '<svg viewBox="0 0 20 20"><path d="M5 12l5-5 5 5" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
  down: '<svg viewBox="0 0 20 20"><path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>'
};

function buildLayerList() {
  const ordered = [...state.layers].reverse();
  el.layerList.innerHTML = '';
  ordered.forEach((layer, idx) => {
    const li = document.createElement('li');
    li.className = `layer${layer.id === state.selected ? ' selected' : ''}${layer.visible ? '' : ' hidden-layer'}`;
    const eye = btn('icon-btn', layer.visible ? ICONS.eye : ICONS.eyeOff, `${layer.visible ? 'Hide' : 'Show'} ${layer.name}`);
    eye.setAttribute('aria-pressed', String(layer.visible));
    eye.addEventListener('click', () => {
      setState({...state, layers: state.layers.map((l) => (l.id === layer.id ? {...l, visible: !l.visible} : l))});
    });
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'layer-name';
    name.setAttribute('aria-current', String(layer.id === state.selected));
    name.dataset.id = layer.id;
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = strokeOf(layer, state);
    const em = document.createElement('em'); em.textContent = layer.name;
    const tag = document.createElement('i'); tag.textContent = TYPE_NAMES[layer.type];
    const txt = document.createElement('span'); txt.className = 'layer-txt'; txt.append(em, tag);
    name.append(dot, txt);
    name.addEventListener('click', () => setState({...state, selected: layer.id}, {}));
    const up = btn('icon-btn', ICONS.up, `Move ${layer.name} up`);
    up.disabled = idx === 0;
    up.addEventListener('click', () => moveLayer(layer.id, 1));
    const down = btn('icon-btn', ICONS.down, `Move ${layer.name} down`);
    down.disabled = idx === ordered.length - 1;
    down.addEventListener('click', () => moveLayer(layer.id, -1));
    li.append(eye, name, up, down);
    el.layerList.appendChild(li);
  });
}

function btn(cls, html, label) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = cls; b.innerHTML = html;
  b.setAttribute('aria-label', label); b.title = label;
  return b;
}

function moveLayer(id, dir) {
  const i = state.layers.findIndex((l) => l.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= state.layers.length) return;
  const layers = state.layers.map((l, k) => (k === i ? state.layers[j] : k === j ? state.layers[i] : l));
  setState({...state, layers});
  const focusBtn = el.layerList.querySelector(`[data-id="${id}"]`);
  if (focusBtn) focusBtn.focus();
}

const fmtVal = (k, v) => (LIMITS[k][2] >= 1 ? String(v) : v.toFixed(LIMITS[k][2] < 0.1 ? 2 : 1));

function setRangeFill(input) {
  const p = ((input.value - input.min) / (input.max - input.min)) * 100;
  input.style.setProperty('--p', `${p}%`);
}

function buildInspector() {
  const layer = state.layers.find((l) => l.id === state.selected);
  el.inspector.innerHTML = '';
  if (!layer) {
    const p = document.createElement('p');
    p.className = 'insp-empty';
    p.textContent = 'Select or add a layer to tune it.';
    el.inspector.appendChild(p);
    return;
  }
  const head = document.createElement('div');
  head.className = 'insp-head';
  head.innerHTML = `<label class="sr-only" for="layerName">Layer name</label><input type="text" id="layerName" maxlength="40"><span class="type-tag"></span>`;
  const nameInput = head.querySelector('input');
  nameInput.value = layer.name;
  head.querySelector('.type-tag').textContent = `${TYPE_NAMES[layer.type]} layer${layer.type === 'spiro' ? ': hypotrochoid rosette' : ': woven wave lines'}`;
  nameInput.addEventListener('change', () => {
    const v = nameInput.value.trim().slice(0, 40) || TYPE_NAMES[layer.type];
    setState({...state, layers: state.layers.map((l) => (l.id === layer.id ? {...l, name: v} : l))});
  });
  el.inspector.appendChild(head);

  const ctrls = document.createElement('div');
  ctrls.className = 'ctrls';
  FIELDS[layer.type].forEach((k) => {
    const [min, max, step] = LIMITS[k];
    const row = document.createElement('div');
    row.className = 'ctrl';
    const id = `f-${k}`;
    row.innerHTML = `<label for="${id}">${LABELS[k]}</label><output for="${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}">`;
    const input = row.querySelector('input');
    const out = row.querySelector('output');
    input.value = layer[k];
    out.textContent = fmtVal(k, layer[k]);
    setRangeFill(input);
    input.addEventListener('input', () => {
      const v = Number(input.value);
      out.textContent = fmtVal(k, v);
      setRangeFill(input);
      updateLayer(layer.id, {[k]: v});
    });
    ctrls.appendChild(row);
  });
  el.inspector.appendChild(ctrls);

  const ink = document.createElement('div');
  ink.className = 'ink-row';
  ink.innerHTML = `<label><input type="checkbox" id="useInk"> Use global ink</label><label class="swatch-field"><span>Layer ink</span><input type="color" id="layerColor"></label>`;
  const cb = ink.querySelector('#useInk');
  const col = ink.querySelector('#layerColor');
  cb.checked = layer.useInk;
  col.value = strokeOf(layer, state);
  col.disabled = layer.useInk;
  cb.addEventListener('change', () => {
    col.disabled = cb.checked;
    const patch = cb.checked ? {useInk: true} : {useInk: false, color: col.value};
    setState({...state, preset: 'custom', layers: state.layers.map((l) => (l.id === layer.id ? {...l, ...patch} : l))}, {rebuild: false});
    syncPresetSelect();
    buildLayerList();
  });
  col.addEventListener('input', () => {
    updateLayer(layer.id, {color: col.value});
    buildLayerList();
  });
  el.inspector.appendChild(ink);
}

function addLayer(type) {
  if (state.layers.length >= MAX_LAYERS) { toast(`Up to ${MAX_LAYERS} layers`); return; }
  const layer = {...L(type, `${TYPE_NAMES[type]} ${state.layers.filter((l) => l.type === type).length + 1}`, {}), id: newId()};
  setState({...state, preset: 'custom', layers: [...state.layers, layer], selected: layer.id});
}

function duplicateLayer() {
  const src = state.layers.find((l) => l.id === state.selected);
  if (!src || state.layers.length >= MAX_LAYERS) return;
  const copy = {...src, id: newId(), name: `${src.name} copy`.slice(0, 40)};
  const i = state.layers.indexOf(src);
  const layers = [...state.layers.slice(0, i + 1), copy, ...state.layers.slice(i + 1)];
  setState({...state, preset: 'custom', layers, selected: copy.id});
}

function deleteLayer() {
  const i = state.layers.findIndex((l) => l.id === state.selected);
  if (i < 0) return;
  const layers = state.layers.filter((_, k) => k !== i);
  const next = layers[Math.min(i, layers.length - 1)];
  geoCache.delete(state.selected);
  setState({...state, preset: 'custom', layers, selected: next ? next.id : null});
  toast('Layer deleted');
}

let toastTimer = 0;
function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2400);
}

function setMenu(open) {
  el.exportList.hidden = !open;
  el.exportBtn.setAttribute('aria-expanded', String(open));
  if (open) el.exportList.querySelector('button').focus();
}

function doEngrave() {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  setState(engraveNew(seed, state.format), {animate: true});
  toast(`Engraved design #${(seed % 100000).toString().padStart(5, '0')}`);
}

function bindTop() {
  Object.entries(PRESETS).forEach(([key, p]) => el.preset.add(new Option(p.label, key)));
  el.preset.add(new Option('Custom', 'custom'));
  Object.entries(FORMATS).forEach(([key, f]) => {
    const lab = document.createElement('label');
    lab.innerHTML = `<input type="radio" name="format" value="${key}"><span>${f.label}</span>`;
    el.formats.appendChild(lab);
  });
  el.preset.addEventListener('change', () => {
    if (PRESETS[el.preset.value]) setState(designFromPreset(el.preset.value), {animate: true});
  });
  el.formats.addEventListener('change', (e) => {
    setState({...state, format: e.target.value}, {rebuild: true});
    canvasScale = fitCanvas();
    render(1);
  });
  el.paper.addEventListener('input', () => setState({...state, paper: el.paper.value}, {rebuild: false}));
  el.ink.addEventListener('input', () => { setState({...state, ink: el.ink.value}, {rebuild: false}); buildLayerList(); });
  el.engrave.addEventListener('click', doEngrave);
  el.exportBtn.addEventListener('click', () => setMenu(el.exportList.hidden));
  el.exportList.addEventListener('click', (e) => {
    const b = e.target.closest('[data-export]');
    if (!b) return;
    setMenu(false);
    el.exportBtn.focus();
    runExport(b.dataset.export).catch((err) => { console.error(err); toast('Export failed'); });
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('#exportMenu')) setMenu(false); });
  document.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => addLayer(b.dataset.add)));
  el.dup.addEventListener('click', duplicateLayer);
  el.del.addEventListener('click', deleteLayer);
}

function bindKeys() {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.exportList.hidden) { setMenu(false); el.exportBtn.focus(); return; }
    const tag = (e.target.tagName || '').toLowerCase();
    if (['input', 'select', 'textarea'].includes(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); doEngrave(); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && el.layerList.contains(e.target)) { e.preventDefault(); deleteLayer(); }
  });
  el.exportList.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...el.exportList.querySelectorAll('button')];
    const i = items.indexOf(document.activeElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
  });
}

function init() {
  bindTop();
  bindKeys();
  const {design, note} = loadInitial();
  state = design;
  buildLayerList(); buildInspector(); syncTop();
  canvasScale = fitCanvas();
  animateIn();
  scheduleSave();
  if (note) toast(note);
  let rz = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(rz);
    rz = requestAnimationFrame(() => { canvasScale = fitCanvas(); if (!anim.running) render(1); });
  }).observe(el.wrap);
}

init();
