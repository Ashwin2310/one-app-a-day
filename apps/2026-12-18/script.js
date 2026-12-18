'use strict';

/* ---------- Constants ---------- */

const SHEETS = {
  landscape: { w: 1200, h: 800, label: 'Landscape 3:2' },
  square: { w: 1000, h: 1000, label: 'Square' },
  portrait: { w: 800, h: 1200, label: 'Portrait 2:3' },
};
const PNG_LONG_EDGES = [1200, 2400, 4800];
const ALL_INKS = -2;
const CLEAR_WATER = -1;
const INK_COUNT = 5;
const MAX_STEPS = 60;
const MAX_STYLUS_POINTS = 400;
const EDGE_LIMIT = 4;            // longest allowed outline edge on the sheet, in tray units
const THUMB_EDGE_LIMIT = 10;
const GAP_SHARE = 0.09;          // points closer than this share of the edge limit are merged
const LIVE_LOOSENESS = 2.5;      // coarser edges while a drag or replay is moving
const MARGIN = 130;              // how far outside the sheet outlines stay detailed
const MAX_SPLIT_DEPTH = 9;
const POINT_BUDGET = 300000;     // above this many points, detail loosens to stay responsive
const MAX_STRAIGHT = 12;         // longest edge kept where an outline is almost straight
const STRAIGHT_ERROR = 0.09;     // total error allowed while merging points on a straight run
const STORE_KEY = 'marblewake.v1';
const SVG_TOLERANCE = 0.16;
const HISTORY_LIMIT = 80;

const INK_SETS = [
  { name: 'Endpaper', bath: '#f0e4cf', inks: ['#1d2b4a', '#a5281f', '#dd9c2c', '#2c6f68', '#f6eedd'] },
  { name: 'Kelp', bath: '#e9e6d2', inks: ['#17362f', '#b5502a', '#6f8f4e', '#d7b65a', '#f3f0df'] },
  { name: 'Harbour', bath: '#e6ecec', inks: ['#0f2d46', '#2f7ea3', '#9cc7cf', '#e2683c', '#f7f5ee'] },
  { name: 'Peony', bath: '#f8e7e4', inks: ['#5a1433', '#d2446b', '#f3a5a8', '#3f6a58', '#fff6f0'] },
  { name: 'Soot', bath: '#f2f0ea', inks: ['#15181b', '#454e55', '#8d979c', '#c9cdcb', '#fbfaf6'] },
  { name: 'Marigold', bath: '#fbeec9', inks: ['#3b1d2c', '#e0551b', '#f5a71c', '#8b2d4a', '#fff8e2'] },
  { name: 'Midnight', bath: '#0e1428', inks: ['#2a3f8f', '#6fb7c9', '#e9c46a', '#b23a5e', '#f1ead8'] },
  { name: 'Lichen', bath: '#dfe3d3', inks: ['#3a4038', '#8ea36b', '#c9c27a', '#7a5a78', '#f2f2e6'] },
];

const range = (key, label, min, max, unit = '') => ({ key, label, min, max, unit });
const TOOLS = {
  drop: {
    label: 'Drop', action: 'Drop ink at centre', inks: [0, 1, 2, 3, 4, CLEAR_WATER],
    hint: 'Click to drop ink. Drag outward to size it. Rings alternate with clear water.',
    icon: '<path d="M13 4c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>',
    fields: [range('r', 'Drop size', 10, 220), range('rings', 'Rings', 1, 16)],
    defaults: { r: 80, rings: 1, ink: 1 },
    text: (o) => (o.rings > 1 ? `${o.rings} rings, size ${o.r}` : `size ${o.r}`),
  },
  sprinkle: {
    label: 'Sprinkle', action: 'Sprinkle ink', inks: [ALL_INKS, 0, 1, 2, 3, 4, CLEAR_WATER],
    hint: 'Click the tray to flick drops over the whole sheet.',
    icon: '<circle cx="7" cy="8" r="3"/><circle cx="18" cy="7" r="2"/><circle cx="16" cy="17" r="4"/><circle cx="7" cy="19" r="1.5"/>',
    fields: [range('n', 'Drops', 5, 260), range('size', 'Drop size', 4, 80)],
    defaults: { n: 60, size: 20, ink: ALL_INKS },
    text: (o) => `${o.n} drops`,
  },
  comb: {
    label: 'Comb', action: 'Pull comb',
    hint: 'Drag across the tray. The drag sets the direction and length of the pull.',
    icon: '<path d="M3 7h20M5 7v12M9 7v12M13 7v12M17 7v12M21 7v12"/>',
    fields: [range('space', 'Tine spacing', 12, 260), range('pull', 'Pull length', 0, 260), range('angle', 'Direction', 0, 359, '°'), range('tip', 'Tine softness', 2, 50)],
    check: ['back', 'Return between the tines'],
    defaults: { space: 60, pull: 110, angle: 90, tip: 14, back: 0 },
    text: (o) => `every ${o.space}${o.back ? ', return' : ''}`,
  },
  wave: {
    label: 'Wave', action: 'Apply wave',
    hint: 'Drag to sway the whole sheet. A longer drag makes a deeper wave.',
    icon: '<path d="M2 9c4-6 7-6 11 0s7 6 11 0M2 17c4-6 7-6 11 0s7 6 11 0"/>',
    fields: [range('space', 'Wavelength', 40, 800), range('pull', 'Depth', 0, 160), range('angle', 'Direction', 0, 359, '°')],
    defaults: { space: 240, pull: 36, angle: 0 },
    text: (o) => `every ${o.space}`,
  },
  swirl: {
    label: 'Swirl', action: 'Swirl at centre',
    hint: 'Press where the centre should be and drag outward to size the swirl.',
    icon: '<path d="M13 13c0-2 3-2 3 1s-5 4-7 1 0-9 5-9 9 4 8 9-6 8-10 8"/>',
    fields: [range('r', 'Size', 20, 420), range('twist', 'Twist', -720, 720, '°')],
    check: ['grid', 'Repeat across the sheet'],
    defaults: { r: 130, twist: 300, grid: 0 },
    text: (o) => `${o.grid ? 'repeated, ' : ''}size ${o.r}`,
  },
  stylus: {
    label: 'Stylus', action: 'Draw an S-curve',
    hint: 'Draw freely through the ink. On the keyboard, Enter lowers and lifts the stylus.',
    icon: '<path d="M4 22l3-1L21 7l-2-2L5 19zM16 8l2 2"/>',
    fields: [range('tip', 'Tip width', 8, 90)],
    defaults: { tip: 26 },
    text: (o) => `tip ${o.tip}`,
  },
};

const gelGit = (seed) => [
  { t: 'sprinkle', n: 200, size: 54, seed, ink: ALL_INKS },
  { t: 'comb', x: 0, y: 0, angle: 90, pull: 230, space: 96, tip: 26, back: 1 },
];
const nonpareil = (seed) => [
  ...gelGit(seed),
  { t: 'comb', x: 0, y: 0, angle: 0, pull: 64, space: 26, tip: 8, back: 0 },
];
const PATTERNS = [
  { name: 'Peacock', ops: (s) => [...nonpareil(s),
    { t: 'comb', x: 0, y: 0, angle: 90, pull: 96, space: 150, tip: 24, back: 1 },
    { t: 'wave', x: 0, y: 0, angle: 0, pull: 16, space: 200 }] },
  { name: 'Stone', ops: (s) => [{ t: 'sprinkle', n: 240, size: 62, seed: s, ink: ALL_INKS }] },
  { name: 'Gel-git', ops: gelGit },
  { name: 'Nonpareil', ops: nonpareil },
  { name: 'Chevron', ops: (s) => [...gelGit(s),
    { t: 'comb', x: 0, y: 0, angle: 0, pull: 90, space: 52, tip: 22, back: 1 }] },
  { name: 'French curl', ops: (s) => [...nonpareil(s),
    { t: 'swirl', x: 0, y: 0, r: 88, twist: 430, grid: 1 }] },
  { name: 'Ink rings', ops: () => [
    { t: 'drop', x: -250, y: 60, r: 330, rings: 15, ink: 0 },
    { t: 'drop', x: 250, y: -130, r: 290, rings: 13, ink: 1 },
    { t: 'drop', x: 210, y: 270, r: 190, rings: 9, ink: 3 },
    { t: 'wave', x: 0, y: 0, angle: 64, pull: 38, space: 420 },
    { t: 'stylus', tip: 60, pts: sCurve(-420, -240, 800, 420) }] },
];

/* ---------- Small helpers ---------- */

const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round1 = (v) => Math.round(v * 10) / 10;
const ease = (t) => t * t * (3 - 2 * t);
const newSeed = () => 1 + Math.floor(Math.random() * 999999);
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function makeRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

function sCurve(x, y, w, h) {
  return Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    return [round1(x + w * t), round1(y + h * (t + 0.32 * Math.sin(t * Math.PI * 2)))];
  }).flat();
}

/* ---------- Geometry engine: outlines bent by exact maps ---------- */

const buffer = new Float32Array(1600000);
let bufLen = 0;
let outX = 0;
let outY = 0;
let bounds = { x: 600, y: 400 };   // half-size of the detailed area
let edgeLimit = EDGE_LIMIT;
let straightError = 0;

/* Adds a point, merging it with the previous ones when the outline barely changes. */
function emit(x, y) {
  if (bufLen > 1) {
    const dx = x - buffer[bufLen - 2];
    const dy = y - buffer[bufLen - 1];
    if (dx * dx + dy * dy < edgeLimit * edgeLimit * GAP_SHARE * GAP_SHARE) return;
  }
  if (bufLen > 3) {
    const ex = x - buffer[bufLen - 4];
    const ey = y - buffer[bufLen - 3];
    const qx = buffer[bufLen - 2] - buffer[bufLen - 4];
    const qy = buffer[bufLen - 1] - buffer[bufLen - 3];
    const span = ex * ex + ey * ey;
    const reach = edgeLimit * (MAX_STRAIGHT / EDGE_LIMIT);
    if (span > qx * qx + qy * qy && span < reach * reach) {
      straightError += Math.abs(qx * ey - qy * ex) / Math.sqrt(span);
      if (straightError < STRAIGHT_ERROR * (edgeLimit / EDGE_LIMIT)) bufLen -= 2;
      else straightError = 0;
    } else straightError = 0;
  }
  if (bufLen > buffer.length - 2) return;
  buffer[bufLen++] = x;
  buffer[bufLen++] = y;
}

/* Emits the points needed between two mapped neighbours so no visible edge is too long. */
function refine(map, ax, ay, pax, pay, bx, by, pbx, pby, depth) {
  const dx = pbx - pax;
  const dy = pby - pay;
  if (depth > MAX_SPLIT_DEPTH || dx * dx + dy * dy <= edgeLimit * edgeLimit) return;
  if ((pax > bounds.x && pbx > bounds.x) || (pax < -bounds.x && pbx < -bounds.x)
    || (pay > bounds.y && pby > bounds.y) || (pay < -bounds.y && pby < -bounds.y)) return;
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  map(mx, my);
  const pmx = outX;
  const pmy = outY;
  refine(map, ax, ay, pax, pay, mx, my, pmx, pmy, depth + 1);
  emit(pmx, pmy);
  refine(map, mx, my, pmx, pmy, bx, by, pbx, pby, depth + 1);
}

function makeShape(ink, pts) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    if (pts[i] < x0) x0 = pts[i];
    if (pts[i] > x1) x1 = pts[i];
    if (pts[i + 1] < y0) y0 = pts[i + 1];
    if (pts[i + 1] > y1) y1 = pts[i + 1];
  }
  return { ink, pts, x0, y0, x1, y1 };
}

function warpShape(shape, map, knot) {
  const { pts } = shape;
  const n = pts.length;
  bufLen = 0;
  straightError = 0;
  let ax = pts[n - 2];
  let ay = pts[n - 1];
  map(ax, ay);
  let pax = outX;
  let pay = outY;
  for (let i = 0; i < n; i += 2) {
    const bx = pts[i];
    const by = pts[i + 1];
    map(bx, by);
    const pbx = outX;
    const pby = outY;
    const t = knot ? knot(ax, ay, bx, by) : 0;
    if (t > 0 && t < 1) {
      const kx = ax + (bx - ax) * t;
      const ky = ay + (by - ay) * t;
      map(kx, ky);
      const pkx = outX;
      const pky = outY;
      refine(map, ax, ay, pax, pay, kx, ky, pkx, pky, 0);
      emit(pkx, pky);
      refine(map, kx, ky, pkx, pky, bx, by, pbx, pby, 0);
    } else {
      refine(map, ax, ay, pax, pay, bx, by, pbx, pby, 0);
    }
    emit(pbx, pby);
    ax = bx; ay = by; pax = pbx; pay = pby;
  }
  return bufLen >= 6 ? makeShape(shape.ink, buffer.slice(0, bufLen)) : null;
}

function warp(shapes, map, knot) {
  const result = [];
  for (const shape of shapes) {
    const next = warpShape(shape, map, knot);
    if (next) result.push(next);
  }
  return result;
}

/* One ink drop: existing ink moves from distance d to sqrt(d² + r²), then the disc lands. */
function addDrop(shapes, cx, cy, r, ink) {
  const rr = r * r;
  const map = (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const dd = Math.max(1e-6, dx * dx + dy * dy);
    const k = Math.sqrt(1 + rr / dd);
    outX = cx + dx * k;
    outY = cy + dy * k;
  };
  const count = Math.max(20, Math.ceil((2 * Math.PI * r) / edgeLimit));
  const disc = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    disc[i * 2] = cx + Math.cos(a) * r;
    disc[i * 2 + 1] = cy + Math.sin(a) * r;
  }
  return [...warp(shapes, map), makeShape(ink, disc)];
}

/* A drop op expands to plain discs. Rings have equal widths, so outer rings use more ink. */
function dropList(op) {
  if (op.t === 'drop') {
    return Array.from({ length: op.rings }, (_, i) => {
      const outer = (op.r * (op.rings - i)) / op.rings;
      const inner = (op.r * (op.rings - i - 1)) / op.rings;
      return {
        x: op.x, y: op.y, r: Math.sqrt(outer * outer - inner * inner),
        ink: i % 2 === 0 ? op.ink : CLEAR_WATER,
      };
    });
  }
  const random = makeRandom(op.seed);
  return Array.from({ length: op.n }, (_, i) => {
    const late = i / op.n;
    const spread = random();
    return {
      x: (random() * 2 - 1) * (bounds.x - MARGIN + 50),
      y: (random() * 2 - 1) * (bounds.y - MARGIN + 50),
      r: Math.max(2, op.size * (1.45 - 0.9 * late) * (0.45 + 0.85 * spread * spread)),
      ink: op.ink === ALL_INKS ? Math.floor(random() * INK_COUNT) : op.ink,
    };
  });
}

/* `front` is how far a moving comb has travelled; Infinity means the pull is finished. */
function pullComb(shapes, op, pull, offset, front) {
  const a = (op.angle * Math.PI) / 180;
  const mx = Math.cos(a);
  const my = Math.sin(a);
  const { space, tip } = op;
  const origin = -op.x * my + op.y * mx + offset;
  const across = (x, y) => (-x * my + y * mx - origin) / space;
  const map = (x, y) => {
    const u = across(x, y);
    const d = Math.abs(u - Math.round(u)) * space;
    const along = front === Infinity ? 1 : clamp((front - (x * mx + y * my) * Math.sign(pull)) / 150, 0, 1);
    const shift = pull * Math.exp(-d / tip) * along;
    outX = x + mx * shift;
    outY = y + my * shift;
  };
  const knot = (ax, ay, bx, by) => {
    const ua = across(ax, ay) * 2;
    const ub = across(bx, by) * 2;
    const fa = Math.floor(ua);
    const fb = Math.floor(ub);
    return fa === fb ? 0 : (Math.max(fa, fb) - ua) / (ub - ua);
  };
  return warp(shapes, map, knot);
}

function applyWave(shapes, op, front) {
  const a = (op.angle * Math.PI) / 180;
  const mx = Math.cos(a);
  const my = Math.sin(a);
  const k = (Math.PI * 2) / op.space;
  return warp(shapes, (x, y) => {
    const n = -(x - op.x) * my + (y - op.y) * mx;
    const along = front === Infinity ? 1 : clamp((front - (x * mx + y * my)) / 400, 0, 1);
    const shift = op.pull * Math.sin(n * k) * along;
    outX = x + mx * shift;
    outY = y + my * shift;
  });
}

function applySwirl(shapes, op, amount) {
  const twist = (op.twist * amount * Math.PI) / 180;
  const pitch = op.r * 2;
  return warp(shapes, (x, y) => {
    let cx = op.x;
    let cy = op.y;
    if (op.grid) {
      const row = Math.round((y - op.y) / pitch);
      const nudge = row % 2 ? op.r : 0;
      cy += row * pitch;
      cx += nudge + Math.round((x - op.x - nudge) / pitch) * pitch;
    }
    const dx = x - cx;
    const dy = y - cy;
    const q = 1 - (dx * dx + dy * dy) / (op.r * op.r);
    if (q <= 0) { outX = x; outY = y; return; }
    const a = twist * q * q;
    const c = Math.cos(a);
    const s = Math.sin(a);
    outX = cx + dx * c - dy * s;
    outY = cy + dx * s + dy * c;
  });
}

/* One short stylus move: the curl of a Gaussian stream function, taken with a midpoint step. */
function nudge(shapes, x, y, dx, dy, sigma) {
  const inv = 1 / (sigma * sigma);
  const reach = sigma * 3.6;
  const flow = (px, py, qx, qy, f) => {
    const g = Math.exp(-0.5 * (qx * qx + qy * qy) * inv) * f;
    const s = (dx * qy - dy * qx) * inv;
    outX = px + g * (dx - s * qy);
    outY = py + g * (dy + s * qx);
  };
  const map = (px, py) => {
    const qx = px - x;
    const qy = py - y;
    if (qx > reach || qx < -reach || qy > reach || qy < -reach) { outX = px; outY = py; return; }
    flow(px, py, qx, qy, 0.5);
    flow(px, py, outX - x - dx / 2, outY - y - dy / 2, 1);
  };
  const result = [];
  for (const s of shapes) {
    const far = s.x0 > x + reach || s.x1 < x - reach || s.y0 > y + reach || s.y1 < y - reach;
    const next = far ? s : warpShape(s, map);
    if (next) result.push(next);
  }
  return result;
}

function strokeSegment(shapes, tip, ax, ay, bx, by) {
  const sigma = tip / 2;
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (sigma * 0.7)));
  const dx = (bx - ax) / steps;
  const dy = (by - ay) / steps;
  let result = shapes;
  for (let i = 0; i < steps; i++) result = nudge(result, ax + dx * i, ay + dy * i, dx, dy, sigma);
  return result;
}

function applyStylus(shapes, op, amount) {
  const last = Math.round((op.pts.length / 2 - 1) * amount);
  let result = shapes;
  for (let i = 0; i < last; i++) {
    result = strokeSegment(result, op.tip, op.pts[i * 2], op.pts[i * 2 + 1], op.pts[i * 2 + 2], op.pts[i * 2 + 3]);
  }
  return result;
}

function travel(amount, extra) {
  const reach = Math.hypot(bounds.x, bounds.y);
  return amount >= 1 ? Infinity : -reach + (reach * 2 + extra) * amount;
}

function applyOp(shapes, op, amount = 1) {
  if (amount <= 0) return shapes;
  switch (op.t) {
    case 'drop':
    case 'sprinkle': {
      const list = dropList(op);
      return list.slice(0, Math.ceil(list.length * amount)).reduce((acc, d) => addDrop(acc, d.x, d.y, d.r, d.ink), shapes);
    }
    case 'comb': {
      if (!op.back) return pullComb(shapes, op, op.pull, 0, travel(amount, 150));
      const there = pullComb(shapes, op, op.pull, 0, travel(Math.min(1, amount * 2), 150));
      return amount <= 0.5 ? there : pullComb(there, op, -op.pull, op.space / 2, travel(amount * 2 - 1, 150));
    }
    case 'wave': return applyWave(shapes, op, travel(amount, 400));
    case 'swirl': return applySwirl(shapes, op, amount);
    case 'stylus': return applyStylus(shapes, op, amount);
    default: throw new Error(`Unknown step type: ${op.t}`);
  }
}

const countPoints = (shapes) => shapes.reduce((n, s) => n + s.pts.length / 2, 0);
const limitFor = (shapes) => EDGE_LIMIT * Math.max(1, countPoints(shapes) / POINT_BUDGET) ** 1.5;

function useSheet(sheet, limit) {
  bounds = { x: SHEETS[sheet].w / 2 + MARGIN, y: SHEETS[sheet].h / 2 + MARGIN };
  edgeLimit = limit;
}

/* ---------- State, history and cached results ---------- */

const defaultState = () => ({
  sheet: 'landscape', bath: INK_SETS[0].bath, inks: [...INK_SETS[0].inks], ops: PATTERNS[0].ops(4821),
});

let state = defaultState();
let past = [];
let future = [];
let lastTag = { tag: '', at: 0 };
let view = state.ops.length;      // how many steps are shown
let editing = -1;                 // index of the recipe step being edited
let tool = 'comb';
let settings = Object.fromEntries(Object.entries(TOOLS).map(([k, v]) => [k, { ...v.defaults }]));
let cache = { sheet: '', ops: [], snaps: [[]] };
let liveShapes = null;            // outlines of a drag or replay in progress
let drag = null;
let replayId = 0;
let hover = null;
let keyPos = { x: 0, y: 0, penDown: false };

function shapesAt(count) {
  if (cache.sheet !== state.sheet) cache = { sheet: state.sheet, ops: [], snaps: [[]] };
  let same = 0;
  while (same < count && same < cache.ops.length && cache.ops[same] === state.ops[same]) same++;
  if (same === count) return cache.snaps[count];
  cache = { sheet: state.sheet, ops: cache.ops.slice(0, same), snaps: cache.snaps.slice(0, same + 1) };
  for (let i = same; i < count; i++) {
    const base = cache.snaps[i];
    useSheet(state.sheet, limitFor(base));
    cache.snaps.push(applyOp(base, state.ops[i]));
    cache.ops.push(state.ops[i]);
  }
  return cache.snaps[count];
}

/* Edits with the same tag in quick succession (a slider drag) become one undo step. */
function commit(patch, tag = '') {
  const now = Date.now();
  const merge = tag && tag === lastTag.tag && now - lastTag.at < 900;
  if (!merge) past = [...past.slice(-HISTORY_LIMIT), state];
  future = [];
  lastTag = { tag, at: now };
  state = { ...state, ...patch };
  view = Math.min(view, state.ops.length);
  persist();
}

function persist() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Marblewake could not save this sheet:', err);
  }
}

function travelHistory(from, to) {
  if (!from.length) return false;
  to.push(state);
  state = from.pop();
  lastTag = { tag: '', at: 0 };
  view = state.ops.length;
  editing = -1;
  persist();
  refreshAll();
  return true;
}

/* ---------- Validation of links and saved sheets ---------- */

const num = (v, lo, hi, fallback) => (Number.isFinite(v) ? clamp(v, lo, hi) : fallback);
const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

function cleanOp(raw) {
  if (!raw || typeof raw !== 'object' || !Object.hasOwn(TOOLS, raw.t)) return null;
  const spec = TOOLS[raw.t];
  const op = { t: raw.t };
  for (const f of spec.fields) op[f.key] = Math.round(num(raw[f.key], f.min, f.max, spec.defaults[f.key]));
  if (spec.check) op[spec.check[0]] = raw[spec.check[0]] ? 1 : 0;
  if (spec.inks) op.ink = spec.inks.includes(raw.ink) ? raw.ink : spec.defaults.ink;
  if (raw.t === 'sprinkle') op.seed = Math.floor(num(raw.seed, 1, 999999, 1));
  else if (raw.t !== 'stylus') {
    op.x = round1(num(raw.x, -1500, 1500, 0));
    op.y = round1(num(raw.y, -1500, 1500, 0));
  }
  if (raw.t === 'stylus') {
    if (!Array.isArray(raw.pts) || raw.pts.length < 4) return null;
    const pts = raw.pts.slice(0, MAX_STYLUS_POINTS * 2).map((v) => round1(num(v, -1500, 1500, 0)));
    op.pts = pts.length % 2 ? pts.slice(0, -1) : pts;
  }
  return op;
}

function cleanState(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.ops)) return null;
  const base = defaultState();
  return {
    sheet: Object.hasOwn(SHEETS, raw.sheet) ? raw.sheet : base.sheet,
    bath: isHex(raw.bath) ? raw.bath : base.bath,
    inks: base.inks.map((c, i) => (Array.isArray(raw.inks) && isHex(raw.inks[i]) ? raw.inks[i] : c)),
    ops: raw.ops.slice(0, MAX_STEPS).map(cleanOp).filter(Boolean),
  };
}

const encodeState = (s) => btoa(JSON.stringify(s)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decodeState = (text) => cleanState(JSON.parse(atob(text.replace(/-/g, '+').replace(/_/g, '/'))));

function loadInitial() {
  const match = location.hash.match(/^#s=([\w-]+)$/);
  if (location.hash.startsWith('#s=')) {
    try {
      const linked = match && decodeState(match[1]);
      if (linked) return linked;
    } catch (err) {
      console.warn('Marblewake could not read the link:', err);
    }
    toast('That link is damaged, so here is the starting sheet.');
    return defaultState();
  }
  try {
    const saved = localStorage.getItem(STORE_KEY);
    return (saved && cleanState(JSON.parse(saved))) || defaultState();
  } catch (err) {
    console.warn('Marblewake could not read the saved sheet:', err);
    return defaultState();
  }
}

/* ---------- Drawing ---------- */

const inkColour = (ink, palette) => (ink < 0 ? palette.bath : palette.inks[ink]);

function tracePath(ctx, pts, smooth) {
  const n = pts.length;
  ctx.beginPath();
  if (!smooth) {
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < n; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  } else {
    ctx.moveTo((pts[n - 2] + pts[0]) / 2, (pts[n - 1] + pts[1]) / 2);
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n;
      ctx.quadraticCurveTo(pts[i], pts[i + 1], (pts[i] + pts[j]) / 2, (pts[i + 1] + pts[j + 1]) / 2);
    }
  }
  ctx.closePath();
}

/* Paints outlines so that a w by h window centred on the tray fills the canvas. */
function paint(canvas, shapes, w, h, smooth, palette = state) {
  // CPU canvases fill outlines with thousands of points far faster than GPU ones.
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = palette.bath;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const scale = canvas.width / w;
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
  for (const s of shapes) {
    if (s.x0 > w / 2 || s.x1 < -w / 2 || s.y0 > h / 2 || s.y1 < -h / 2) continue;
    tracePath(ctx, s.pts, smooth);
    ctx.fillStyle = inkColour(s.ink, palette);
    ctx.fill();
  }
}

function fitTray() {
  const { w, h } = SHEETS[state.sheet];
  const box = $('trayBox');
  const room = box.parentElement.clientWidth - parseFloat(getComputedStyle(box.parentElement).paddingLeft) * 2;
  const tall = h >= w ? Math.max(300, Math.min(innerHeight - 190, 760)) : Infinity;
  const width = Math.min(room, (tall * w) / h);
  box.style.width = `${width}px`;
  box.style.height = `${(width * h) / w}px`;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const pixelW = Math.max(1, Math.round(Math.min(width * ratio, 1800)));
  for (const c of [$('sheet'), $('tray')]) {
    if (c.width !== pixelW) {
      c.width = pixelW;
      c.height = Math.round((pixelW * h) / w);
    } else {
      c.height = Math.round((pixelW * h) / w);
    }
  }
}

let frameQueued = false;
function queueRender() {
  if (frameQueued) return;
  frameQueued = true;
  requestAnimationFrame(() => {
    frameQueued = false;
    render();
  });
}

function render() {
  const { w, h } = SHEETS[state.sheet];
  if (drag && drag.op && drag.op.t !== 'stylus') {
    const base = shapesAt(view);
    useSheet(state.sheet, limitFor(base) * LIVE_LOOSENESS);
    liveShapes = applyOp(base, drag.op);
  }
  const settled = !liveShapes;
  paint($('sheet'), liveShapes || shapesAt(view), w, h, settled);
  $('empty').hidden = !settled || view > 0;
  drawGuide();
  if (settled) queueMocks();
}

/* ---------- Tool guides on the overlay ---------- */

function guideStroke(ctx, scale, draw) {
  for (const [colour, width] of [['rgba(10,18,16,.75)', 4], ['#ffffff', 1.8]]) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width / scale;
    ctx.beginPath();
    draw();
    ctx.stroke();
  }
}

function drawComb(ctx, scale, x, y, op) {
  const a = (op.angle * Math.PI) / 180;
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  const reach = Math.ceil(1500 / op.space);
  guideStroke(ctx, scale, () => {
    ctx.moveTo(x - nx * 1500, y - ny * 1500);
    ctx.lineTo(x + nx * 1500, y + ny * 1500);
    for (let k = -reach; k <= reach; k++) {
      const tx = x + nx * k * op.space;
      const ty = y + ny * k * op.space;
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx + Math.cos(a) * 14, ty + Math.sin(a) * 14);
    }
  });
}

function drawGuide(sweep) {
  const canvas = $('tray');
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const scale = canvas.width / SHEETS[state.sheet].w;
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
  const cssScale = scale / Math.min(window.devicePixelRatio || 1, 2);
  if (sweep) {
    drawComb(ctx, cssScale, sweep.x, sweep.y, sweep.op);
    return;
  }
  if (replayId || !hover) return;
  const op = (drag && drag.op) || { ...settings[tool] };
  const at = drag && tool !== 'stylus' ? drag.start : hover;
  const circle = (x, y, r) => { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); };
  if (tool === 'comb') drawComb(ctx, cssScale, drag ? hover.x : at.x, drag ? hover.y : at.y, op);
  else if (tool === 'drop' || tool === 'swirl') guideStroke(ctx, cssScale, () => circle(at.x, at.y, op.r));
  else if (tool === 'stylus') guideStroke(ctx, cssScale, () => circle(at.x, at.y, op.tip / 2));
  else if (tool === 'sprinkle') guideStroke(ctx, cssScale, () => circle(at.x, at.y, op.size));
  else {
    const a = (op.angle * Math.PI) / 180;
    guideStroke(ctx, cssScale, () => {
      for (let n = -op.space / 2; n <= op.space / 2; n += op.space / 40) {
        const shift = op.pull * Math.sin((n / op.space) * Math.PI * 2);
        const px = at.x - Math.sin(a) * n + Math.cos(a) * shift;
        const py = at.y + Math.cos(a) * n + Math.sin(a) * shift;
        if (n === -op.space / 2) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
    });
  }
}

/* ---------- Previews on real objects ---------- */

let mockTimer = 0;
function queueMocks() {
  clearTimeout(mockTimer);
  mockTimer = setTimeout(drawMocks, 60);
}

function coverImage(ctx, x, y, w, h, zoom = 1) {
  const src = $('sheet');
  const fit = Math.min(src.width / w, src.height / h) / zoom;
  const sw = w * fit;
  const sh = h * fit;
  ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, x, y, w, h);
}

function bench(id) {
  const ctx = $(id).getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#b4c0bc';
  ctx.fillRect(0, 0, 760, 560);
  return ctx;
}

function withShadow(ctx, blur, dy, draw) {
  ctx.save();
  ctx.shadowColor = 'rgba(16,28,25,.45)';
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = dy;
  draw();
  ctx.restore();
}

function drawMocks() {
  const dark = [...state.inks].sort((a, b) => luminance(a) - luminance(b))[0];
  drawBook(bench('mockBook'), dark);
  drawEnvelope(bench('mockEnvelope'));
  drawPhone(bench('mockPhone'));
}

function drawBook(ctx, dark) {
  ctx.translate(380, 282);
  ctx.rotate(-0.06);
  ctx.translate(-165, -235);
  withShadow(ctx, 34, 18, () => { ctx.fillStyle = '#e9e2d0'; ctx.fillRect(8, 8, 332, 468); });
  ctx.strokeStyle = 'rgba(90,80,60,.35)';
  for (let i = 0; i < 4; i++) ctx.strokeRect(8, 8, 326 + i * 2, 462 + i * 2);
  coverImage(ctx, 0, 0, 330, 466, 1.1);
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, 84, 466);
  const round = ctx.createLinearGradient(0, 0, 100, 0);
  round.addColorStop(0, 'rgba(0,0,0,.42)');
  round.addColorStop(0.14, 'rgba(255,255,255,.2)');
  round.addColorStop(0.3, 'rgba(0,0,0,.28)');
  round.addColorStop(0.36, 'rgba(255,255,255,.08)');
  round.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = round;
  ctx.fillRect(0, 0, 100, 466);
  withShadow(ctx, 3, 1, () => { ctx.fillStyle = '#f7f2e6'; ctx.fillRect(140, 92, 140, 78); });
  ctx.strokeStyle = dark;
  ctx.strokeRect(146.5, 98.5, 127, 65);
  ctx.fillStyle = '#1b211f';
  ctx.textAlign = 'center';
  ctx.font = '600 24px Optima, Candara, "Gill Sans", "Noto Sans", sans-serif';
  ctx.fillText('Notes', 210, 139);
}

function drawEnvelope(ctx) {
  ctx.translate(380, 300);
  ctx.rotate(0.04);
  const flap = (inset, top) => {
    ctx.beginPath();
    ctx.moveTo(-230 + inset, -30);
    ctx.lineTo(-24, top);
    ctx.quadraticCurveTo(0, top - 14, 24, top);
    ctx.lineTo(230 - inset, -30);
    ctx.closePath();
  };
  withShadow(ctx, 26, 14, () => { ctx.fillStyle = '#f4efe3'; flap(0, -226); ctx.fill(); ctx.fillRect(-230, -32, 460, 250); });
  ctx.save();
  flap(22, -206);
  ctx.clip();
  coverImage(ctx, -230, -226, 460, 290, 1.3);
  ctx.restore();
  ctx.fillStyle = '#f9f6ee';
  ctx.beginPath();
  ctx.moveTo(-230, -32); ctx.lineTo(-10, 104); ctx.quadraticCurveTo(0, 110, 10, 104);
  ctx.lineTo(230, -32); ctx.lineTo(230, 218); ctx.lineTo(-230, 218); ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-230, -32); ctx.lineTo(0, 110); ctx.lineTo(230, -32); ctx.closePath();
  ctx.clip();
  coverImage(ctx, -230, -62, 460, 290, 1.3);
  const shade = ctx.createLinearGradient(0, -32, 0, 30);
  shade.addColorStop(0, 'rgba(0,0,0,.34)');
  shade.addColorStop(1, 'rgba(0,0,0,.06)');
  ctx.fillStyle = shade;
  ctx.fillRect(-230, -32, 460, 150);
  ctx.restore();
  ctx.strokeStyle = 'rgba(80,72,55,.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-230, 218); ctx.lineTo(-34, 89);
  ctx.moveTo(230, 218); ctx.lineTo(34, 89);
  ctx.stroke();
}

function drawPhone(ctx) {
  withShadow(ctx, 34, 18, () => {
    ctx.fillStyle = '#121816';
    ctx.beginPath(); ctx.roundRect(256, 24, 248, 512, 40); ctx.fill();
  });
  ctx.save();
  ctx.beginPath(); ctx.roundRect(265, 33, 230, 494, 32); ctx.clip();
  coverImage(ctx, 265, 33, 230, 494, 1);
  const veil = ctx.createLinearGradient(0, 33, 0, 240);
  veil.addColorStop(0, 'rgba(8,14,12,.72)');
  veil.addColorStop(1, 'rgba(8,14,12,0)');
  ctx.fillStyle = veil;
  ctx.fillRect(265, 33, 230, 210);
  ctx.restore();
  ctx.fillStyle = '#121816';
  ctx.beginPath(); ctx.roundRect(345, 43, 70, 18, 9); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '600 58px Optima, Candara, "Gill Sans", "Noto Sans", sans-serif';
  ctx.fillText('10:24', 380, 136);
}

/* ---------- Recipe and steps ---------- */

function addStep(op) {
  if (state.ops.length >= MAX_STEPS) {
    toast(`A recipe holds ${MAX_STEPS} steps. Delete one to add another.`);
    return;
  }
  const at = view;
  view = at + 1;
  editing = -1;
  commit({ ops: [...state.ops.slice(0, at), op, ...state.ops.slice(at)] });
  refreshAll();
}

function deleteStep(index) {
  stopReplay();
  const shown = view;
  editing = -1;
  commit({ ops: state.ops.filter((_, i) => i !== index) });
  view = shown > index ? shown - 1 : shown;
  refreshAll();
  const next = $('recipe').querySelectorAll('.step')[Math.min(index, state.ops.length - 1)];
  (next || $('toolGrid').firstChild).focus();
}

function selectStep(index) {
  stopReplay();
  editing = editing === index ? -1 : index;
  if (editing >= 0) {
    const { t, x, y, seed, pts, ...rest } = state.ops[index];
    tool = t;
    settings = { ...settings, [t]: { ...settings[t], ...rest } };
    view = state.ops.length;
  }
  refreshAll();
}

function changeSetting(key, value) {
  settings = { ...settings, [tool]: { ...settings[tool], [key]: value } };
  if (editing >= 0) {
    const index = editing;
    commit({ ops: state.ops.map((op, i) => (i === index ? { ...op, [key]: value } : op)) }, `edit-${index}-${key}`);
    renderRecipe();
    renderButtons();
    queueRender();
  } else {
    drawGuide();
  }
}

function makeOp(x, y) {
  const base = { t: tool, ...settings[tool] };
  if (tool === 'sprinkle') return { ...base, seed: newSeed() };
  if (tool === 'stylus') return { ...base, pts: sCurve(-360, -160, 720, 320) };
  return { ...base, x: round1(x), y: round1(y) };
}

/* ---------- Interface rendering ---------- */

function pressButton(label, pressed, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('aria-pressed', String(pressed));
  if (label) b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function renderTools() {
  const grid = $('toolGrid');
  if (!grid.childElementCount) {
    for (const [id, spec] of Object.entries(TOOLS)) {
      const b = pressButton('', false, () => { stopReplay(); tool = id; editing = -1; refreshAll(); });
      b.dataset.tool = id;
      b.innerHTML = `<svg viewBox="0 0 26 26" aria-hidden="true">${spec.icon}</svg>${spec.label}`;
      grid.append(b);
    }
  }
  for (const b of grid.children) b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
  const spec = TOOLS[tool];
  const isEdit = editing >= 0;
  $('toolsHead').textContent = isEdit ? `Editing step ${editing + 1}: ${spec.label}` : 'Tools';
  $('toolHint').textContent = isEdit ? 'Move a slider to rework this step in the finished sheet.' : spec.hint;
  $('applyTool').textContent = isEdit ? 'Done' : spec.action;
  $('fields').replaceChildren(
    ...(spec.inks ? [inkField(spec)] : []),
    ...spec.fields.map(rangeField),
    ...(spec.check ? [checkField(...spec.check)] : []),
  );
}

function rangeField(f) {
  const wrap = document.createElement('div');
  wrap.className = 'field';
  const value = settings[tool][f.key];
  wrap.innerHTML = `<label for="f-${f.key}">${f.label}<output for="f-${f.key}">${value}${f.unit}</output></label>
    <input type="range" id="f-${f.key}" min="${f.min}" max="${f.max}" step="1" value="${value}">`;
  const input = wrap.querySelector('input');
  input.addEventListener('input', () => {
    stopReplay();
    wrap.querySelector('output').textContent = `${input.value}${f.unit}`;
    changeSetting(f.key, Number(input.value));
  });
  return wrap;
}

function checkField(key, label) {
  const wrap = document.createElement('div');
  wrap.className = 'field check';
  wrap.innerHTML = `<label><input type="checkbox" ${settings[tool][key] ? 'checked' : ''}>${label}</label>`;
  wrap.querySelector('input').addEventListener('change', (e) => { stopReplay(); changeSetting(key, e.target.checked ? 1 : 0); });
  return wrap;
}

function inkField(spec) {
  const wrap = document.createElement('div');
  wrap.className = 'field';
  const chips = document.createElement('div');
  chips.className = 'chips';
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Ink');
  for (const ink of spec.inks) {
    const name = ink === ALL_INKS ? 'All' : ink === CLEAR_WATER ? 'Water' : '';
    const b = pressButton(name, settings[tool].ink === ink, () => {
      stopReplay();
      changeSetting('ink', ink);
      for (const other of chips.children) other.setAttribute('aria-pressed', String(other === b));
    });
    if (name) b.className = 'word';
    else {
      b.style.background = state.inks[ink];
      b.setAttribute('aria-label', `Ink ${ink + 1}`);
    }
    chips.append(b);
  }
  wrap.append(chips);
  return wrap;
}

function renderRecipe() {
  const items = state.ops.map((op, i) => {
    const li = document.createElement('li');
    if (i >= view) li.className = 'later';
    const step = pressButton('', editing === i, () => {
      selectStep(i);
      $('recipe').querySelectorAll('.step')[i].focus();
    });
    step.className = 'step';
    step.innerHTML = `<b>${i + 1}. ${TOOLS[op.t].label}</b> <span>${TOOLS[op.t].text(op)}</span>`;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'del';
    del.textContent = '×';
    del.setAttribute('aria-label', `Delete step ${i + 1}, ${TOOLS[op.t].label}`);
    del.addEventListener('click', () => deleteStep(i));
    li.append(step, del);
    return li;
  });
  const list = $('recipe');
  const top = list.scrollTop;
  list.replaceChildren(...items);
  list.scrollTop = top;
}

function renderInks() {
  const box = $('inks');
  if (!box.childElementCount) {
    for (let i = 0; i <= INK_COUNT; i++) {
      const isBath = i === INK_COUNT;
      const label = document.createElement('label');
      label.innerHTML = `<input type="color">${isBath ? 'Bath' : i + 1}`;
      const input = label.firstChild;
      input.setAttribute('aria-label', isBath ? 'Bath colour' : `Ink ${i + 1} colour`);
      input.addEventListener('input', () => {
        const colour = input.value;
        commit(isBath ? { bath: colour } : { inks: state.inks.map((c, k) => (k === i ? colour : c)) }, `ink-${i}`);
        refreshColours();
      });
      box.append(label);
    }
  }
  [...box.querySelectorAll('input')].forEach((input, i) => {
    input.value = i === INK_COUNT ? state.bath : state.inks[i];
  });
  const match = INK_SETS.findIndex((s) => s.bath === state.bath && s.inks.every((c, i) => c === state.inks[i]));
  $('inkSet').value = String(match);
}

function renderButtons() {
  const total = state.ops.length;
  $('undo').disabled = !past.length;
  $('redo').disabled = !future.length;
  $('replay').disabled = !total;
  $('replay').textContent = replayId ? 'Stop' : 'Replay';
  $('clear').disabled = !total;
  $('reshuffle').disabled = !state.ops.some((o) => o.t === 'sprinkle');
  const scrub = $('scrub');
  scrub.max = String(Math.max(1, total));
  scrub.value = String(view);
  scrub.disabled = !total;
  $('scrubOut').textContent = `${view} of ${total}`;
  $('sheetPick').value = state.sheet;
}

function refreshColours() {
  renderInks();
  renderButtons();
  if (TOOLS[tool].inks) renderTools();
  queueRender();
  paintThumbs();
}

function refreshAll() {
  renderTools();
  renderRecipe();
  fitTray();
  refreshColours();
}

/* ---------- Pattern thumbnails ---------- */

const thumbs = PATTERNS.map(() => null);
let thumbTimer = 0;

function buildPatterns() {
  PATTERNS.forEach((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    const c = document.createElement('canvas');
    c.width = 240;
    c.height = 160;
    b.append(c, p.name);
    b.addEventListener('click', () => {
      stopReplay();
      const ops = p.ops(newSeed());
      view = ops.length;
      editing = -1;
      commit({ ops });
      view = ops.length;
      refreshAll();
    });
    $('patterns').append(b);
  });
  const next = (i) => {
    if (i >= PATTERNS.length) return;
    useSheet('landscape', THUMB_EDGE_LIMIT);
    thumbs[i] = PATTERNS[i].ops(4821).reduce((acc, op) => applyOp(acc, op), []);
    paintThumb(i);
    setTimeout(next, 15, i + 1);
  };
  setTimeout(next, 30, 0);
}

function paintThumb(i) {
  if (thumbs[i]) paint($('patterns').children[i].firstChild, thumbs[i], 720, 480, false);
}

function paintThumbs() {
  clearTimeout(thumbTimer);
  thumbTimer = setTimeout(() => PATTERNS.forEach((_, i) => paintThumb(i)), 80);
}

/* ---------- Replay ---------- */

const replayLength = (op) => {
  if (op.t === 'sprinkle') return 600 + op.n * 10;
  if (op.t === 'comb') return op.back ? 2200 : 1300;
  return op.t === 'drop' ? 300 + op.rings * 70 : 1300;
};

function stopReplay() {
  if (!replayId) return;
  clearTimeout(replayId);
  cancelAnimationFrame(replayId);
  replayId = 0;
  liveShapes = null;
  view = state.ops.length;
  renderButtons();
  queueRender();
}

function sweepGuide(op, amount) {
  if (op.t !== 'comb') return { none: true };
  const second = op.back && amount > 0.5;
  const local = op.back ? (second ? amount * 2 - 1 : amount * 2) : amount;
  const front = travel(local, 150);
  if (front === Infinity) return { none: true };
  const a = (op.angle * Math.PI) / 180;
  const dir = second ? -1 : 1;
  const base = (second ? op.space / 2 : 0) + (-op.x * Math.sin(a) + op.y * Math.cos(a));
  return {
    x: Math.cos(a) * front * dir - Math.sin(a) * base,
    y: Math.sin(a) * front * dir + Math.cos(a) * base,
    op: second ? { ...op, angle: op.angle + 180 } : op,
  };
}

function startReplay() {
  const { ops } = state;
  shapesAt(ops.length);
  editing = -1;
  renderTools();
  if (reducedMotion()) {
    const show = (i) => {
      view = i;
      liveShapes = null;
      if (i >= ops.length) { replayId = 0; renderButtons(); renderRecipe(); render(); return; }
      replayId = setTimeout(show, 900, i + 1);
      renderButtons();
      renderRecipe();
      render();
    };
    show(0);
    return;
  }
  const { w, h } = SHEETS[state.sheet];
  let index = 0;
  let began = 0;
  const tick = (now) => {
    if (!began) {
      began = now;
      view = index;
      renderButtons();
      renderRecipe();
    }
    const op = ops[index];
    const amount = Math.min(1, (now - began) / replayLength(op));
    const eased = op.t === 'sprinkle' || op.t === 'stylus' || op.t === 'comb' ? amount : ease(amount);
    useSheet(state.sheet, limitFor(cache.snaps[index]) * LIVE_LOOSENESS);
    liveShapes = amount >= 1 ? cache.snaps[index + 1] : applyOp(cache.snaps[index], op, eased);
    paint($('sheet'), liveShapes, w, h, false);
    $('empty').hidden = true;
    const sweep = sweepGuide(op, amount);
    if (sweep.none) drawGuide(); else drawGuide(sweep);
    if (amount >= 1) { index += 1; began = 0; }
    if (index >= ops.length) { stopReplay(); renderRecipe(); return; }
    replayId = requestAnimationFrame(tick);
  };
  replayId = requestAnimationFrame(tick);
}

/* ---------- Export ---------- */

/* Douglas-Peucker on one open run of points, marking the points to keep. */
function markRun(pts, keep, from, to, tolerance) {
  const stack = [[from, to]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const ax = pts[a * 2];
    const ay = pts[a * 2 + 1];
    const dx = pts[b * 2] - ax;
    const dy = pts[b * 2 + 1] - ay;
    const len = Math.hypot(dx, dy);
    let worst = tolerance;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i * 2] - ax;
      const py = pts[i * 2 + 1] - ay;
      const d = len > 1e-6 ? Math.abs(px * dy - py * dx) / len : Math.hypot(px, py);
      if (d > worst) { worst = d; at = i; }
    }
    if (at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
}

function shapePath(pts) {
  const n = pts.length / 2;
  const keep = new Uint8Array(n);
  const half = n >> 1;
  keep[0] = 1; keep[half] = 1; keep[n - 1] = 1;
  markRun(pts, keep, 0, half, SVG_TOLERANCE);
  markRun(pts, keep, half, n - 1, SVG_TOLERANCE);
  let x = Math.round(pts[0] * 10);
  let y = Math.round(pts[1] * 10);
  const parts = [`M${x} ${y}l`];
  for (let i = 1; i < n; i++) {
    if (!keep[i]) continue;
    const nx = Math.round(pts[i * 2] * 10);
    const ny = Math.round(pts[i * 2 + 1] * 10);
    if (nx === x && ny === y) continue;
    parts.push(`${nx - x} ${ny - y} `);
    x = nx;
    y = ny;
  }
  return `${parts.join('').trim()}z`;
}

function buildSvg() {
  const { w, h } = SHEETS[state.sheet];
  const paths = shapesAt(view)
    .filter((s) => s.x0 < w / 2 && s.x1 > -w / 2 && s.y0 < h / 2 && s.y1 > -h / 2)
    .map((s) => `<path fill="${inkColour(s.ink, state)}" d="${shapePath(s.pts)}"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${-w * 5} ${-h * 5} ${w * 10} ${h * 10}">
<title>Marbled sheet made with Marblewake</title>
<rect x="${-w * 5}" y="${-h * 5}" width="${w * 10}" height="${h * 10}" fill="${state.bath}"/>
<g>
${paths.join('\n')}
</g>
</svg>`;
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  const kb = blob.size / 1024;
  toast(`Saved ${name} (${kb > 1000 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`})`);
}

function savePng() {
  stopReplay();
  const { w, h } = SHEETS[state.sheet];
  const scale = Number($('pngSize').value) / Math.max(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  paint(canvas, shapesAt(view), w, h, true);
  canvas.toBlob((blob) => {
    if (blob) download(blob, `marblewake-${canvas.width}x${canvas.height}.png`);
    else toast('This browser could not make a PNG that large. Try a smaller size.');
  }, 'image/png');
}

async function copyLink() {
  const url = `${location.href.split('#')[0]}#s=${encodeState(state)}`;
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copied. It holds the whole recipe.');
  } catch (err) {
    console.warn('Clipboard unavailable:', err);
    history.replaceState(null, '', url);
    toast('Copying is blocked here, so the link is in the address bar.');
  }
}

let toastTimer = 0;
function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 3600);
}

/* ---------- Pointer and keyboard on the tray ---------- */

function trayPoint(e) {
  const r = $('tray').getBoundingClientRect();
  const { w, h } = SHEETS[state.sheet];
  return { x: ((e.clientX - r.left) / r.width - 0.5) * w, y: ((e.clientY - r.top) / r.height - 0.5) * h };
}

function beginStroke(p) {
  liveShapes = shapesAt(view);
  return { start: p, op: { t: 'stylus', ...settings.stylus, pts: [round1(p.x), round1(p.y)] } };
}

function extendStroke(p) {
  const { pts, tip } = drag.op;
  const x = round1(p.x);
  const y = round1(p.y);
  const lx = pts[pts.length - 2];
  const ly = pts[pts.length - 1];
  if (Math.hypot(x - lx, y - ly) < 5 || pts.length >= MAX_STYLUS_POINTS * 2) return;
  useSheet(state.sheet, limitFor(liveShapes));
  liveShapes = strokeSegment(liveShapes, tip, lx, ly, x, y);
  drag = { ...drag, op: { ...drag.op, pts: [...pts, x, y] } };
}

function dragOp(start, p) {
  const dist = Math.hypot(p.x - start.x, p.y - start.y);
  const base = makeOp(start.x, start.y);
  if (dist < 8) return null;
  const limit = (key) => TOOLS[tool].fields.find((f) => f.key === key);
  const fit = (key, v) => Math.round(clamp(v, limit(key).min, limit(key).max));
  if (tool === 'drop' || tool === 'swirl') return { ...base, r: fit('r', dist) };
  const angle = (Math.round((Math.atan2(p.y - start.y, p.x - start.x) * 180) / Math.PI) + 360) % 360;
  return { ...base, angle, pull: fit('pull', dist) };
}

function endDrag(cancelled) {
  const done = drag;
  drag = null;
  liveShapes = null;
  if (cancelled || !done) { queueRender(); return; }
  if (tool === 'stylus') {
    if (done.op.pts.length >= 4) addStep(done.op); else queueRender();
    return;
  }
  const op = done.op || makeOp(done.start.x, done.start.y);
  const { t, x, y, seed, ...rest } = op;
  settings = { ...settings, [tool]: rest };
  addStep(op);
}

function bindTray() {
  const tray = $('tray');
  tray.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || drag) return;
    stopReplay();
    tray.setPointerCapture(e.pointerId);
    hover = trayPoint(e);
    if (editing >= 0) { editing = -1; renderTools(); renderRecipe(); }
    drag = tool === 'stylus' ? beginStroke(hover) : { start: hover, op: null };
    drag = { ...drag, pointer: e.pointerId };
    queueRender();
  });
  tray.addEventListener('pointermove', (e) => {
    if (drag && drag.pointer !== e.pointerId) return;
    hover = trayPoint(e);
    if (!drag) { drawGuide(); return; }
    if (tool === 'stylus') {
      const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      (events.length ? events : [e]).forEach((ev) => extendStroke(trayPoint(ev)));
    } else if (tool !== 'sprinkle') {
      drag = { ...drag, op: dragOp(drag.start, hover) };
      if (!drag.op) liveShapes = null;
    }
    queueRender();
  });
  tray.addEventListener('pointerup', (e) => { if (drag && drag.pointer === e.pointerId) endDrag(false); });
  tray.addEventListener('pointercancel', (e) => { if (drag && drag.pointer === e.pointerId) endDrag(true); });
  tray.addEventListener('pointerleave', () => { if (!drag) { hover = null; drawGuide(); } });
  tray.addEventListener('focus', () => {
    if (tray.matches(':focus-visible')) { hover = { x: keyPos.x, y: keyPos.y }; drawGuide(); }
  });
  tray.addEventListener('blur', () => {
    if (keyPos.penDown) { keyPos = { ...keyPos, penDown: false }; endDrag(false); }
    hover = null;
    drawGuide();
  });
  tray.addEventListener('keydown', onTrayKey);
}

function onTrayKey(e) {
  const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const { w, h } = SHEETS[state.sheet];
  if (moves[e.key] && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    const step = e.shiftKey ? 60 : 15;
    keyPos = {
      ...keyPos,
      x: clamp(keyPos.x + moves[e.key][0] * step, -w / 2, w / 2),
      y: clamp(keyPos.y + moves[e.key][1] * step, -h / 2, h / 2),
    };
    hover = { x: keyPos.x, y: keyPos.y };
    if (keyPos.penDown && drag) { extendStroke(hover); queueRender(); } else drawGuide();
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    if (e.repeat) return;
    stopReplay();
    hover = { x: keyPos.x, y: keyPos.y };
    if (tool !== 'stylus') { addStep(makeOp(keyPos.x, keyPos.y)); return; }
    if (keyPos.penDown) {
      keyPos = { ...keyPos, penDown: false };
      endDrag(false);
    } else {
      keyPos = { ...keyPos, penDown: true };
      drag = { ...beginStroke(hover), pointer: -1 };
      toast('Stylus down. Move with the arrow keys, then press Enter to lift it.');
    }
  } else if (e.key === 'Escape' && drag) {
    keyPos = { ...keyPos, penDown: false };
    endDrag(true);
  }
}

/* ---------- Start ---------- */

function bindControls() {
  $('undo').addEventListener('click', () => { stopReplay(); travelHistory(past, future); });
  $('redo').addEventListener('click', () => { stopReplay(); travelHistory(future, past); });
  $('copyLink').addEventListener('click', copyLink);
  $('savePng').addEventListener('click', savePng);
  $('saveSvg').addEventListener('click', () => {
    stopReplay();
    download(new Blob([buildSvg()], { type: 'image/svg+xml' }), 'marblewake.svg');
  });
  $('applyTool').addEventListener('click', () => {
    stopReplay();
    if (editing >= 0) { editing = -1; refreshAll(); return; }
    addStep(makeOp(0, 0));
  });
  $('replay').addEventListener('click', () => {
    if (replayId) { stopReplay(); renderRecipe(); } else startReplay();
  });
  $('scrub').addEventListener('input', (e) => {
    const target = Number(e.target.value);
    stopReplay();
    view = Math.min(target, state.ops.length);
    editing = -1;
    renderTools();
    renderRecipe();
    renderButtons();
    queueRender();
  });
  $('sheetPick').addEventListener('change', (e) => { stopReplay(); commit({ sheet: e.target.value }); refreshAll(); });
  $('inkSet').addEventListener('change', (e) => {
    const set = INK_SETS[Number(e.target.value)];
    if (!set) return;
    commit({ bath: set.bath, inks: [...set.inks] });
    refreshColours();
  });
  $('clear').addEventListener('click', () => {
    stopReplay();
    editing = -1;
    commit({ ops: [] });
    refreshAll();
    toast('Tray cleared. Undo brings it back.');
  });
  $('reshuffle').addEventListener('click', () => {
    stopReplay();
    commit({ ops: state.ops.map((op) => (op.t === 'sprinkle' ? { ...op, seed: newSeed() } : op)) });
    refreshAll();
  });
  document.addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || drag) return;
    e.preventDefault();
    stopReplay();
    if (e.shiftKey) travelHistory(future, past); else travelHistory(past, future);
  });
  window.addEventListener('resize', () => { fitTray(); queueRender(); });
}

function fillSelects() {
  const add = (id, value, label, hidden) => {
    const o = new Option(label, value);
    o.hidden = Boolean(hidden);
    $(id).append(o);
  };
  Object.entries(SHEETS).forEach(([k, s]) => add('sheetPick', k, s.label));
  PNG_LONG_EDGES.forEach((px) => add('pngSize', String(px), `${px} px`));
  $('pngSize').value = '2400';
  add('inkSet', '-1', 'Custom', true);
  INK_SETS.forEach((s, i) => add('inkSet', String(i), s.name));
}

function start() {
  state = loadInitial();
  view = state.ops.length;
  fillSelects();
  buildPatterns();
  bindControls();
  bindTray();
  renderTools();
  renderRecipe();
  renderInks();
  renderButtons();
  fitTray();
  render();
}

start();
