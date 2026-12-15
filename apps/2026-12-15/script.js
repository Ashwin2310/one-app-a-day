'use strict';

/* ---------- Constants ---------- */
const TAU = Math.PI * 2;
const LIMITS = {pieces: [20, 160], seeds: [3, 240], width: [10, 200], minMm: [3, 40], time: [7, 18]};
const MIN_ANGLE = 28;          // degrees; sharper corners tend to snap
const MIN_GAP = 0.012;         // closest two seeds may sit, in window widths
const CORNER_MERGE = 0.005;    // vertices closer than this count as one corner
const HISTORY_MAX = 80;
const STORE_KEY = 'quarrylight.v1';
const JOINTS = {
  lead: {label: 'lead came', gapMm: 2, drawn: 6},
  foil: {label: 'copper foil seam', gapMm: 0.8, drawn: 3.6},
};
const ROOT3_2 = Math.sqrt(3) / 2;

// Glass order matters: 0 pale light, 1 warm light, 2 warm, 3 hot, 4 cool light, 5 cool, 6 deep, 7 accent.
const PALETTES = {
  chartres: {label: 'Chartres', glass: ['#ffe9a8', '#f7b52c', '#e8702a', '#c31f2e', '#6fb4e8', '#1f5fd0', '#1b2f8f', '#2f9a68']},
  harbour: {label: 'Harbour', glass: ['#fff1cf', '#ffc766', '#f08a5d', '#d2474b', '#8fe0d8', '#1ea0a8', '#0f4f7c', '#3c74d6']},
  orchard: {label: 'Orchard', glass: ['#fdf3b4', '#e9c63a', '#e58f2a', '#b8402a', '#b9dc7a', '#4fa64a', '#1d6a48', '#7c3f8c']},
  vespers: {label: 'Vespers', glass: ['#ffe0d2', '#ffab8f', '#f0648a', '#c22a78', '#b7a5f2', '#7248d0', '#37248f', '#2c8fc9']},
  winter: {label: 'Winter', glass: ['#f7fbff', '#d8ecf5', '#f2cf8a', '#d8604e', '#a9d6ee', '#5f9fd0', '#2f5c94', '#7fb8a4']},
};
const GLASS_NAMES = ['Pale', 'Light warm', 'Warm', 'Hot', 'Light cool', 'Cool', 'Deep', 'Accent'];

/* ---------- Small helpers ---------- */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const $ = (id) => document.getElementById(id);

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (n) => makeRng(Math.imul(n + 1, 2654435761))();

/* ---------- Window frames (x centred on 0, y down from the top, width 1) ---------- */
function arc(cx, cy, r, from, to, steps) {
  return Array.from({length: steps + 1}, (_, i) => {
    const a = lerp(from, to, i / steps);
    return {x: cx + r * Math.cos(a), y: cy + r * Math.sin(a)};
  });
}
const SHAPES = {
  round: {label: 'Round', height: 1, focus: 0.5, frame: arc(0, 0.5, 0.5, 0, TAU, 96).slice(0, -1)},
  lancet: {
    label: 'Lancet', height: 1.55, focus: 0.74,
    frame: [...arc(0.5, ROOT3_2, 1, Math.PI, Math.PI * 4 / 3, 28), ...arc(-0.5, ROOT3_2, 1, Math.PI * 5 / 3, TAU, 28).slice(1),
      {x: 0.5, y: 1.55}, {x: -0.5, y: 1.55}],
  },
  arch: {
    label: 'Arch', height: 1.4, focus: 0.6,
    frame: [...arc(0, 0.5, 0.5, Math.PI, TAU, 48), {x: 0.5, y: 1.4}, {x: -0.5, y: 1.4}],
  },
  panel: {
    label: 'Panel', height: 1.3, focus: 0.65,
    frame: [{x: -0.5, y: 0}, {x: 0.5, y: 0}, {x: 0.5, y: 1.3}, {x: -0.5, y: 1.3}],
  },
};

/* ---------- Geometry ---------- */
function clipHalfPlane(poly, nx, ny, c) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = nx * a.x + ny * a.y - c;
    const db = nx * b.x + ny * b.y - c;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      out.push({x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t)});
    }
  }
  return out;
}

function voronoiCell(seeds, i, frame) {
  const s = seeds[i];
  const others = seeds.map((p, j) => ({p, j, d: dist2(p, s)})).filter((o) => o.j !== i).sort((a, b) => a.d - b.d);
  let cell = frame;
  let reach = Infinity;
  for (const {p, d} of others) {
    if (d > 4 * reach || cell.length < 3) break;
    cell = clipHalfPlane(cell, p.x - s.x, p.y - s.y, (p.x ** 2 + p.y ** 2 - s.x ** 2 - s.y ** 2) / 2);
    reach = cell.reduce((m, v) => Math.max(m, dist2(v, s)), 0);
  }
  return cell;
}
const voronoi = (seeds, frame) => seeds.map((_, i) => voronoiCell(seeds, i, frame));

function polyArea(poly) {
  return Math.abs(poly.reduce((sum, a, i) => {
    const b = poly[(i + 1) % poly.length];
    return sum + a.x * b.y - b.x * a.y;
  }, 0)) / 2;
}
function centroid(poly) {
  let a = 0, x = 0, y = 0;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const k = p.x * q.y - q.x * p.y;
    a += k; x += (p.x + q.x) * k; y += (p.y + q.y) * k;
  });
  return Math.abs(a) < 1e-12 ? poly[0] : {x: x / (3 * a), y: y / (3 * a)};
}
const perimeter = (poly) => poly.reduce((s, a, i) => s + Math.sqrt(dist2(a, poly[(i + 1) % poly.length])), 0);

function simplify(poly, tol) {
  const out = poly.filter((p, i) => dist2(p, poly[(i + poly.length - 1) % poly.length]) > tol * tol);
  return out.length >= 3 ? out : poly;
}
// Narrowest span of a convex polygon: one side of the tightest strip always lies on an edge.
function narrowest(poly) {
  let best = Infinity;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-9) return;
    const span = poly.reduce((m, p) => Math.max(m, Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / len), 0);
    best = Math.min(best, span);
  });
  return best === Infinity ? 0 : best;
}
function sharpest(poly) {
  return poly.reduce((best, p, i) => {
    const a = poly[(i + poly.length - 1) % poly.length];
    const b = poly[(i + 1) % poly.length];
    const cross = (a.x - p.x) * (b.y - p.y) - (a.y - p.y) * (b.x - p.x);
    const dot = (a.x - p.x) * (b.x - p.x) + (a.y - p.y) * (b.y - p.y);
    return Math.min(best, Math.abs(Math.atan2(cross, dot)) * 180 / Math.PI);
  }, 180);
}
// Shrinks a convex polygon by moving every edge towards its middle.
function inset(poly, d) {
  const mid = centroid(poly);
  return poly.reduce((cut, a, i) => {
    const b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-9 || cut.length < 3) return cut;
    let nx = (b.y - a.y) / len, ny = -(b.x - a.x) / len;
    if (nx * (mid.x - a.x) + ny * (mid.y - a.y) > 0) { nx = -nx; ny = -ny; }
    return clipHalfPlane(cut, nx, ny, nx * a.x + ny * a.y - d);
  }, poly);
}
function inside(poly, p, margin = 0) {
  const mid = centroid(poly);
  return poly.every((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const side = (q) => ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) / len;
    return side(p) * Math.sign(side(mid)) >= margin;
  });
}
function holdInside(poly, p) {
  if (inside(poly, p, 0.006)) return p;
  const mid = centroid(poly);
  let lo = 0, hi = 1;
  for (let i = 0; i < 18; i++) {
    const t = (lo + hi) / 2;
    if (inside(poly, {x: lerp(mid.x, p.x, t), y: lerp(mid.y, p.y, t)}, 0.006)) lo = t; else hi = t;
  }
  return {x: lerp(mid.x, p.x, lo), y: lerp(mid.y, p.y, lo)};
}

/* ---------- Layouts: each returns seeds {x, y, g} ---------- */
const ROSE_RINGS = [[0, 0], [3, 1], [5, 6], [1, 4], [5, 3], [6, 2], [4, 5], [3, 6], [5, 1], [6, 5]];
const SKY_RINGS = [[1, 1], [1, 2], [2, 1], [2, 3], [3, 3], [5, 3], [5, 6], [6, 5], [6, 6]];

function roseSeeds({shape, step}) {
  const c = {x: 0, y: shape.focus};
  const gap = step * 1.06;
  const rings = Math.ceil(Math.hypot(0.5, shape.height) / gap);
  const ring = (k) => {
    const r = k * gap;
    const want = TAU * r / step;
    const n = [6, 12, 24, 48].reduce((best, v) => (Math.abs(Math.log(v / want)) < Math.abs(Math.log(best / want)) ? v : best));
    const turn = k % 2 ? 0 : 0.5;
    return Array.from({length: n}, (_, i) => {
      const a = (i + turn) / n * TAU - Math.PI / 2;
      return {x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a), g: ROSE_RINGS[k % ROSE_RINGS.length][i % 2]};
    });
  };
  return [{...c, g: 0}, ...Array.from({length: rings}, (_, k) => ring(k + 1)).flat()];
}

function sunriseSeeds({shape, step}) {
  const c = {x: 0, y: shape.height * 0.64};
  const rings = Math.ceil(Math.hypot(0.5, c.y) / step);
  const sky = Array.from({length: rings}, (_, j) => {
    const k = j + 1;
    const r = k * step;
    const n = Math.max(3, Math.round(Math.PI * r / (step * 1.02)) | 1);
    const tone = SKY_RINGS[Math.min(SKY_RINGS.length - 1, Math.round(k / rings * (SKY_RINGS.length - 1)))];
    return Array.from({length: n}, (_, i) => {
      const a = Math.PI + (i + 0.5) / n * Math.PI;
      return {x: r * Math.cos(a), y: c.y + r * Math.sin(a) - step * 0.1, g: tone[i % 2]};
    });
  }).flat();
  const rowGap = step * 0.74, colGap = step * 1.45;
  const rows = Math.ceil((shape.height - c.y) / rowGap);
  const sea = Array.from({length: rows}, (_, j) => Array.from({length: 2 * Math.ceil(0.5 / colGap) + 2}, (_, i) => {
    const x = (i - Math.ceil(0.5 / colGap) - (j % 2 ? 0.5 : 0)) * colGap;
    const glow = Math.abs(x) < colGap * 0.6;
    return {x, y: c.y + (j + 0.72) * rowGap, g: glow ? [1, 2, 0][j % 3] : [4, 5, 7, 6][(j + Math.round(Math.abs(x) / colGap)) % 4]};
  })).flat();
  return [{x: 0, y: c.y - step * 0.12, g: 0}, ...sky, ...sea];
}

function quarrySeeds({shape, step}) {
  const n = Math.ceil((shape.height + 1) / step) + 2;
  const d = step / Math.SQRT2;
  const out = [];
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      const p = {x: (i + j) * d, y: shape.focus + (i - j) * d};
      const border = !inside(shape.frame, p, step * 0.95);
      const motif = ((i % 3) + 3) % 3 === 0 && ((j % 3) + 3) % 3 === 0;
      const beside = ((i % 3) + 3) % 3 === 0 || ((j % 3) + 3) % 3 === 0;
      const g = border ? ((i + j) % 2 ? 5 : 6) : motif ? 3 : beside ? ((i + j) % 2 ? 1 : 2) : ((i + j) % 2 ? 0 : 4);
      out.push({...p, g});
    }
  }
  return out;
}

function scatter(shape, step, rng) {
  const pts = [];
  for (let tries = 0; tries < 9000; tries++) {
    const p = {x: rng() - 0.5, y: rng() * shape.height};
    if (inside(shape.frame, p, step * 0.25) && pts.every((q) => dist2(p, q) > (step * 0.78) ** 2)) pts.push(p);
  }
  return relaxSeeds(relaxSeeds(pts, shape.frame, 1), shape.frame, 1);
}

function riverSeeds({shape, step, rng}) {
  const H = shape.height;
  const phase = rng() * TAU;
  const sun = {x: lerp(-0.2, 0.2, rng()), y: H * 0.2};
  const skyline = (x) => H * (0.4 + 0.05 * Math.sin(x * 6 + phase));
  return scatter(shape, step, rng).map((p) => {
    const sunD = Math.sqrt(dist2(p, sun));
    const land = skyline(p.x);
    const depth = (p.y - land) / (H - land);
    const bank = 0.17 * Math.sin(depth * 7 + phase);
    const away = Math.abs(p.x - bank) / (0.055 + 0.16 * Math.max(0, depth));
    const pick = rng();
    if (depth < 0) return {...p, g: sunD < step * 0.75 ? 0 : sunD < step * 1.9 ? 1 : sunD < step * 3 ? 2 : pick < 0.5 ? 5 : 4};
    if (away < 1) return {...p, g: pick < 0.45 ? 4 : pick < 0.75 ? 5 : 0};
    return {...p, g: depth < 0.2 ? 6 : pick < 0.55 ? 7 : pick < 0.8 ? 6 : 1};
  });
}

function sunflowerSeeds({shape, step}) {
  const c = {x: 0, y: shape.focus};
  const reach = Math.hypot(0.5, Math.max(c.y, shape.height - c.y));
  const golden = Math.PI * (3 - Math.sqrt(5));
  const power = 0.6;
  // Solve for the scale that gives about area / step^2 seeds inside the frame's equivalent radius.
  const eq = Math.sqrt(polyArea(shape.frame) / Math.PI);
  const scale = eq / (polyArea(shape.frame) / (step * step)) ** power;
  const count = Math.ceil((reach / scale) ** (1 / power));
  return Array.from({length: count}, (_, k) => {
    const r = scale * (k + 0.4) ** power;
    const a = k * golden - Math.PI / 2;
    const band = r / reach;
    const arm = k % 8;
    const g = band < 0.16 ? (k % 3 ? 2 : 3) : band < 0.45 ? [1, 0, 1, 2, 1, 0, 2, 3][arm] : band < 0.68 ? [3, 2, 5, 3, 1, 5, 3, 6][arm] : [5, 6, 5, 4, 6, 5, 7, 6][arm];
    return {x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a), g};
  });
}

const LAYOUTS = {
  rose: {label: 'Rose', seeds: roseSeeds, mirror: true},
  sunrise: {label: 'Sunrise', seeds: sunriseSeeds, mirror: true},
  quarry: {label: 'Quarry', seeds: quarrySeeds, mirror: true},
  river: {label: 'River', seeds: riverSeeds, mirror: false},
  sunflower: {label: 'Sunflower', seeds: sunflowerSeeds, mirror: false},
};

function spaced(seeds, gap) {
  return seeds.reduce((kept, p) => (kept.every((q) => dist2(p, q) > gap * gap) ? [...kept, p] : kept), []);
}
function symmetrise(seeds, step) {
  const axis = seeds.filter((p) => Math.abs(p.x) < step * 0.3).map((p) => ({...p, x: 0}));
  const left = seeds.filter((p) => p.x <= -step * 0.3);
  return [...axis, ...left, ...left.map((p) => ({...p, x: -p.x}))];
}

/* ---------- Seed operations ---------- */
function relaxSeeds(seeds, frame, amount, only = null) {
  const cells = voronoi(seeds, frame);
  return seeds.map((s, i) => {
    if ((only && !only.has(i)) || cells[i].length < 3) return s;
    const c = centroid(cells[i]);
    return {...s, x: Math.abs(s.x) < 1e-9 && Math.abs(c.x) < 1e-6 ? 0 : lerp(s.x, c.x, amount), y: lerp(s.y, c.y, amount)};
  });
}
function partnerOf(seeds, i) {
  const s = seeds[i];
  if (Math.abs(s.x) < 1e-6) return i;
  const target = {x: -s.x, y: s.y};
  return seeds.findIndex((p) => dist2(p, target) < 0.004 ** 2);
}
function measure(poly, widthMm, minMm) {
  const shape = simplify(poly, CORNER_MERGE);
  const narrow = narrowest(shape) * widthMm;
  const angle = sharpest(shape);
  return {narrow, angle, weak: narrow < minMm || angle < MIN_ANGLE};
}
function weakIndexes(seeds, frame, widthMm, minMm) {
  return voronoi(seeds, frame).flatMap((cell, i) => {
    const m = cell.length < 3 ? {weak: true, narrow: 0, angle: 0} : measure(cell, widthMm, minMm);
    return m.weak ? [{i, score: Math.min(m.narrow / minMm, m.angle / MIN_ANGLE)}] : [];
  });
}
function repairSeeds(start, frame, widthMm, minMm, mirrored) {
  let seeds = start;
  for (let round = 1; round <= 160; round++) {
    const weak = weakIndexes(seeds, frame, widthMm, minMm);
    if (!weak.length || seeds.length <= LIMITS.seeds[0]) return seeds;
    if (round % 10 === 0) {
      const worst = weak.reduce((a, b) => (b.score < a.score - 1e-6 ? b : a)).i;
      const pair = mirrored ? partnerOf(seeds, worst) : worst;
      seeds = seeds.filter((_, i) => i !== worst && i !== pair);
      continue;
    }
    const near = (2.4 ** 2) * polyArea(frame) / seeds.length;
    const now = seeds;
    const moving = new Set(now.flatMap((p, i) => (weak.some((w) => dist2(now[w.i], p) < near) ? [i] : [])));
    seeds = relaxSeeds(now, frame, 0.7, moving);
  }
  return seeds;
}

function generate(opts) {
  const shape = SHAPES[opts.shape];
  const layout = LAYOUTS[opts.layout];
  const rng = makeRng(opts.rng);
  const step = Math.sqrt(polyArea(shape.frame) / opts.pieces);
  const jitter = step * 0.55 * opts.loose / 100;
  const loose = layout.seeds({shape, step, rng}).map((p) => ({...p, x: p.x + (rng() - 0.5) * 2 * jitter, y: p.y + (rng() - 0.5) * 2 * jitter}));
  const even = layout.mirror ? symmetrise(loose, step) : loose;
  const kept = spaced(even.filter((p) => inside(shape.frame, p, step * 0.14)), step * 0.4).slice(0, LIMITS.seeds[1]);
  return repairSeeds(kept, shape.frame, opts.widthCm * 10, opts.minMm, layout.mirror);
}

/* ---------- State ---------- */
const DEFAULTS = {
  shape: 'round', layout: 'rose', pieces: 110, loose: 0, rng: 7, palette: 'chartres', glass: PALETTES.chartres.glass,
  widthCm: 60, minMm: 20, joint: 'lead', time: 10.4, mirror: true,
};
const withSeeds = (s) => ({...s, seeds: generate(s)});

let state = null;
let derived = null;
let undoStack = [];
let redoStack = [];
const ui = {tool: 'paint', glass: 3, view: 'room', hover: -1, focus: -1, drag: null, playing: false};

function derive(s) {
  const frame = SHAPES[s.shape].frame;
  const mm = s.widthCm * 10;
  const base = s.seeds.map((seed, i) => {
    const poly = voronoiCell(s.seeds, i, frame);
    const ok = poly.length >= 3;
    return {
      i, poly, g: seed.g, centre: ok ? centroid(poly) : seed, area: polyArea(poly) * mm * mm / 100,
      ...(ok ? measure(poly, mm, s.minMm) : {narrow: 0, angle: 0, weak: true}),
    };
  });
  const band = 0.07;
  const order = [...base].sort((a, b) => Math.round(a.centre.y / band) - Math.round(b.centre.y / band) || a.centre.x - b.centre.x);
  const numbers = new Map(order.map((c, n) => [c.i, n + 1]));
  const cells = base.map((c) => ({...c, n: numbers.get(c.i)}));
  const outer = perimeter(frame) * mm;
  const inner = (cells.reduce((sum, c) => sum + (c.poly.length ? perimeter(c.poly) : 0), 0) * mm - outer) / 2;
  return {cells, frame, height: SHAPES[s.shape].height, weak: cells.filter((c) => c.weak), innerMm: inner, outerMm: outer};
}

function setState(next, {record = true, before = state} = {}) {
  if (record && before) {
    undoStack = [...undoStack, before].slice(-HISTORY_MAX);
    redoStack = [];
  }
  const geometry = !state || ['seeds', 'shape', 'widthCm', 'minMm'].some((k) => state[k] !== next[k]);
  const glassChanged = geometry || ['glass', 'joint'].some((k) => state[k] !== next[k]);
  state = next;
  if (geometry) derived = derive(state);
  if (glassChanged) glassVersion++;
  if (ui.focus >= state.seeds.length) ui.focus = -1;
  if (ui.hover >= state.seeds.length) ui.hover = -1;
  if (!ui.drag) $('readout').textContent = describe(ui.hover);
  scheduleDraw();
  scheduleSave();
}
function stepHistory(from, to) {
  if (!from.length) return null;
  const target = from[from.length - 1];
  return {target, from: from.slice(0, -1), to: [...to, state]};
}
function undo() {
  const h = stepHistory(undoStack, redoStack);
  if (!h) return;
  undoStack = h.from; redoStack = h.to;
  setState({...h.target, time: state.time}, {record: false});
}
function redo() {
  const h = stepHistory(redoStack, undoStack);
  if (!h) return;
  redoStack = h.from; undoStack = h.to;
  setState({...h.target, time: state.time}, {record: false});
}

/* ---------- Share link and saving ---------- */
const PACK_X = 1290, PACK_Y = 800;
const pack2 = (n) => clamp(Math.round(n), 0, 1295).toString(36).padStart(2, '0');

function encode(s) {
  const seeds = s.seeds.map((p) => pack2((p.x + 0.5) * PACK_X) + pack2(p.y * PACK_Y) + p.g).join('');
  return [s.shape, s.layout, s.palette, s.joint, s.pieces, s.loose, s.rng, s.widthCm, s.minMm, s.time.toFixed(2), s.mirror ? 1 : 0,
    s.glass.map((c) => c.slice(1)).join(''), seeds].join('~');
}
function decode(text) {
  const f = String(text).split('~');
  if (f.length !== 13) return null;
  const num = (v, [lo, hi]) => (v !== '' && Number.isFinite(+v) && +v >= lo && +v <= hi ? +v : null);
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const nums = {
    pieces: num(f[4], LIMITS.pieces), loose: num(f[5], [0, 100]), rng: num(f[6], [0, 4294967295]),
    widthCm: num(f[7], LIMITS.width), minMm: num(f[8], LIMITS.minMm), time: num(f[9], LIMITS.time),
  };
  const known = own(SHAPES, f[0]) && own(LAYOUTS, f[1]) && own(PALETTES, f[2]) && own(JOINTS, f[3]);
  if (!known || Object.values(nums).includes(null)) return null;
  if (!/^[0-9a-f]{48}$/i.test(f[11]) || !/^([0-9a-z]{4}[0-7])+$/.test(f[12])) return null;
  const count = f[12].length / 5;
  if (count < LIMITS.seeds[0] || count > LIMITS.seeds[1]) return null;
  const raw = f[12].match(/.{5}/g).map((c) => ({
    x: parseInt(c.slice(0, 2), 36) / PACK_X - 0.5, y: parseInt(c.slice(2, 4), 36) / PACK_Y, g: +c[4],
  }));
  const seeds = spaced(raw.map((p) => ({...p, ...holdInside(SHAPES[f[0]].frame, p)})), MIN_GAP * 0.7);
  if (seeds.length < LIMITS.seeds[0]) return null;
  return {shape: f[0], layout: f[1], palette: f[2], joint: f[3], ...nums, mirror: f[10] === '1', glass: f[11].match(/.{6}/g).map((c) => `#${c.toLowerCase()}`), seeds};
}
let saveTimer = 0;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 400);
}
function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  try { localStorage.setItem(STORE_KEY, encode(state)); } catch (err) { console.warn('Autosave is unavailable:', err.message); }
}
function loadInitial() {
  if (location.hash.startsWith('#w=')) {
    const shared = decode(location.hash.slice(3));
    if (shared) return shared;
    toast('That share link is damaged, so here is a fresh window.');
    return withSeeds(DEFAULTS);
  }
  let saved = null;
  try { saved = localStorage.getItem(STORE_KEY); } catch (err) { console.warn('Saved window is unavailable:', err.message); }
  return (saved && decode(saved)) || withSeeds(DEFAULTS);
}

/* ---------- Light ---------- */
function sunAt(time) {
  const t = (time - 12.5) / 5.5;                     // -1 morning, 1 evening
  const elevation = (27 + 31 * Math.cos(t * Math.PI / 2)) * Math.PI / 180;
  const warm = Math.pow(Math.abs(t), 2.2);
  return {
    tanE: Math.tan(elevation), tanA: -Math.tan(t * 52 * Math.PI / 180),   // the sun rises to the viewer's right here
    power: 1 - 0.45 * warm,
    tint: `rgb(255 ${Math.round(lerp(250, 176, warm))} ${Math.round(lerp(240, 112, warm))})`,
  };
}
function clockLabel(time) {
  const mins = Math.round(time * 12) * 5;
  return `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`;
}

/* ---------- Drawing: glass ---------- */
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
// Rippled, seeded streaks that make flat colour read as hand-rolled glass.
const glassTexture = (() => {
  const c = makeCanvas(512, 512);
  const g = c.getContext('2d');
  const rng = makeRng(99);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 420; i++) {
    const x = rng() * 512, y = rng() * 512, len = 40 + rng() * 170;
    g.strokeStyle = rng() > 0.5 ? `rgb(255 255 255 / ${0.04 + rng() * 0.12})` : `rgb(0 0 0 / ${0.04 + rng() * 0.12})`;
    g.lineWidth = 1 + rng() * 7;
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x + len * 0.3, y - 14 + rng() * 28, x + len * 0.7, y - 14 + rng() * 28, x + len, y - 20 + rng() * 40);
    g.stroke();
  }
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgb(255 255 255 / ${0.15 + rng() * 0.3})`;
    g.beginPath();
    g.ellipse(rng() * 512, rng() * 512, 1 + rng() * 1.5, 0.8 + rng(), rng() * 3, 0, TAU);
    g.fill();
  }
  return c;
})();

function tracePoly(g, poly) {
  g.beginPath();
  poly.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.closePath();
}
function paintPiece(g, cell, colour) {
  const rnd = hash(cell.i * 7 + 3);
  const r = Math.sqrt(polyArea(cell.poly)) * 0.8;
  const {x, y} = cell.centre;
  g.save();
  tracePoly(g, cell.poly);
  g.fillStyle = colour;
  g.fill();
  g.clip();
  const a = rnd * TAU;
  const sheen = g.createLinearGradient(x - Math.cos(a) * r, y - Math.sin(a) * r, x + Math.cos(a) * r, y + Math.sin(a) * r);
  sheen.addColorStop(0, `rgb(255 255 255 / ${0.12 + rnd * 0.14})`);
  sheen.addColorStop(0.5, 'rgb(255 255 255 / 0)');
  sheen.addColorStop(1, `rgb(0 0 20 / ${0.16 + hash(cell.i + 50) * 0.16})`);
  g.fillStyle = sheen;
  g.fillRect(x - 2, y - 2, 4, 4);
  g.globalCompositeOperation = 'overlay';
  g.globalAlpha = 0.75;
  g.translate(x, y);
  g.rotate(hash(cell.i + 11) * TAU);
  g.drawImage(glassTexture, -0.6 + (rnd - 0.5) * 0.3, -0.6, 1.2, 1.2);
  g.restore();
}
function drawLeads(g, s, d) {
  const w = JOINTS[s.joint].drawn / (s.widthCm * 10) * 1.15;
  g.lineJoin = 'round';
  g.strokeStyle = '#0b0c0f';
  g.lineWidth = w;
  d.cells.forEach((c) => { tracePoly(g, c.poly); g.stroke(); });
  g.strokeStyle = 'rgb(150 162 176 / .34)';
  g.lineWidth = w * 0.22;
  g.save();
  g.translate(-w * 0.12, -w * 0.16);
  d.cells.forEach((c) => { tracePoly(g, c.poly); g.stroke(); });
  g.restore();
  const frameKeys = new Set(d.frame.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`));
  g.fillStyle = '#17191e';
  d.cells.forEach((c) => c.poly.forEach((p) => {
    if (frameKeys.has(`${p.x.toFixed(4)},${p.y.toFixed(4)}`)) return;
    g.beginPath();
    g.arc(p.x, p.y, w * 0.72, 0, TAU);
    g.fill();
  }));
}
let glassVersion = 0;
const glassCache = new Map();
function glassImage(px) {
  const key = Math.round(px);
  const hit = glassCache.get(key);
  if (hit && hit.version === glassVersion) return hit;
  const canvas = makeCanvas(key, key * derived.height);
  const g = canvas.getContext('2d');
  g.setTransform(key, 0, 0, key, key / 2, 0);
  derived.cells.filter((c) => c.poly.length > 2).forEach((c) => paintPiece(g, c, state.glass[c.g]));
  drawLeads(g, state, derived);
  const entry = {canvas, version: glassVersion, light: lightImage(canvas)};
  if (glassCache.size > 3) glassCache.clear();
  glassCache.set(key, entry);
  return entry;
}
// Small, soft copy of the glass: what the sun carries into the room.
function lightImage(source) {
  const halve = (src, w) => {
    const c = makeCanvas(w, w * src.height / src.width);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, c.width, c.height);
    return c;
  };
  return halve(halve(source, Math.max(320, source.width / 2)), 230);
}
function tinted(light, tint, w, h) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(light, 0, 0, c.width, c.height);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = tint;
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(light, 0, 0, c.width, c.height);
  return c;
}

/* ---------- Drawing: room ---------- */
const CAMERA = {distance: 3.1, height: 0.95};
const TILE = 0.42;   // floor slab size, in window widths

function roomLayout(w, h) {
  const H = derived.height;
  const floorY = h * 0.76;
  const head = w < 560 ? 88 : h * 0.08;   // on phones the view switch sits above the window
  const W = Math.min(h * 0.6 / H, w * 0.62, h * 0.56, (floorY - head - h * 0.06) / H);
  const top = Math.max(head, (floorY - h * 0.02 - W * H) * 0.5);
  return {w, h, W, H, cx: w / 2, top, floorY, sill: (floorY - top - W * H) / W};
}
const stoneCache = {key: '', canvas: null};
function stoneImage(v, scale) {
  const key = [v.w, v.h, scale, state.shape].join();
  if (stoneCache.key === key) return stoneCache.canvas;
  const c = makeCanvas(v.w * scale, v.h * scale);
  const g = c.getContext('2d');
  g.scale(scale, scale);
  drawWall(g, v);
  drawFloorStone(g, v);
  drawSurround(g, v);
  stoneCache.key = key;
  stoneCache.canvas = c;
  return c;
}
function drawWall(g, v) {
  const rng = makeRng(31);
  g.fillStyle = '#131419';
  g.fillRect(0, 0, v.w, v.h);
  const course = v.h / 15;
  for (let y = v.floorY; y > -course; y -= course) {
    let x = -rng() * course * 2;
    while (x < v.w) {
      const bw = course * (1.5 + rng() * 1.5);
      const l = 17 + rng() * 6;
      g.fillStyle = `hsl(${228 + rng() * 14} 9% ${l}%)`;
      g.fillRect(x + 0.8, y - course + 0.8, bw - 1.6, course - 1.6);
      g.fillStyle = 'rgb(255 255 255 / .025)';
      g.fillRect(x + 0.8, y - course + 0.8, bw - 1.6, 1.2);
      for (let i = 0; i < 9; i++) {
        g.fillStyle = rng() > 0.5 ? 'rgb(255 255 255 / .022)' : 'rgb(0 0 0 / .09)';
        g.fillRect(x + rng() * bw * 0.9, y - course + rng() * course * 0.9, 2 + rng() * 13, 1 + rng() * 2.4);
      }
      x += bw;
    }
  }
  const shade = g.createRadialGradient(v.cx, v.top + v.W * v.H / 2, v.W * 0.4, v.cx, v.top + v.W * v.H / 2, Math.max(v.w, v.h) * 0.72);
  shade.addColorStop(0, 'rgb(8 8 14 / .05)');
  shade.addColorStop(1, 'rgb(8 8 14 / .82)');
  g.fillStyle = shade;
  g.fillRect(0, 0, v.w, v.floorY);
}
function drawFloorStone(g, v) {
  const fill = g.createLinearGradient(0, v.floorY, 0, v.h);
  fill.addColorStop(0, '#15161b');
  fill.addColorStop(1, '#26272e');
  g.fillStyle = fill;
  g.fillRect(0, v.floorY, v.w, v.h - v.floorY);
  const rng = makeRng(12);
  for (let d = 0; d < CAMERA.distance * 0.75; d += TILE) {
    for (let x = -30.5 * TILE; x < 31 * TILE; x += TILE) {
      const slab = [[x, d], [x + TILE, d], [x + TILE, d + TILE], [x, d + TILE]].map(([a, b]) => floorPoint(v, a, b));
      tracePoly(g, slab);
      g.fillStyle = rng() > 0.5 ? `rgb(170 170 200 / ${rng() * 0.05})` : `rgb(0 0 0 / ${rng() * 0.22})`;
      g.fill();
    }
  }
}
function floorPoint(v, x, depth) {
  const q = CAMERA.distance / (CAMERA.distance - depth);
  return {x: v.cx + x * v.W * q, y: v.floorY + (q - 1) * CAMERA.height * v.W};
}
function drawFloorJoints(g, v) {
  g.strokeStyle = 'rgb(6 6 10 / .62)';
  g.lineWidth = 1.3;
  g.beginPath();
  for (let d = TILE; d < CAMERA.distance - 0.4; d += TILE) {
    const y = floorPoint(v, 0, d).y;
    if (y > v.h) break;
    g.moveTo(0, y);
    g.lineTo(v.w, y);
  }
  for (let x = -30.5 * TILE; x <= 31 * TILE; x += TILE) {
    const a = floorPoint(v, x, 0), b = floorPoint(v, x, CAMERA.distance * 0.72);
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
  }
  g.stroke();
  const seam = g.createLinearGradient(0, v.floorY - 10, 0, v.floorY + 22);
  seam.addColorStop(0, 'rgb(4 4 8 / 0)');
  seam.addColorStop(0.35, 'rgb(4 4 8 / .6)');
  seam.addColorStop(1, 'rgb(4 4 8 / 0)');
  g.fillStyle = seam;
  g.fillRect(0, v.floorY - 10, v.w, 32);
}
function drawSurround(g, v) {
  const ring = (width, colour, dash) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.setLineDash(dash || []);
    g.stroke();
  };
  const path = derived.frame.map((p) => ({x: v.cx + p.x * v.W, y: v.top + p.y * v.W}));
  g.save();
  g.lineJoin = 'miter';
  tracePoly(g, path);
  ring(v.W * 0.2, '#0c0d11');
  ring(v.W * 0.185, '#34353e');
  ring(v.W * 0.185, '#14151a', [1.6, v.W * 0.16]);
  ring(v.W * 0.085, '#1d1e25');
  ring(v.W * 0.05, '#0a0b0e');
  g.restore();
}

function drawFloorLight(g, v, light, sun, scale) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  const rowStep = 1 / scale;   // one device pixel, so additive rows never overlap
  for (let y = Math.ceil(v.floorY * scale) / scale; y < v.h; y += rowStep) {
    const q = 1 + (y - v.floorY) / (CAMERA.height * v.W);
    const depth = CAMERA.distance * (1 - 1 / q);
    const fromTop = v.H - (depth * sun.tanE - v.sill);
    if (fromTop < 0 || fromTop > v.H) continue;
    const sy = clamp(fromTop / v.H * light.height, 0, light.height - 1);
    const width = v.W * q;
    g.globalAlpha = 0.95 * sun.power * clamp(1.15 - depth * 0.16, 0.3, 1);
    g.drawImage(light, 0, sy, light.width, 1, v.cx + depth * sun.tanA * width - width / 2, y, width, rowStep);
  }
  g.restore();
}
function drawShafts(g, v, light, sun) {
  const reach = Math.min((v.sill + v.H) / sun.tanE, CAMERA.distance * 0.62);
  const slices = 96;
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let k = 1; k <= slices; k++) {
    const depth = reach * k / slices;
    const q = CAMERA.distance / (CAMERA.distance - depth);
    const drop = depth * sun.tanE;
    const visible = clamp((v.H + v.sill - drop) / v.H, 0, 1);
    if (visible <= 0) break;
    const horizon = v.floorY - CAMERA.height * v.W;
    const yTop = horizon + (v.top - horizon + drop * v.W) * q;
    const width = v.W * q;
    g.globalAlpha = 0.0165 * sun.power * (1 - 0.55 * k / slices);
    g.drawImage(light, 0, 0, light.width, light.height * visible, v.cx + depth * sun.tanA * width - width / 2, yTop, width, width * v.H * visible);
  }
  g.restore();
}
// Soft halo: a padded thumbnail of the light, repeatedly shrunk and enlarged so it has no edges.
function drawBloom(g, v, light) {
  const pad = 1.1;
  const span = {w: 1 + pad * 2, h: v.H + pad * 2};
  const draw = (src, k, box) => {
    const c = makeCanvas(span.w * k, span.h * k);
    const t = c.getContext('2d');
    t.imageSmoothingQuality = 'high';
    t.drawImage(src, ...(box ? [pad * k, pad * k, k, v.H * k] : [0, 0, c.width, c.height]));
    return c;
  };
  const small = draw(light, 16, true);
  const soft = [5, 14, 4, 12, 40, 110].reduce((src, k) => draw(src, k, false), small);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.42;
  g.drawImage(soft, v.cx - v.W * span.w / 2, v.top - pad * v.W, span.w * v.W, span.h * v.W);
  g.restore();
}
function drawWindow(g, v, glass, sun) {
  g.save();
  tracePoly(g, derived.frame.map((p) => ({x: v.cx + p.x * v.W, y: v.top + p.y * v.W})));
  g.clip();
  g.drawImage(glass, v.cx - v.W / 2, v.top, v.W, v.W * v.H);
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.18 * sun.power;
  g.drawImage(glass, v.cx - v.W / 2, v.top, v.W, v.W * v.H);
  g.globalAlpha = 1;
  // The sun itself sits behind the glass, opposite the way the light falls.
  const sx = v.cx - clamp(sun.tanA, -1.3, 1.3) * v.W * 0.42;
  const sy = v.top + v.W * v.H * clamp(0.75 - sun.tanE * 0.36, 0.1, 0.7);
  const glow = g.createRadialGradient(sx, sy, 0, sx, sy, v.W * 0.75);
  glow.addColorStop(0, 'rgb(255 244 214 / .5)');
  glow.addColorStop(0.25, 'rgb(255 236 196 / .17)');
  glow.addColorStop(1, 'rgb(255 230 190 / 0)');
  g.globalCompositeOperation = 'soft-light';
  g.fillStyle = glow;
  g.fillRect(0, 0, v.w, v.h);
  g.restore();
}
function drawRoom(g, w, h, scale) {
  const v = roomLayout(w, h);
  const {canvas: glass, light} = glassImage(Math.min(1800, v.W * scale));
  const sun = sunAt(state.time);
  const floorLight = tinted(light, sun.tint, light.width, 1000 * v.H);   // tall, so each floor row samples smoothly
  const haze = tinted(light, sun.tint, 72, 72 * v.H);
  g.drawImage(stoneImage(v, scale), 0, 0, w, h);
  drawFloorLight(g, v, floorLight, sun, scale);
  drawFloorJoints(g, v);
  drawBloom(g, v, haze);
  drawShafts(g, v, haze, sun);
  drawWindow(g, v, glass, sun);
  return {cx: v.cx, top: v.top, W: v.W};
}

/* ---------- Drawing: cutting pattern ---------- */
function patternLayout(w, h) {
  const W = Math.min((h - 110) / derived.height, (w - 120) / 1);
  return {cx: w / 2 + 12, top: (h - W * derived.height) / 2 + 6, W};
}
function drawPattern(g, w, h) {
  const v = patternLayout(w, h);
  g.fillStyle = '#eef3f0';
  g.fillRect(0, 0, w, h);
  const grid = v.W / state.widthCm * (state.widthCm > 90 ? 10 : 5);
  g.strokeStyle = '#d5dfda';
  g.lineWidth = 1;
  g.beginPath();
  for (let x = (v.cx - v.W / 2) % grid; x < w; x += grid) { g.moveTo(x, 0); g.lineTo(x, h); }
  for (let y = v.top % grid; y < h; y += grid) { g.moveTo(0, y); g.lineTo(w, y); }
  g.stroke();
  const gap = JOINTS[state.joint].gapMm / (state.widthCm * 10) / 2;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  derived.cells.filter((c) => c.poly.length > 2).forEach((c) => {
    const toPx = (p) => ({x: v.cx + p.x * v.W, y: v.top + p.y * v.W});
    tracePoly(g, c.poly.map(toPx));
    g.fillStyle = '#fff';
    g.fill();
    const cut = inset(c.poly, gap);
    if (cut.length > 2) {
      tracePoly(g, cut.map(toPx));
      g.globalAlpha = c.weak ? 1 : 0.3;
      g.fillStyle = c.weak ? '#f6c9c4' : state.glass[c.g];
      g.fill();
      g.globalAlpha = 1;
    }
    tracePoly(g, c.poly.map(toPx));
    g.strokeStyle = c.weak ? '#b3261e' : '#1b2328';
    g.lineWidth = c.weak ? 2.2 : 1.1;
    g.stroke();
    const size = clamp(narrowest(c.poly) * v.W * 0.36, 8, 15);
    const at = toPx(c.centre);
    g.fillStyle = c.weak ? '#8f1b14' : '#1b2328';
    g.font = `600 ${size}px "Gill Sans", "Segoe UI", sans-serif`;
    g.fillText(c.n, at.x, at.y + 0.5);
  });
  drawDimensions(g, v);
  return v;
}
function drawDimensions(g, v) {
  const left = v.cx - v.W / 2, bottom = v.top + v.W * derived.height;
  g.strokeStyle = g.fillStyle = '#56626a';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(left, bottom + 14); g.lineTo(left + v.W, bottom + 14);
  g.moveTo(left, bottom + 9); g.lineTo(left, bottom + 19);
  g.moveTo(left + v.W, bottom + 9); g.lineTo(left + v.W, bottom + 19);
  g.moveTo(left - 14, v.top); g.lineTo(left - 14, bottom);
  g.moveTo(left - 19, v.top); g.lineTo(left - 9, v.top);
  g.moveTo(left - 19, bottom); g.lineTo(left - 9, bottom);
  g.stroke();
  g.font = '14px "Gill Sans", "Segoe UI", sans-serif';
  g.fillText(`${state.widthCm} cm`, v.cx, bottom + 29);
  g.save();
  g.translate(left - 28, v.top + v.W * derived.height / 2);
  g.rotate(-Math.PI / 2);
  g.fillText(`${(state.widthCm * derived.height).toFixed(1)} cm`, 0, 0);
  g.restore();
}

/* ---------- Drawing: overlay ---------- */
let view = {cx: 0, top: 0, W: 1};
let stageSize = {w: 1, h: 1, dpr: 1};

function drawOverlay() {
  const g = $('overlay').getContext('2d');
  g.setTransform(stageSize.dpr, 0, 0, stageSize.dpr, 0, 0);
  g.clearRect(0, 0, stageSize.w, stageSize.h);
  const toPx = (p) => ({x: view.cx + p.x * view.W, y: view.top + p.y * view.W});
  const outline = (i, colour, width) => {
    const cell = derived.cells[i];
    if (!cell || cell.poly.length < 3) return;
    tracePoly(g, cell.poly.map(toPx));
    g.lineJoin = 'round';
    g.strokeStyle = '#0b0c0f';
    g.lineWidth = width + 2;
    g.stroke();
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.stroke();
  };
  if (ui.view === 'room') derived.weak.forEach((c) => outline(c.i, '#ff6a5c', 2));
  if (ui.tool === 'move') {
    state.seeds.forEach((s) => {
      const p = toPx(s);
      g.beginPath();
      g.arc(p.x, p.y, 3.4, 0, TAU);
      g.fillStyle = '#fff';
      g.strokeStyle = '#0b0c0f';
      g.lineWidth = 1.5;
      g.fill();
      g.stroke();
    });
  }
  const active = ui.drag && ui.drag.i >= 0 ? ui.drag.i : ui.hover >= 0 ? ui.hover : document.activeElement === $('overlay') ? ui.focus : -1;
  if (active < 0) return;
  if (state.mirror && ui.tool !== 'add') {
    const pair = partnerOf(state.seeds, active);
    if (pair >= 0 && pair !== active) outline(pair, 'rgb(255 255 255 / .6)', 1.5);
  }
  outline(active, '#fff', 2.5);
}
function describe(i) {
  const c = derived.cells[i];
  if (!c) return '';
  const reason = !c.weak ? '' : c.narrow < state.minMm ? ' · too thin' : ` · sharp corner, ${Math.round(c.angle)}°`;
  return `Piece ${c.n} · ${GLASS_NAMES[c.g]} glass · ${c.area.toFixed(1)} cm² · ${Math.round(c.narrow)} mm at its narrowest${reason}`;
}

/* ---------- Render loop ---------- */
let queued = false;
function scheduleDraw() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; render(); });
}
function render() {
  const g = $('scene').getContext('2d');
  g.setTransform(stageSize.dpr, 0, 0, stageSize.dpr, 0, 0);
  view = ui.view === 'room' ? drawRoom(g, stageSize.w, stageSize.h, stageSize.dpr) : drawPattern(g, stageSize.w, stageSize.h);
  drawOverlay();
  renderControls();
}
function resize() {
  const box = $('stage').getBoundingClientRect();
  if (box.width < 2 || box.height < 2) return;
  stageSize = {w: box.width, h: box.height, dpr: Math.min(2, window.devicePixelRatio || 1)};
  ['scene', 'overlay'].forEach((id) => {
    $(id).width = Math.round(box.width * stageSize.dpr);
    $(id).height = Math.round(box.height * stageSize.dpr);
  });
  render();
}

/* ---------- Controls ---------- */
const press = (root, attr, value) => root.querySelectorAll(`[data-${attr}]`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === value)));
const setIfIdle = (el, value) => { if (document.activeElement !== el) el.value = value; };
let controlKey = null;

function renderControls() {
  $('time').value = state.time;
  $('timeOut').textContent = clockLabel(state.time);
  const key = [state, ui.tool, ui.glass, ui.view, undoStack.length, redoStack.length];
  if (controlKey && key.every((v, i) => v === controlKey[i])) return;
  controlKey = key;
  press(document, 'view', ui.view);
  press($('tools'), 'tool', ui.tool);
  press($('shapes'), 'shape', state.shape);
  press($('layouts'), 'layout', state.layout);
  press($('palettes'), 'palette', PALETTES[state.palette].glass.every((c, i) => c === state.glass[i]) ? state.palette : '');
  $('mirror').checked = state.mirror;
  $('undo').disabled = !undoStack.length;
  $('redo').disabled = !redoStack.length;
  $('pieces').value = state.pieces;
  $('piecesOut').textContent = state.seeds.length;
  $('loose').value = state.loose;
  $('looseOut').textContent = `${state.loose}%`;
  setIfIdle($('width'), state.widthCm);
  setIfIdle($('minMm'), state.minMm);
  $('joint').value = state.joint;
  $('tint').value = state.glass[ui.glass];
  $('swatches').querySelectorAll('button').forEach((b, i) => {
    b.style.setProperty('--c', state.glass[i]);
    b.setAttribute('aria-checked', String(i === ui.glass));
    b.tabIndex = i === ui.glass ? 0 : -1;
  });
  renderCheck();
  renderCutList();
}
function renderCheck() {
  const n = derived.weak.length;
  $('status').className = n ? 'status bad' : 'status';
  $('status').textContent = n ? `${n} ${n === 1 ? 'piece' : 'pieces'} may break when cut` : `All ${derived.cells.length} pieces can be cut`;
  $('repair').disabled = !n;
}
function renderCutList() {
  const rows = state.glass.map((colour, g) => {
    const mine = derived.cells.filter((c) => c.g === g);
    return {g, colour, count: mine.length, area: mine.reduce((s, c) => s + c.area, 0)};
  }).filter((r) => r.count);
  const cell = (tag, text) => Object.assign(document.createElement(tag), {textContent: text});
  $('cutRows').replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    const name = document.createElement('td');
    const chip = document.createElement('i');
    chip.style.background = r.colour;
    name.append(chip, `${'ABCDEFGH'[r.g]} ${GLASS_NAMES[r.g]}`);
    tr.append(name, cell('td', r.count), cell('td', Math.round(r.area)));
    return tr;
  }));
  const total = document.createElement('tr');
  total.append(cell('td', 'Total'), cell('td', derived.cells.length), cell('td', Math.round(rows.reduce((s, r) => s + r.area, 0))));
  $('cutFoot').replaceChildren(total);
  $('leadNote').textContent = `${(derived.innerMm / 1000).toFixed(1)} m of ${JOINTS[state.joint].label} inside, plus ${(derived.outerMm / 1000).toFixed(1)} m around the edge. Buy extra glass for waste.`;
}
let toastTimer = 0;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), 3200);
}

function buildControls() {
  $('shapes').innerHTML = Object.entries(SHAPES).map(([id, s]) => {
    const pts = s.frame.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ');
    return `<button type="button" data-shape="${id}"><svg viewBox="-0.85 -0.04 1.7 ${s.height + 0.08}" aria-hidden="true"><polygon points="${pts}"/></svg>${s.label}</button>`;
  }).join('');
  $('layouts').innerHTML = Object.entries(LAYOUTS).map(([id, l]) => `<button type="button" data-layout="${id}">${l.label}</button>`).join('');
  $('palettes').innerHTML = Object.entries(PALETTES).map(([id, p]) =>
    `<button type="button" data-palette="${id}"><span>${p.label}</span><span class="strip">${p.glass.map((c) => `<i style="background:${c}"></i>`).join('')}</span></button>`).join('');
  $('swatches').innerHTML = GLASS_NAMES.map((n, i) => `<button type="button" class="swatch" role="radio" data-glass="${i}" aria-label="${n} glass" title="${n} glass (${i + 1})"></button>`).join('');
}

/* ---------- Edits ---------- */
// Applies fn to a piece and, when Mirror is on, to its twin.
function targets(i) {
  const pair = state.mirror ? partnerOf(state.seeds, i) : i;
  return pair >= 0 && pair !== i ? [i, pair] : [i];
}
function paintAt(i, options) {
  const hit = targets(i);
  if (hit.every((k) => state.seeds[k].g === ui.glass)) return;
  setState({...state, seeds: state.seeds.map((s, k) => (hit.includes(k) ? {...s, g: ui.glass} : s))}, options);
}
function movedSeeds(i, to) {
  const hit = targets(i);
  const onAxis = state.mirror && Math.abs(state.seeds[i].x) < 1e-6;
  const held = holdInside(derived.frame, onAxis ? {x: 0, y: to.y} : to);
  const p = onAxis ? {x: 0, y: held.y} : held;
  // A mirrored pair may meet at the centre line but not cross or merge.
  if (hit.length === 2 && (Math.abs(p.x) < MIN_GAP || Math.sign(p.x) !== Math.sign(state.seeds[i].x))) return null;
  const clash = state.seeds.some((s, k) => !hit.includes(k) && dist2(s, p) < MIN_GAP ** 2);
  if (clash) return null;
  return state.seeds.map((s, k) => (k === i ? {...s, ...p} : hit.includes(k) ? {...s, x: -p.x, y: p.y} : s));
}
function addAt(p) {
  if (!inside(derived.frame, p, 0.004)) return;
  const solo = !state.mirror || Math.abs(p.x) < 0.02;
  const first = {x: state.mirror && solo ? 0 : p.x, y: p.y, g: ui.glass};
  const fresh = solo ? [first] : [first, {...first, x: -first.x}];
  if (state.seeds.length + fresh.length > LIMITS.seeds[1]) return toast(`A window can hold ${LIMITS.seeds[1]} pieces at most.`);
  if (state.seeds.some((s) => fresh.some((f) => dist2(s, f) < MIN_GAP ** 2))) return toast('There is already a piece centred there.');
  ui.focus = state.seeds.length;
  setState({...state, seeds: [...state.seeds, ...fresh]});
}
function removeAt(i) {
  const hit = targets(i);
  if (state.seeds.length - hit.length < LIMITS.seeds[0]) return toast('Keep at least three pieces.');
  ui.hover = -1;
  setState({...state, seeds: state.seeds.filter((_, k) => !hit.includes(k))});
}
function regenerate(patch) {
  const next = {...state, ...patch};
  const mirror = patch.layout ? LAYOUTS[patch.layout].mirror : state.mirror;
  setState(withSeeds({...next, mirror}));
}
function repair() {
  const before = state.seeds.length;
  const mirrored = state.seeds.every((_, i) => partnerOf(state.seeds, i) >= 0);
  const seeds = repairSeeds(state.seeds, derived.frame, state.widthCm * 10, state.minMm, mirrored);
  setState({...state, seeds});
  const lost = before - seeds.length;
  toast(derived.weak.length ? `${derived.weak.length} still weak. Try fewer pieces or a wider window.`
    : lost ? `Fixed. ${lost} ${lost === 1 ? 'piece was' : 'pieces were'} merged into neighbours.` : 'Fixed by nudging the lead lines.');
}

/* ---------- Pointer and keyboard on the glass ---------- */
function eventPoint(e) {
  const box = $('overlay').getBoundingClientRect();
  return {x: (e.clientX - box.left - view.cx) / view.W, y: (e.clientY - box.top - view.top) / view.W};
}
function pieceAt(p) {
  if (!inside(derived.frame, p)) return -1;
  return state.seeds.reduce((best, s, i) => (best < 0 || dist2(s, p) < dist2(state.seeds[best], p) ? i : best), -1);
}
function setHover(i) {
  if (i === ui.hover) return;
  ui.hover = i;
  $('readout').textContent = describe(i);
  drawOverlay();
}
function onDown(e) {
  if (e.button) return;
  const p = eventPoint(e);
  const i = pieceAt(p);
  if (i < 0) return;
  ui.focus = i;
  if (ui.tool === 'add') return addAt(p);
  if (ui.tool === 'remove') return removeAt(i);
  $('overlay').setPointerCapture(e.pointerId);
  const grab = {x: state.seeds[i].x - p.x, y: state.seeds[i].y - p.y};
  ui.drag = {i: ui.tool === 'move' ? i : -1, before: state, grab};
  if (ui.tool === 'paint') paintAt(i, {record: false});
}
function onMove(e) {
  const p = eventPoint(e);
  if (!ui.drag) return setHover(pieceAt(p));
  if (ui.tool === 'paint') {
    const i = pieceAt(p);
    if (i >= 0) paintAt(i, {record: false});
    return setHover(i);
  }
  const seeds = movedSeeds(ui.drag.i, {x: p.x + ui.drag.grab.x, y: p.y + ui.drag.grab.y});
  if (!seeds) return;
  setState({...state, seeds}, {record: false});
  $('readout').textContent = describe(ui.drag.i);
}
function endDrag() {
  if (!ui.drag) return;
  const {before} = ui.drag;
  ui.drag = null;
  if (before.seeds !== state.seeds) setState({...state}, {before});
  drawOverlay();
}
function stepFocus(dx, dy) {
  if (ui.focus < 0) { ui.focus = pieceAt({x: 0, y: SHAPES[state.shape].focus}); return; }
  const from = derived.cells[ui.focus].centre;
  const best = derived.cells.reduce((found, c) => {
    const ax = c.centre.x - from.x, ay = c.centre.y - from.y;
    const along = ax * dx + ay * dy;
    if (c.i === ui.focus || along <= 1e-4) return found;
    const score = along + 2.5 * Math.abs(ax * dy - ay * dx);
    return !found || score < found.score ? {i: c.i, score} : found;
  }, null);
  if (best) ui.focus = best.i;
}
const ARROWS = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
function onGlassKey(e) {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const arrow = ARROWS[e.key];
  if (!arrow && !['Enter', ' ', 'Delete', 'Backspace'].includes(e.key) && !/^[1-8]$/.test(e.key)) return;
  e.preventDefault();
  ui.hover = -1;
  if (/^[1-8]$/.test(e.key)) { ui.glass = +e.key - 1; return scheduleDraw(); }
  if (ui.focus < 0) stepFocus(0, 0);
  else if (arrow && e.shiftKey) {
    const s = state.seeds[ui.focus];
    const seeds = movedSeeds(ui.focus, {x: s.x + arrow[0] * 0.008, y: s.y + arrow[1] * 0.008});
    if (seeds) setState({...state, seeds});
  } else if (arrow) stepFocus(...arrow);
  else if (e.key === 'Delete' || e.key === 'Backspace' || ui.tool === 'remove') removeAt(ui.focus);
  else if (ui.tool === 'add') splitFocused();
  else if (ui.tool === 'paint') paintAt(ui.focus);
  $('readout').textContent = describe(ui.focus);
  drawOverlay();
}
// Keyboard version of Add: puts a new point between the middle of a piece and its furthest corner.
function splitFocused() {
  const c = derived.cells[ui.focus];
  const far = c.poly.reduce((a, b) => (dist2(b, state.seeds[c.i]) > dist2(a, state.seeds[c.i]) ? b : a));
  const s = state.seeds[c.i];
  addAt({x: lerp(s.x, far.x, 0.6), y: lerp(s.y, far.y, 0.6)});
}

/* ---------- Exports ---------- */
const escapeXml = (t) => String(t).replace(/[<>&"]/g, (c) => ({'<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;'}[c]));
function patternSvg() {
  const mm = state.widthCm * 10, margin = 15, H = mm * derived.height;
  const gap = JOINTS[state.joint].gapMm / mm / 2;
  const at = (p) => `${((p.x + 0.5) * mm + margin).toFixed(2)},${(p.y * mm + margin).toFixed(2)}`;
  const pts = (poly) => poly.map(at).join(' ');
  const cells = derived.cells.filter((c) => c.poly.length > 2);
  const pieces = cells.map((c) => {
    const cut = inset(c.poly, gap);
    return cut.length > 2 ? `<polygon points="${pts(cut)}"/>` : '';
  }).join('\n');
  const labels = cells.map((c) => {
    const size = clamp(c.narrow * 0.28, 2, 9);
    const [x, y] = at(c.centre).split(',');
    return `<text x="${x}" y="${(+y + size * 0.35).toFixed(2)}" font-size="${size.toFixed(1)}">${c.n}${'ABCDEFGH'[c.g]}</text>`;
  }).join('\n');
  const used = state.glass.map((c, g) => ({c, g, n: cells.filter((k) => k.g === g).length})).filter((u) => u.n);
  const legendY = H + margin * 2 + 8;
  const page = {w: Math.max(mm, 130) + margin * 2, h: legendY + 14 + used.length * 7 + margin};
  const legend = used.map((u, k) => `<rect x="${margin}" y="${legendY + 12 + k * 7}" width="5" height="5" fill="${u.c}" stroke="#000" stroke-width=".2"/><text x="${margin + 8}" y="${legendY + 16 + k * 7}" font-size="4.5" text-anchor="start">${'ABCDEFGH'[u.g]} ${GLASS_NAMES[u.g]}: ${u.n} ${u.n === 1 ? 'piece' : 'pieces'}</text>`).join('\n');
  const title = `Quarrylight cutting pattern, ${state.widthCm} x ${(H / 10).toFixed(1)} cm, ${cells.length} pieces, ${JOINTS[state.joint].gapMm} mm gap for ${JOINTS[state.joint].label}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${page.w.toFixed(1)}mm" height="${page.h.toFixed(1)}mm" viewBox="0 0 ${page.w.toFixed(1)} ${page.h.toFixed(1)}">
<title>${escapeXml(title)}</title>
<g id="cut-lines" fill="none" stroke="#000" stroke-width=".25">
${pieces}
</g>
<polygon id="outer-edge" points="${pts(derived.frame)}" fill="none" stroke="#1d3fa8" stroke-width=".4"/>
<g id="labels" font-family="Helvetica, Arial, sans-serif" text-anchor="middle" fill="#000">
${labels}
</g>
<g id="legend" font-family="Helvetica, Arial, sans-serif">
<path d="M${margin} ${legendY - 8}h100m-100 -2v4m100 -4v4" stroke="#000" stroke-width=".3" fill="none"/>
<text x="${margin + 103}" y="${legendY - 6.5}" font-size="4.5">100 mm</text>
<text x="${margin}" y="${legendY + 6}" font-size="3.4">${escapeXml(title)}</text>
${legend}
</g>
</svg>`;
}
function artSvg() {
  const k = 1000;
  const pts = (poly) => poly.map((p) => `${((p.x + 0.5) * k + 10).toFixed(1)},${(p.y * k + 10).toFixed(1)}`).join(' ');
  const lead = (JOINTS[state.joint].drawn / (state.widthCm * 10) * 1.15 * k).toFixed(1);
  const cells = derived.cells.filter((c) => c.poly.length > 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${k + 20} ${(derived.height * k + 20).toFixed(0)}">
<title>Quarrylight window</title>
<g stroke="#0b0c0f" stroke-width="${lead}" stroke-linejoin="round">
${cells.map((c) => `<polygon points="${pts(c.poly)}" fill="${state.glass[c.g]}"/>`).join('\n')}
</g>
</svg>`;
}
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), {href: url, download: name});
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast(`Saved ${name}`);
}
function exportRoom() {
  const w = 1200, h = 1000, scale = 2;
  const c = makeCanvas(w * scale, h * scale);
  const g = c.getContext('2d');
  g.scale(scale, scale);
  drawRoom(g, w, h, scale);
  c.toBlob((blob) => (blob ? download(blob, 'quarrylight-room.png') : toast('The picture could not be made in this browser.')), 'image/png');
}
async function copyLink() {
  const url = `${location.href.split('#')[0]}#w=${encode(state)}`;
  try {
    await navigator.clipboard.writeText(url);
    toast('Share link copied.');
  } catch (err) {
    console.warn('Clipboard refused:', err.message);
    history.replaceState(null, '', url);
    toast('Copying was blocked, so the link is in your address bar.');
  }
}

/* ---------- Wiring ---------- */
function playDay() {
  if (ui.playing) { ui.playing = false; $('play').textContent = 'Play the day'; return; }
  const [from, to] = LIMITS.time;
  let last = performance.now();
  ui.playing = true;
  $('play').textContent = 'Pause';
  if (state.time >= to - 0.1) setState({...state, time: from}, {record: false});
  const tick = (now) => {
    if (!ui.playing) return;
    const time = Math.min(to, state.time + Math.min(100, now - last) / 1000 * 0.9);
    last = now;
    setState({...state, time}, {record: false});
    if (time >= to) return playDay();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function numberField(id, key, limits) {
  const el = $(id);
  el.addEventListener('change', () => {
    const n = parseFloat(el.value);
    const good = Number.isFinite(n) ? clamp(Math.round(n * 10) / 10, ...limits) : state[key];
    if (n !== good) toast(`Use a number from ${limits[0]} to ${limits[1]}.`);
    el.value = good;
    if (good !== state[key]) setState({...state, [key]: good});
  });
}
// Sliders update live but leave one undo step per drag.
function slider(id, apply) {
  let before = null;
  $(id).addEventListener('input', (e) => {
    before = before || state;
    setState(apply(+e.target.value), {record: false});
  });
  $(id).addEventListener('change', () => {
    if (before) setState({...state}, {before});
    before = null;
  });
}
function delegate(id, attr, fn) {
  $(id).addEventListener('click', (e) => {
    const b = e.target.closest(`[data-${attr}]`);
    if (b) fn(b.dataset[attr]);
  });
}
function wirePanel() {
  delegate('shapes', 'shape', (shape) => regenerate({shape}));
  delegate('layouts', 'layout', (layout) => regenerate({layout}));
  delegate('palettes', 'palette', (palette) => setState({...state, palette, glass: PALETTES[palette].glass}));
  slider('pieces', (pieces) => withSeeds({...state, pieces}));
  slider('loose', (loose) => withSeeds({...state, loose}));
  numberField('width', 'widthCm', LIMITS.width);
  numberField('minMm', 'minMm', LIMITS.minMm);
  $('joint').addEventListener('change', (e) => setState({...state, joint: e.target.value}));
  $('vary').addEventListener('click', () => regenerate({rng: Math.floor(Math.random() * 4294967295), loose: Math.max(state.loose, 30)}));
  $('relax').addEventListener('click', () => setState({...state, seeds: relaxSeeds(relaxSeeds(state.seeds, derived.frame, 1), derived.frame, 1)}));
  $('repair').addEventListener('click', repair);
  $('xPattern').addEventListener('click', () => download(new Blob([patternSvg()], {type: 'image/svg+xml'}), 'quarrylight-pattern.svg'));
  $('xArt').addEventListener('click', () => download(new Blob([artSvg()], {type: 'image/svg+xml'}), 'quarrylight-window.svg'));
  $('xRoom').addEventListener('click', exportRoom);
  $('xLink').addEventListener('click', copyLink);
}
function wireBench() {
  delegate('tools', 'tool', (tool) => {
    ui.tool = tool;
    $('overlay').style.touchAction = tool === 'move' ? 'none' : 'pan-y';
    scheduleDraw();
  });
  delegate('swatches', 'glass', (g) => { ui.glass = +g; ui.tool = 'paint'; $('overlay').style.touchAction = 'pan-y'; scheduleDraw(); });
  $('swatches').addEventListener('keydown', (e) => {
    const turn = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[e.key];
    if (!turn) return;
    e.preventDefault();
    ui.glass = (ui.glass + turn + 8) % 8;
    $('swatches').children[ui.glass].focus();
    scheduleDraw();
  });
  let tintBefore = null;
  $('tint').addEventListener('input', (e) => {
    tintBefore = tintBefore || state;
    setState({...state, glass: state.glass.map((c, i) => (i === ui.glass ? e.target.value : c))}, {record: false});
  });
  $('tint').addEventListener('change', () => { if (tintBefore) setState({...state}, {before: tintBefore}); tintBefore = null; });
  $('mirror').addEventListener('change', (e) => setState({...state, mirror: e.target.checked}, {record: false}));
  $('undo').addEventListener('click', undo);
  $('redo').addEventListener('click', redo);
  $('time').addEventListener('input', (e) => { if (ui.playing) playDay(); setState({...state, time: +e.target.value}, {record: false}); });
  $('play').addEventListener('click', playDay);
}
function wireStage() {
  const o = $('overlay');
  document.querySelector('.views').addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]');
    if (b) { ui.view = b.dataset.view; scheduleDraw(); }
  });
  o.addEventListener('pointerdown', onDown);
  o.addEventListener('pointermove', onMove);
  o.addEventListener('pointerup', endDrag);
  o.addEventListener('pointercancel', endDrag);
  o.addEventListener('pointerleave', () => { if (!ui.drag) setHover(-1); });
  o.addEventListener('keydown', onGlassKey);
  o.addEventListener('focus', drawOverlay);
  o.addEventListener('blur', drawOverlay);
  document.addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || e.target.matches('input[type="number"]')) return;
    e.preventDefault();
    if (e.shiftKey) redo(); else undo();
  });
  window.addEventListener('hashchange', () => {
    const shared = location.hash.startsWith('#w=') && decode(location.hash.slice(3));
    if (shared) setState(shared);
  });
  window.addEventListener('pagehide', () => { if (saveTimer) saveNow(); });
  new ResizeObserver(resize).observe($('stage'));
}

buildControls();
setState(loadInitial(), {record: false});
wirePanel();
wireBench();
wireStage();
resize();
