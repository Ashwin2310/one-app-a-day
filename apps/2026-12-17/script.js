'use strict';

/* ---------- Constants ---------- */

const CELL = 0.25;            // metres per grid square
const UNITS = 100;            // SVG units per metre
const HEAT_W = 320;
const HEAT_H = 200;
const STORE_KEY = 'signalnook.v1';
const LIMITS = {segs: 120, devices: 16, rooms: 16, name: 24, history: 80};
const MAX_DEMAND = 420;       // floor sample points used for scoring
const MAX_FINE_SPOTS = 1700;  // above this, router spots are tried every 50 cm
const LINK_MIN = -67;         // weakest acceptable router-to-node link, dBm
const WALL_REACH = 0.4;       // "against a wall" means this close, metres
const MAX_SLANT = 1.6;        // cap on the angle-of-incidence penalty
const SHORT_CAP = 0.7;        // most a device can score while short of signal
const REFINE_PASSES = 4;
const SLICE_MS = 14;
const GLIDE_MS = 1100;

const BANDS = {
  2.4: {at1m: -28, n: 2.2, i: 0},
  5: {at1m: -34, n: 2.4, i: 1},
  6: {at1m: -36, n: 2.5, i: 2},
};

const MATERIALS = {
  plaster: {name: 'Plasterboard', loss: [3, 4, 5]},
  brick: {name: 'Brick', loss: [6, 10, 12]},
  concrete: {name: 'Concrete', loss: [12, 20, 24]},
  metal: {name: 'Metal, fridge', loss: [15, 20, 22]},
  door: {name: 'Door', loss: [3, 4, 5], opening: true},
  glass: {name: 'Window', loss: [2, 3, 4], opening: true},
};

const KINDS = {
  calls: {name: 'Work laptop', need: -62, icon: 'M3 4h10v7H3zM1.5 13.2h13'},
  tv: {name: 'TV', need: -60, icon: 'M1.8 3.5h12.4v8H1.8zM5.5 14h5'},
  game: {name: 'Console', need: -62, icon: 'M4.5 5h7a3 3 0 0 1 3 3.2c0 2-.4 3.600-1.600 3.600S10.800 10.200 10 10.200H6c-.8 0-1.700 1.600-2.900 1.600S1.500 10.200 1.500 8.200A3 3 0 0 1 4.500 5zM4 7.700h2.400M5.200 6.500v2.400M10.800 7.700h.1'},
  phone: {name: 'Phone', need: -67, icon: 'M5 1.800h6v12.400H5zM7.500 12h1'},
  camera: {name: 'Camera', need: -67, icon: 'M2 4h8v6H2zM10 6.500l4-2v5l-4-2M6 10v4M4 14h4'},
  smart: {name: 'Smart plug', need: -72, icon: 'M4 6h8v3a4 4 0 0 1-8 0zM6 6V2.500M10 6V2.500M8 13v2'},
};

const ICONS = {
  router: 'M2 9.500h12v4H2zM4.500 11.500h.1M8 9.500V6.500M5.500 5a3.500 3.500 0 0 1 5 0M3.500 3a6.300 6.300 0 0 1 9 0',
  node: 'M8 9v5M5 14h6M8 7.500h.1M5.200 10a4 4 0 0 1 0-5M10.800 10a4 4 0 0 0 0-5M3 12a7 7 0 0 1 0-9M13 12a7 7 0 0 0 0-9',
  socket: 'M2.500 2.500h11v11h-11zM5.500 6.500h5v4h-5zM7 6.500V5h2v1.500',
};

const SIGNAL_STOPS = [
  [-90, 0x16, 0x0B, 0x22], [-79, 0x3B, 0x16, 0x50], [-71, 0x7D, 0x1F, 0x62], [-64, 0xC2, 0x3B, 0x55],
  [-56, 0xF0, 0x7A, 0x3C], [-47, 0xFF, 0xC0, 0x4D], [-34, 0xFF, 0xF1, 0xB8],
];
const SPOT_STOPS = [
  [0, 0x0E, 0x1B, 0x24], [0.35, 0x12, 0x46, 0x4C], [0.65, 0x1F, 0x86, 0x6C], [0.88, 0x84, 0xCC, 0x7A], [1, 0xF4, 0xFB, 0xC2],
];
const BAND_STEP = 3;          // dB per visible step on the signal map

/* ---------- Example plans ---------- */

const wall = (m, ...p) => p.slice(1).map((b, i) => ({m, x1: p[i][0], y1: p[i][1], x2: b[0], y2: b[1]}));
const box = (m, x1, y1, x2, y2) => wall(m, [x1, y1], [x2, y1], [x2, y2], [x1, y2], [x1, y1]);
const withIds = (list, prefix) => list.map((o, i) => ({...o, id: prefix + i}));
const at = (x, y) => ({x: snapCell(x), y: snapCell(y)});

function makePlan({w, h, segs = [], devices = [], rooms = [], router, socket, node = null, cable = 10, band = 5, wallOnly = true}) {
  return {
    w, h, band, cable, wallOnly, node,
    segs: withIds(segs, 's'),
    devices: withIds(devices.map(([kind, name, x, y]) => ({kind, name, ...at(x, y)})), 'd'),
    rooms: withIds(rooms.map(([name, x, y]) => ({name, ...at(x, y)})), 'r'),
    router: at(...router),
    socket: at(...socket),
  };
}

const TEMPLATES = {
  flat: () => makePlan({
    w: 12, h: 7.5, cable: 10, router: [1.6, 3.9], socket: [0.8, 3.4],
    segs: [
      ...box('brick', 0.5, 0.5, 11.5, 7),
      ...wall('plaster', [0.5, 3.25], [8.5, 3.25]),
      ...wall('plaster', [0.5, 4.25], [8.5, 4.25]),
      ...wall('brick', [4, 0.5], [4, 3.25]),
      ...wall('plaster', [6, 0.5], [6, 3.25]),
      ...wall('plaster', [5.5, 4.25], [5.5, 7]),
      ...wall('brick', [8.5, 3.25], [8.5, 7]),
      ...wall('plaster', [8.5, 3.25], [11.5, 3.25]),
      ...wall('door', [0.5, 3.25], [0.5, 4.25]),
      ...wall('door', [2.5, 3.25], [3.25, 3.25]),
      ...wall('door', [4.5, 3.25], [5.25, 3.25]),
      ...wall('door', [6.75, 3.25], [7.5, 3.25]),
      ...wall('door', [3.75, 4.25], [4.5, 4.25]),
      ...wall('door', [6.5, 4.25], [7.25, 4.25]),
      ...wall('door', [8.5, 3.5], [8.5, 4.25]),
      ...wall('glass', [1.25, 0.5], [2.75, 0.5]),
      ...wall('glass', [8, 0.5], [10, 0.5]),
      ...wall('glass', [1.75, 7], [4, 7]),
      ...wall('glass', [6.25, 7], [7.75, 7]),
      ...wall('glass', [11.5, 4.5], [11.5, 6]),
      ...wall('metal', [3.75, 0.75], [3.75, 1.5]),
    ],
    devices: [
      ['calls', 'Work laptop', 10.9, 5.9], ['tv', 'Living room TV', 0.9, 5.7], ['phone', 'Phone in bed', 10.4, 1.4],
      ['camera', 'Baby monitor', 7.9, 6.4], ['smart', 'Kitchen speaker', 1.1, 1.3],
    ],
    rooms: [['Kitchen', 2.4, 2.4], ['Bath', 5, 1.6], ['Bedroom', 8, 1.9], ['Hall', 5.6, 3.8], ['Living room', 2.9, 5.6], ['Nursery', 6.8, 5.4], ['Study', 9.8, 4.6]],
  }),
  garden: () => makePlan({
    w: 16, h: 10, cable: 12, router: [1.4, 5.4], socket: [1.4, 4.9],
    segs: [
      ...box('brick', 1, 1, 10.5, 9),
      ...wall('brick', [1, 4.5], [10.5, 4.5]),
      ...wall('plaster', [4.5, 1], [4.5, 4.5]), ...wall('plaster', [7.5, 1], [7.5, 4.5]),
      ...wall('plaster', [1, 6], [6, 6]), ...wall('plaster', [6, 4.5], [6, 9]),
      ...box('plaster', 12.5, 2, 15.25, 5),
      ...wall('door', [1, 5], [1, 5.75]), ...wall('door', [3, 4.5], [3.75, 4.5]), ...wall('door', [5, 4.5], [5.75, 4.5]),
      ...wall('door', [8.5, 4.5], [9.25, 4.5]), ...wall('door', [6, 4.75], [6, 5.5]), ...wall('door', [3, 6], [3.75, 6]),
      ...wall('glass', [2, 1], [3.5, 1]), ...wall('glass', [8.25, 1], [9.75, 1]), ...wall('glass', [10.5, 6], [10.5, 8]),
      ...wall('glass', [2, 9], [4.5, 9]), ...wall('glass', [12.5, 2.5], [12.5, 3.5]), ...wall('door', [12.5, 3.75], [12.5, 4.5]),
      ...wall('metal', [10.25, 4.75], [10.25, 5.5]),
    ],
    devices: [
      ['calls', 'Office laptop', 14.6, 2.6], ['tv', 'Living room TV', 1.5, 7.6], ['phone', 'Phone in bed', 1.6, 1.6],
      ['game', 'Console', 9.9, 1.6], ['smart', 'Kitchen hub', 9.6, 8.5],
    ],
    rooms: [['Bedroom', 2.7, 2.8], ['Bath', 6, 2.8], ['Kids', 9, 3], ['Hall', 3.8, 5.3], ['Living room', 3.8, 7.5], ['Kitchen', 8, 6.8], ['Garden office', 14, 4]],
  }),
  office: () => makePlan({
    w: 20, h: 12.5, cable: 20, router: [1.9, 1.9], socket: [1.4, 1.9],
    segs: [
      ...box('brick', 1, 1, 19, 11.5), ...box('concrete', 8, 4.5, 11.5, 8),
      ...wall('plaster', [4, 1], [4, 4], [1, 4]), ...wall('plaster', [15, 1], [15, 11.5]),
      ...wall('plaster', [15, 4.5], [19, 4.5]), ...wall('plaster', [15, 8], [19, 8]),
      ...wall('door', [2.25, 4], [3, 4]), ...wall('door', [9.25, 8], [10.25, 8]), ...wall('door', [15, 3.25], [15, 4]),
      ...wall('door', [15, 6.75], [15, 7.5]), ...wall('door', [15, 8.5], [15, 9.25]),
      ...wall('glass', [15, 1.5], [15, 2.75]), ...wall('glass', [15, 5], [15, 6.25]), ...wall('glass', [15, 9.75], [15, 11]),
      ...wall('glass', [5, 1], [14, 1]), ...wall('glass', [2, 11.5], [14, 11.5]), ...wall('door', [1, 8.5], [1, 9.5]),
    ],
    devices: [
      ['calls', 'Sales desks', 12.9, 9.9], ['calls', 'Design desks', 5.4, 9.9], ['tv', 'Board room screen', 18.6, 2.7],
      ['calls', 'Call booth', 18.4, 6.3], ['camera', 'Door camera', 1.4, 8], ['phone', 'Break room', 18.2, 10.4],
    ],
    rooms: [['Store', 2.6, 2.9], ['Lifts', 9.8, 6], ['Open plan', 5.4, 6.2], ['Board room', 16.7, 1.7], ['Booths', 16.8, 5.6], ['Break room', 16.9, 9.1]],
  }),
  blank: (w, h) => makePlan({w, h, router: [w / 2, h / 2], socket: [1, h / 2], cable: 10, wallOnly: false}),
};
const TEMPLATE_KEYS = {
  flat: TEMPLATES.flat, garden: TEMPLATES.garden, office: TEMPLATES.office,
  'blank-s': () => TEMPLATES.blank(12, 7.5), 'blank-m': () => TEMPLATES.blank(16, 10), 'blank-l': () => TEMPLATES.blank(20, 12.5),
};
const SIZES = ['12x7.5', '16x10', '20x12.5'];

/* ---------- Small helpers ---------- */

const $ = id => document.getElementById(id);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const metres = v => `${v.toFixed(1).replace(/\.0$/, '')}\u00A0m`;
const dbm = v => `−${Math.abs(Math.round(v))} dBm`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const listWords = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function snapCell(v) { return (Math.floor(v / CELL + 1e-9) + 0.5) * CELL; }
const snapLine = v => Math.round(v / CELL) * CELL;
const inPlan = (p, plan, snap, pad = 0) => ({x: clamp(snap(p.x), pad, plan.w - pad), y: clamp(snap(p.y), pad, plan.h - pad)});
const newId = prefix => `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

function memo(fn) {
  let key = null;
  let value;
  return (...args) => {
    if (!key || args.some((a, i) => a !== key[i])) {
      value = fn(...args);
      key = args;
    }
    return value;
  };
}

function mixStops(stops, v) {
  if (v <= stops[0][0]) return stops[0].slice(1);
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const a = stops[i - 1];
      const b = stops[i];
      const k = (v - a[0]) / (b[0] - a[0]);
      return [1, 2, 3].map(c => Math.round(a[c] + (b[c] - a[c]) * k));
    }
  }
  return stops[stops.length - 1].slice(1);
}
const signalColour = v => mixStops(SIGNAL_STOPS, (Math.floor(v / BAND_STEP) + 0.5) * BAND_STEP);

/* ---------- Geometry ---------- */

/** Where p→q crosses segment s: {t, slant} or null. */
function crossing(px, py, qx, qy, s) {
  const rx = qx - px;
  const ry = qy - py;
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const den = rx * dy - ry * dx;
  if (Math.abs(den) < 1e-9) return null;
  const wx = s.x1 - px;
  const wy = s.y1 - py;
  const t = (wx * dy - wy * dx) / den;
  if (t <= 0 || t >= 1) return null;
  const u = (wx * ry - wy * rx) / den;
  if (u < 0 || u >= 1) return null;
  const cos = Math.abs(den) / (Math.hypot(rx, ry) * Math.hypot(dx, dy));
  return {t, slant: Math.min(MAX_SLANT, 1 / Math.max(cos, 1e-6))};
}

function pointToSegment(x, y, s) {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const t = clamp(((x - s.x1) * dx + (y - s.y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(x - s.x1 - dx * t, y - s.y1 - dy * t);
}

/** Doors and windows replace the stretch of wall they sit on. */
function cutOpenings(segs) {
  const openings = segs.filter(s => MATERIALS[s.m].opening);
  const solids = segs.filter(s => !MATERIALS[s.m].opening);
  const pieces = solids.flatMap(s => {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len2 = dx * dx + dy * dy;
    const len = Math.sqrt(len2);
    const along = (x, y) => ((x - s.x1) * dx + (y - s.y1) * dy) / len2;
    const off = (x, y) => Math.abs((x - s.x1) * dy - (y - s.y1) * dx) / len;
    const holes = openings
      .filter(o => off(o.x1, o.y1) < 0.02 && off(o.x2, o.y2) < 0.02)
      .map(o => [along(o.x1, o.y1), along(o.x2, o.y2)].sort((a, b) => a - b))
      .filter(([a, b]) => b > 0 && a < 1)
      .sort((a, b) => a[0] - b[0]);
    const kept = [];
    let from = 0;
    for (const [a, b] of holes) {
      if (a > from + 1e-6) kept.push([from, a]);
      from = Math.max(from, b);
    }
    if (from < 1 - 1e-6) kept.push([from, 1]);
    return kept.map(([a, b]) => ({...s, x1: s.x1 + dx * a, y1: s.y1 + dy * a, x2: s.x1 + dx * b, y2: s.y1 + dy * b}));
  });
  return [...pieces, ...openings];
}

/** Label connected squares; walls and openings separate them. */
function labelRegions(nx, ny, blockedRight, blockedDown) {
  const region = new Int32Array(nx * ny).fill(-1);
  const touchesEdge = [];
  let count = 0;
  for (let start = 0; start < region.length; start++) {
    if (region[start] !== -1) continue;
    const stack = [start];
    region[start] = count;
    let edge = false;
    while (stack.length) {
      const c = stack.pop();
      const x = c % nx;
      const y = (c - x) / nx;
      if (x === 0 || y === 0 || x === nx - 1 || y === ny - 1) edge = true;
      const next = [];
      if (x < nx - 1 && !blockedRight[c]) next.push(c + 1);
      if (x > 0 && !blockedRight[c - 1]) next.push(c - 1);
      if (y < ny - 1 && !blockedDown[c]) next.push(c + nx);
      if (y > 0 && !blockedDown[c - nx]) next.push(c - nx);
      for (const n of next) {
        if (region[n] === -1) {
          region[n] = count;
          stack.push(n);
        }
      }
    }
    touchesEdge.push(edge);
    count++;
  }
  return {region, touchesEdge};
}

/** Everything that depends only on the walls. */
const geometry = memo((segs, w, h) => {
  const nx = Math.round(w / CELL);
  const ny = Math.round(h / CELL);
  const cut = cutOpenings(segs);
  const solid = cut.filter(s => s.m !== 'door');
  const grid = list => {
    const right = new Uint8Array(nx * ny);
    const down = new Uint8Array(nx * ny);
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const cx = (x + 0.5) * CELL;
        const cy = (y + 0.5) * CELL;
        const c = y * nx + x;
        right[c] = list.some(s => crossing(cx - 1e-4, cy + 1e-5, cx + CELL + 1e-4, cy + 1e-5, s)) ? 1 : 0;
        down[c] = list.some(s => crossing(cx + 1e-5, cy - 1e-4, cx + 1e-5, cy + CELL + 1e-4, s)) ? 1 : 0;
      }
    }
    return {right, down};
  };
  const all = grid(cut);
  const hard = grid(solid);
  const {region, touchesEdge} = labelRegions(nx, ny, all.right, all.down);
  const indoors = new Uint8Array(nx * ny);
  let cells = [];
  for (let c = 0; c < region.length; c++) {
    if (!touchesEdge[region[c]]) {
      indoors[c] = 1;
      cells.push(c);
    }
  }
  const enclosed = cells.length * CELL * CELL >= 2;
  if (!enclosed) {
    indoors.fill(1);
    cells = Array.from(indoors, (_, i) => i);
  }
  const centre = c => ({x: (c % nx + 0.5) * CELL, y: (Math.floor(c / nx) + 0.5) * CELL});
  const stride = Math.ceil(cells.length / MAX_DEMAND);
  const demand = cells.filter((_, i) => i % stride === Math.floor(stride / 2)).map(centre);
  const nearWall = new Uint8Array(nx * ny);
  for (const c of cells) {
    const p = centre(c);
    nearWall[c] = cut.some(s => pointToSegment(p.x, p.y, s) <= WALL_REACH) ? 1 : 0;
  }
  return {nx, ny, cut, hard, region, indoors, cells, enclosed, centre, demand, nearWall};
});

const cellOf = (g, p) => clamp(Math.floor(p.y / CELL), 0, g.ny - 1) * g.nx + clamp(Math.floor(p.x / CELL), 0, g.nx - 1);

/** Dijkstra over the floor squares: cable length from the socket to everywhere. */
const cableMap = memo((g, socket) => {
  const {nx, ny, hard} = g;
  const dist = new Float64Array(nx * ny).fill(Infinity);
  const prev = new Int32Array(nx * ny).fill(-1);
  const right = c => !hard.right[c];
  const down = c => !hard.down[c];
  const neighbours = c => {
    const x = c % nx;
    const y = (c - x) / nx;
    const e = x < nx - 1 && right(c);
    const w = x > 0 && right(c - 1);
    const s = y < ny - 1 && down(c);
    const n = y > 0 && down(c - nx);
    const out = [];
    if (e) out.push([c + 1, 1]);
    if (w) out.push([c - 1, 1]);
    if (s) out.push([c + nx, 1]);
    if (n) out.push([c - nx, 1]);
    if (e && s && down(c + 1) && right(c + nx)) out.push([c + nx + 1, Math.SQRT2]);
    if (w && s && down(c - 1) && right(c + nx - 1)) out.push([c + nx - 1, Math.SQRT2]);
    if (e && n && down(c + 1 - nx) && right(c - nx)) out.push([c - nx + 1, Math.SQRT2]);
    if (w && n && down(c - 1 - nx) && right(c - nx - 1)) out.push([c - nx - 1, Math.SQRT2]);
    return out;
  };
  const start = cellOf(g, socket);
  dist[start] = 0;
  const heap = [[0, start]];
  while (heap.length) {
    const [d, c] = heapPop(heap);
    if (d > dist[c]) continue;
    for (const [n, steps] of neighbours(c)) {
      const nd = d + steps * CELL;
      if (nd < dist[n] - 1e-9) {
        dist[n] = nd;
        prev[n] = c;
        heapPush(heap, [nd, n]);
      }
    }
  }
  return {dist, prev};
});

function heapPush(heap, item) {
  let i = heap.push(item) - 1;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (heap[parent][0] <= heap[i][0]) break;
    [heap[parent], heap[i]] = [heap[i], heap[parent]];
    i = parent;
  }
}

function heapPop(heap) {
  const top = heap[0];
  const last = heap.pop();
  if (!heap.length) return top;
  heap[0] = last;
  let i = 0;
  for (;;) {
    const l = 2 * i + 1;
    const r = l + 1;
    let m = i;
    if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
    if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
    if (m === i) return top;
    [heap[m], heap[i]] = [heap[i], heap[m]];
    i = m;
  }
}

function cablePath(g, cables, p) {
  const path = [];
  for (let c = cellOf(g, p); c !== -1 && path.length < 4000; c = cables.prev[c]) path.push(g.centre(c));
  return path;
}

/* ---------- Radio model ---------- */

/** Flat numeric wall table for one band, so the inner loop stays quick. */
const wallTable = memo((cut, band) => {
  const i = BANDS[band].i;
  return Float64Array.from(cut.flatMap(s => {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    return [s.x1, s.y1, dx, dy, Math.hypot(dx, dy), MATERIALS[s.m].loss[i]];
  }));
});

const airLoss = (band, d) => 10 * BANDS[band].n * Math.log10(Math.max(d, 0.5));

/** Signal in dBm at (qx,qy) from a transmitter at (px,py). Same maths as trace(). */
function signalAt(table, band, px, py, qx, qy) {
  const rx = qx - px;
  const ry = qy - py;
  const dist = Math.hypot(rx, ry);
  let loss = airLoss(band, dist);
  for (let k = 0; k < table.length; k += 6) {
    const dx = table[k + 2];
    const dy = table[k + 3];
    const den = rx * dy - ry * dx;
    if (den < 1e-9 && den > -1e-9) continue;
    const wx = table[k] - px;
    const wy = table[k + 1] - py;
    const t = (wx * dy - wy * dx) / den;
    if (t <= 0 || t >= 1) continue;
    const u = (wx * ry - wy * rx) / den;
    if (u < 0 || u >= 1) continue;
    const slant = (dist * table[k + 4]) / Math.abs(den);
    loss += table[k + 5] * (slant > MAX_SLANT ? MAX_SLANT : slant);
  }
  return BANDS[band].at1m - loss;
}

const sources = plan => [{...plan.router, label: 'router'}, ...(plan.node ? [{...plan.node, label: 'node'}] : [])];

/** Best signal at a point, with the list of things that weakened it. */
function trace(plan, p) {
  const g = geometry(plan.segs, plan.w, plan.h);
  const table = wallTable(g.cut, plan.band);
  const best = sources(plan)
    .map(s => ({s, v: signalAt(table, plan.band, s.x, s.y, p.x, p.y)}))
    .reduce((a, b) => (b.v > a.v ? b : a));
  const {s} = best;
  const hits = g.cut
    .map(seg => ({seg, hit: crossing(s.x, s.y, p.x, p.y, seg)}))
    .filter(h => h.hit)
    .sort((a, b) => a.hit.t - b.hit.t)
    .map(({seg, hit}) => ({
      m: seg.m, loss: MATERIALS[seg.m].loss[BANDS[plan.band].i] * hit.slant,
      x: s.x + (p.x - s.x) * hit.t, y: s.y + (p.y - s.y) * hit.t,
    }));
  const distance = Math.hypot(p.x - s.x, p.y - s.y);
  return {from: s, to: p, value: best.v, distance, air: airLoss(plan.band, distance), hits};
}

const areaQuality = v => clamp((v + 82) / 27, 0, 1); // 0 at -82 dBm, 1 at -55 dBm
/** Full marks for enough signal; being short costs a clear step, so the search favours fixing devices outright. */
const deviceQuality = (v, need) => (v >= need ? 1 : SHORT_CAP * clamp((v - need + 20) / 20, 0, 1));

function combine(areaSum, areaCount, devSum, devMin, devCount) {
  const area = areaCount ? areaSum / areaCount : 0;
  if (!devCount) return 100 * area;
  return 100 * (0.6 * (0.5 * devSum / devCount + 0.5 * devMin) + 0.4 * area);
}

function scoreOf(plan) {
  const g = geometry(plan.segs, plan.w, plan.h);
  const table = wallTable(g.cut, plan.band);
  const src = sources(plan);
  const strongest = p => Math.max(...src.map(s => signalAt(table, plan.band, s.x, s.y, p.x, p.y)));
  const area = g.demand.reduce((sum, p) => sum + areaQuality(strongest(p)), 0);
  const q = plan.devices.map(d => deviceQuality(strongest(d), KINDS[d.kind].need));
  return combine(area, g.demand.length, q.reduce((a, b) => a + b, 0), Math.min(1, ...q), q.length);
}

const signalFor = (plan, d) => trace(plan, d).value;
const shortDevices = plan => plan.devices.filter(d => signalFor(plan, d) < KINDS[d.kind].need);

/* ---------- Search ---------- */

const pause = () => new Promise(resolve => setTimeout(resolve, 0));

/** Try every allowed router spot, then every router and node pair. Returns null if superseded. */
async function runSearch(plan, isCurrent) {
  const g = geometry(plan.segs, plan.w, plan.h);
  const table = wallTable(g.cut, plan.band);
  const {dist} = cableMap(g, plan.socket);
  const {band} = plan;
  const needs = plan.devices.map(d => KINDS[d.kind].need);
  const nA = g.demand.length;
  const nD = plan.devices.length;
  const onCoarse = c => c % g.nx % 2 === 0 && Math.floor(c / g.nx) % 2 === 0;
  const spots = g.cells.length > MAX_FINE_SPOTS ? g.cells.filter(onCoarse) : g.cells;
  const placeable = c => !plan.wallOnly || g.nearWall[c] === 1;
  const reachable = c => placeable(c) && dist[c] <= plan.cable + 1e-9;
  const map = new Float32Array(g.nx * g.ny).fill(-1);
  const rows = new Map();
  let deadline = performance.now() + SLICE_MS;
  const breathe = async () => {
    if (performance.now() < deadline) return true;
    await pause();
    deadline = performance.now() + SLICE_MS;
    return isCurrent();
  };

  const rowFor = c => {
    const p = g.centre(c);
    const row = new Float32Array(nA + nD);
    for (let i = 0; i < nA; i++) row[i] = areaQuality(signalAt(table, band, p.x, p.y, g.demand[i].x, g.demand[i].y));
    for (let i = 0; i < nD; i++) row[nA + i] = deviceQuality(signalAt(table, band, p.x, p.y, plan.devices[i].x, plan.devices[i].y), needs[i]);
    return row;
  };
  const scoreRows = (a, b) => {
    let area = 0;
    let sum = 0;
    let min = 1;
    for (let i = 0; i < nA; i++) area += a[i] > b[i] ? a[i] : b[i];
    for (let i = nA; i < nA + nD; i++) {
      const q = a[i] > b[i] ? a[i] : b[i];
      sum += q;
      if (q < min) min = q;
    }
    return combine(area, nA, sum, min, nD);
  };

  let one = null;
  let tried = 0;
  for (const c of spots) {
    const row = rowFor(c);
    const score = scoreRows(row, row);
    map[c] = score;
    rows.set(c, row);
    if (reachable(c)) {
      tried++;
      const rank = score - dist[c] * 1e-3; // prefer the shorter cable on a near tie
      if (!one || rank > one.rank) one = {c, score, rank, row};
    }
    if (!(await breathe())) return null;
  }

  let two = null;
  let pairs = 0;
  if (one) {
    const coarse = [...rows].filter(([c]) => onCoarse(c));
    const nodes = coarse.filter(([c]) => placeable(c));
    const routers = [[one.c, one.row], ...nodes.filter(([c]) => reachable(c) && c !== one.c)];
    const tryPair = (rc, nc) => {
      if (nc === rc) return;
      const rp = g.centre(rc);
      const np = g.centre(nc);
      if (signalAt(table, band, rp.x, rp.y, np.x, np.y) < LINK_MIN) return;
      pairs++;
      const score = scoreRows(rows.get(rc), rows.get(nc));
      if (!two || score > two.score + 1e-6) two = {rc, nc, score};
    };
    for (const [rc] of routers) {
      for (const [nc] of nodes) tryPair(rc, nc);
      if (!(await breathe())) return null;
    }
    // The pair sweep uses a 50 cm grid; now slide each box over the full grid in turn.
    for (let pass = 0; two && pass < REFINE_PASSES; pass++) {
      const {rc, nc} = two;
      for (const c of spots) if (placeable(c)) tryPair(rc, c);
      const node = two.nc;
      for (const c of spots) if (reachable(c)) tryPair(c, node);
      if (two.rc === rc && two.nc === nc) break;
      if (!(await breathe())) return null;
    }
  }
  return {
    map, tried, pairs, fine: spots === g.cells,
    one: one && {router: g.centre(one.c), node: null, score: one.score, cable: dist[one.c]},
    two: two && {router: g.centre(two.rc), node: g.centre(two.nc), score: two.score, cable: dist[two.rc]},
  };
}

/* ---------- State ---------- */

let plan = TEMPLATES.flat();
let past = [];
let future = [];
const ui = {
  tool: 'move', layer: 'signal', material: 'plaster', kind: 'calls', roomName: 'Bedroom',
  selected: null, probe: null, drag: null, cursor: null, keyStart: null, glide: null,
  search: null, searching: false, searchKey: null, searchToken: 0, fromTemplate: 'flat',
};

function commit(next) {
  if (next === plan) return;
  past = [...past, plan].slice(-LIMITS.history);
  future = [];
  plan = next;
  afterChange();
}

function afterChange() {
  save();
  scheduleSearch();
  render();
}

function timeTravel(from, to) {
  if (!from.length) return [from, to];
  stopGlide();
  const next = from[from.length - 1];
  const moved = [from.slice(0, -1), [...to, plan]];
  plan = next;
  ui.selected = null;
  afterChange();
  return moved;
}
function undo() { [past, future] = timeTravel(past, future); render(); }
function redo() { [future, past] = timeTravel(future, past); render(); }

const patchItem = (list, id, patch) => list.map(o => (o.id === id ? {...o, ...patch} : o));

/* ---------- Saving and sharing ---------- */

function cleanPlan(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const {w, h} = raw;
  if (!SIZES.includes(`${w}x${h}`)) return null;
  const num = (v, max) => (Number.isFinite(v) ? clamp(v, 0, max) : null);
  const name = v => (typeof v === 'string' ? v.slice(0, LIMITS.name) : '');
  const point = p => {
    if (!p || num(p.x, w) === null || num(p.y, h) === null) return null;
    return {x: clamp(snapCell(p.x), CELL / 2, w - CELL / 2), y: clamp(snapCell(p.y), CELL / 2, h - CELL / 2)};
  };
  const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
  const router = point(raw.router);
  const socket = point(raw.socket);
  if (!router || !socket || !Object.hasOwn(BANDS, raw.band)) return null;
  const segs = arr(raw.segs, LIMITS.segs)
    .filter(s => s && Object.hasOwn(MATERIALS, s.m) && [s.x1, s.x2].every(v => num(v, w) !== null) && [s.y1, s.y2].every(v => num(v, h) !== null))
    .map(s => ({m: s.m, x1: snapLine(num(s.x1, w)), y1: snapLine(num(s.y1, h)), x2: snapLine(num(s.x2, w)), y2: snapLine(num(s.y2, h))}))
    .filter(s => s.x1 !== s.x2 || s.y1 !== s.y2);
  const devices = arr(raw.devices, LIMITS.devices)
    .filter(d => d && Object.hasOwn(KINDS, d.kind) && point(d))
    .map(d => ({kind: d.kind, name: name(d.name) || KINDS[d.kind].name, ...point(d)}));
  const rooms = arr(raw.rooms, LIMITS.rooms).filter(r => r && point(r)).map(r => ({name: name(r.name) || 'Room', ...point(r)}));
  return {
    w, h, band: Number(raw.band), cable: Math.round(num(raw.cable, 30) || 10), wallOnly: raw.wallOnly !== false,
    router, socket, node: raw.node ? point(raw.node) : null,
    segs: withIds(segs, 's'), devices: withIds(devices, 'd'), rooms: withIds(rooms, 'r'),
  };
}

function encodePlan(p) {
  const bytes = new TextEncoder().encode(JSON.stringify(p, (k, v) => (k === 'id' ? undefined : v)));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodePlan(text) {
  try {
    const bytes = Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    return cleanPlan(JSON.parse(new TextDecoder().decode(bytes)));
  } catch (err) {
    console.warn('Signalnook: could not read that shared plan.', err);
    return null;
  }
}

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({plan, from: ui.fromTemplate}));
  } catch (err) {
    console.warn('Signalnook: this browser did not save the plan.', err);
  }
}

function loadInitial() {
  const shared = location.hash.startsWith('#p=') ? location.hash.slice(3) : '';
  if (shared) {
    const found = decodePlan(shared);
    history.replaceState(null, '', location.pathname + location.search);
    if (found) {
      ui.fromTemplate = '';
      return found;
    }
    toast('That link was damaged, so here is the example plan.');
    return TEMPLATES.flat();
  }
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    const found = saved && cleanPlan(saved.plan);
    if (found) {
      ui.fromTemplate = Object.hasOwn(TEMPLATE_KEYS, saved.from) ? saved.from : '';
      return found;
    }
  } catch (err) {
    console.warn('Signalnook: saved plan could not be read.', err);
  }
  return TEMPLATES.flat();
}

let toastTimer = 0;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

async function copyLink() {
  const url = `${location.href.split('#')[0]}#p=${encodePlan(plan)}`;
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copied. It holds the whole plan.');
  } catch (err) {
    console.warn('Signalnook: clipboard unavailable.', err);
    history.replaceState(null, '', url);
    toast('Copying is blocked here. The link is now in your address bar.');
  }
}

/* ---------- Search scheduling ---------- */

let searchTimer = 0;
function scheduleSearch(delay = 180) {
  const key = [plan.segs, plan.devices, plan.socket, plan.band, plan.cable, plan.wallOnly, plan.w];
  if (ui.searchKey && key.every((v, i) => v === ui.searchKey[i])) return;
  ui.searchKey = key;
  ui.searching = true;
  const token = ++ui.searchToken;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    try {
      const found = await runSearch(plan, () => token === ui.searchToken);
      if (!found || token !== ui.searchToken) return;
      ui.search = found;
    } catch (err) {
      console.error('Signalnook: search failed.', err);
      ui.search = null;
    }
    ui.searching = false;
    render();
  }, delay);
}

/* ---------- Gliding to a suggestion ---------- */

function stopGlide() {
  if (ui.glide) cancelAnimationFrame(ui.glide.raf);
  ui.glide = null;
}

function applyOption(option) {
  stopGlide();
  const from = {router: plan.router, node: plan.node || option.router};
  const target = {...plan, router: option.router, node: option.node};
  ui.selected = null;
  ui.probe = null;
  if (reducedMotion()) {
    commit(target);
    return;
  }
  const began = performance.now();
  const lerp = (a, b, k) => ({x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k});
  const view = k => ({...target, router: lerp(from.router, target.router, k), node: target.node && lerp(from.node, target.node, k)});
  const step = now => {
    const k = clamp((now - began) / GLIDE_MS, 0, 1);
    const eased = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
    if (k === 1) ui.glide = null;
    else ui.glide = {plan: view(eased), raf: requestAnimationFrame(step)};
    render();
  };
  ui.glide = {plan: view(0), raf: requestAnimationFrame(step)};
  commit(target);
}

const shown = () => (ui.glide ? ui.glide.plan : plan);

/* ---------- Words ---------- */

function roomAt(p) {
  const g = geometry(plan.segs, plan.w, plan.h);
  if (!g.enclosed) return '';
  const region = g.region[cellOf(g, p)];
  const room = plan.rooms.find(r => g.region[cellOf(g, r)] === region);
  return room ? room.name : '';
}

function headline() {
  const g = geometry(plan.segs, plan.w, plan.h);
  const {search} = ui;
  if (!plan.segs.length) return ['Draw your walls to begin.', 'Choose Draw, pick a material and drag on the plan. Doors and windows go on top of walls.'];
  if (!search) return ['Checking every spot…', 'This takes a moment on large plans.'];
  const note = g.enclosed ? '' : ' Your outer walls have a gap, so the whole sheet counts as floor.';
  if (!search.one) return ['No spot fits your limits.', `Try a longer cable, or untick the wall rule.${note}`];
  const now = shortDevices(plan);
  const after = shortDevices({...plan, ...search.one});
  const withNode = search.two ? shortDevices({...plan, ...search.two}) : after;
  const moved = Math.hypot(search.one.router.x - plan.router.x, search.one.router.y - plan.router.y);
  const room = roomAt(search.one.router);
  const where = `Best spot for one router: ${room ? `${room}, ` : ''}${metres(search.one.cable)} of cable from the socket.${note}`;
  const total = plan.devices.length;
  const shortNow = `Right now ${now.length} of ${total} fall short. `;
  const names = list => listWords(list.map(d => d.name));
  if (!now.length) {
    if (plan.node) return [total ? 'Every device has enough signal.' : 'Router and node are both at work.', after.length || !total ? where : `One router in the right spot could do this without the node. ${where}`];
    if (moved < 0.3) return [total ? 'Every device has enough signal.' : 'The router is in its best spot.', `This is the best spot your cable allows.${note}`];
    return [total ? 'Every device has enough signal already.' : `Moving the router ${metres(moved)} covers more of the floor.`, where];
  }
  if (!after.length) return [`Move the router ${metres(moved)} and every device has enough signal.`, shortNow + where];
  if (!withNode.length) return [`One router can't cover ${names(after)}. A mesh node can.`, shortNow + where];
  return [`${names(withNode)} will struggle wherever you put the router.`, `${shortNow}Try another band, a longer cable, or run a network cable to it. ${note}`];
}

/* ---------- Rendering ---------- */

let queued = false;
function render() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    draw();
  });
}

const unitsPerPx = () => (plan.w * UNITS) / Math.max(1, $('overlay').clientWidth);

function draw() {
  const view = shown();
  $('plan').style.aspectRatio = `${plan.w} / ${plan.h}`;
  drawHeat(view);
  drawOverlay(view);
  drawOptions();
  drawChrome();
  drawChoices(view);
  drawDevices(view);
  drawBudget(view);
}

const heatCanvas = document.createElement('canvas');
heatCanvas.width = HEAT_W;
heatCanvas.height = HEAT_H;

const paintSignal = memo((segs, w, h, band, router, node) => {
  const g = geometry(segs, w, h);
  const table = wallTable(g.cut, band);
  const image = new ImageData(HEAT_W, HEAT_H);
  const src = [router, node].filter(Boolean);
  const palette = new Map();
  const step = w / HEAT_W;
  for (let j = 0; j < HEAT_H; j++) {
    const y = (j + 0.4871) * step; // just off centre, so no ray runs exactly through a wall joint
    for (let i = 0; i < HEAT_W; i++) {
      const x = (i + 0.5137) * step;
      let v = -200;
      for (const s of src) v = Math.max(v, signalAt(table, band, s.x, s.y, x, y));
      const key = Math.floor(v / BAND_STEP);
      if (!palette.has(key)) palette.set(key, signalColour(v));
      const rgb = palette.get(key);
      const k = (j * HEAT_W + i) * 4;
      image.data[k] = rgb[0];
      image.data[k + 1] = rgb[1];
      image.data[k + 2] = rgb[2];
      image.data[k + 3] = g.indoors[Math.floor(y / CELL) * g.nx + Math.floor(x / CELL)] ? 255 : 74;
    }
  }
  return image;
});

const paintSpots = memo((g, search, cables, cable, wallOnly) => {
  const image = new ImageData(HEAT_W, HEAT_H);
  const values = Array.from(search.map).filter(v => v >= 0);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const step = (g.nx * CELL) / HEAT_W;
  for (let j = 0; j < HEAT_H; j++) {
    for (let i = 0; i < HEAT_W; i++) {
      let cx = Math.floor(((i + 0.5) * step) / CELL);
      let cy = Math.floor(((j + 0.5) * step) / CELL);
      const c = cy * g.nx + cx;
      if (!g.indoors[c]) continue;
      if (!search.fine) { cx -= cx % 2; cy -= cy % 2; }
      const v = search.map[cy * g.nx + cx];
      const score = v >= 0 ? v : search.map[c];
      if (score < 0) continue;
      const allowed = cables.dist[c] <= cable + 1e-9 && (!wallOnly || g.nearWall[c]);
      const rgb = mixStops(SPOT_STOPS, ((score - lo) / (hi - lo || 1)) ** 1.4);
      image.data.set([...rgb, allowed ? 255 : 88], (j * HEAT_W + i) * 4);
    }
  }
  return image;
});

function heatImage(view) {
  if (ui.layer === 'spots' && ui.search && !ui.searching) {
    const g = geometry(plan.segs, plan.w, plan.h);
    return paintSpots(g, ui.search, cableMap(g, plan.socket), plan.cable, plan.wallOnly);
  }
  return paintSignal(view.segs, view.w, view.h, view.band, view.router, view.node);
}

function paintHeatTo(ctx, width, height, view) {
  heatCanvas.getContext('2d').putImageData(heatImage(view), 0, 0);
  ctx.fillStyle = '#160B22';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(heatCanvas, 0, 0, width, height);
}

function drawHeat(view) {
  const canvas = $('heat');
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.round(canvas.clientWidth * ratio);
  const height = Math.round(canvas.clientHeight * ratio);
  if (!width || !height) return;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  paintHeatTo(canvas.getContext('2d'), width, height, view);
}

const px = v => +(v * UNITS).toFixed(1);

function doorLeaf(s) {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const r = px(Math.hypot(dx, dy));
  const ex = s.x1 - dy;
  const ey = s.y1 + dx;
  return `<path class="leaf" d="M${px(s.x2)} ${px(s.y2)}A${r} ${r} 0 0 1 ${px(ex)} ${px(ey)}L${px(s.x1)} ${px(s.y1)}"/>`;
}

function wallMarkup(view) {
  const g = geometry(view.segs, view.w, view.h);
  const line = (s, cls, extra = '') => `<line class="${cls}" x1="${px(s.x1)}" y1="${px(s.y1)}" x2="${px(s.x2)}" y2="${px(s.y2)}"${extra}/>`;
  const casing = g.cut.map(s => line(s, `case m-${s.m}`)).join('');
  const core = g.cut.map(s => (s.m === 'door' ? doorLeaf(s) : '') + line(s, `core m-${s.m}`)).join('');
  const hits = view.segs.map(s => line(s, 'hit', ` data-type="seg" data-id="${s.id}"`)).join('');
  return casing + core + hits;
}

function pinMarkup(type, id, p, icon, name, state, u, showName) {
  const selected = ui.selected && ui.selected.type === type && ui.selected.id === id;
  const label = showName || selected ? `<text y="${p.y > plan.h - 0.9 ? -20 : 27}">${esc(name)}</text>` : '';
  return `<g class="pin ${type} ${state} ${selected ? 'selected' : ''}" data-type="${type}" data-id="${id}" tabindex="0" role="button"
    aria-label="${esc(name)}${state === 'short' ? ', short of signal' : ''}. Arrow keys move it."
    transform="translate(${px(p.x)} ${px(p.y)}) scale(${u.toFixed(3)})">
    <circle class="touch" r="20"/><circle class="disc" r="13"/><path transform="translate(-8 -8)" d="${icon}"/>${label}</g>`;
}

function rayMarkup(view, u) {
  const target = probeTarget(view);
  if (!target || ui.layer === 'spots') return '';
  const t = trace(view, target.p);
  const marks = t.hits.map(h => `<g transform="translate(${px(h.x)} ${px(h.y)}) scale(${u.toFixed(3)})"><circle r="3.500"/></g>`).join('');
  return `<g class="ray"><line class="under" x1="${px(t.from.x)}" y1="${px(t.from.y)}" x2="${px(t.to.x)}" y2="${px(t.to.y)}"/>
    <line x1="${px(t.from.x)}" y1="${px(t.from.y)}" x2="${px(t.to.x)}" y2="${px(t.to.y)}"/>${marks}</g>`;
}

function ghostMarkup(u) {
  const best = ui.search && !ui.searching && !ui.glide && ui.search.one;
  if (!best || plan.node || Math.hypot(best.router.x - plan.router.x, best.router.y - plan.router.y) < 0.3) return '';
  return `<g class="ghost" transform="translate(${px(best.router.x)} ${px(best.router.y)}) scale(${u.toFixed(3)})"><circle r="15"/><text y="29">Best spot</text></g>`;
}

function draftMarkup(u) {
  const parts = [];
  const start = ui.drag && ui.drag.type === 'draw' ? ui.drag.start : ui.keyStart;
  const end = ui.drag && ui.drag.type === 'draw' ? ui.drag.end : ui.cursor;
  if (start && end) {
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    parts.push(`<line class="draft" x1="${px(start.x)}" y1="${px(start.y)}" x2="${px(end.x)}" y2="${px(end.y)}"/>
      <g class="measure" transform="translate(${px((start.x + end.x) / 2)} ${px((start.y + end.y) / 2)}) scale(${u.toFixed(3)})"><text y="-10">${length.toFixed(2)} m</text></g>`);
  }
  if (ui.cursor) parts.push(`<g class="cursor" transform="translate(${px(ui.cursor.x)} ${px(ui.cursor.y)}) scale(${u.toFixed(3)})"><path d="M-12 0H12M0-12V12"/></g>`);
  if (ui.selected && ui.selected.type === 'seg') {
    const s = plan.segs.find(o => o.id === ui.selected.id);
    if (s) {
      parts.push(`<line class="chosen" x1="${px(s.x1)}" y1="${px(s.y1)}" x2="${px(s.x2)}" y2="${px(s.y2)}"/>`);
      [1, 2].forEach(n => parts.push(`<g class="handle" data-type="end" data-id="${s.id}" data-end="${n}" transform="translate(${px(s[`x${n}`])} ${px(s[`y${n}`])}) scale(${u.toFixed(3)})"><circle class="touch" r="16"/><circle r="6"/></g>`));
    }
  }
  return parts.join('');
}

function drawOverlay(view) {
  const svg = $('overlay');
  const u = unitsPerPx();
  const wide = svg.clientWidth >= 620;
  const g = geometry(view.segs, view.w, view.h);
  const cables = cableMap(g, view.socket);
  const reach = cables.dist[cellOf(g, view.router)];
  const path = ui.glide ? [] : cablePath(g, cables, view.router);
  const tooLong = reach > view.cable;
  const focused = document.activeElement && svg.contains(document.activeElement) && document.activeElement.dataset;
  const focusKey = focused && focused.type ? `[data-type="${focused.type}"][data-id="${focused.id}"]` : '';
  const pins = view.devices.map(d => {
    const short = signalFor(view, d) < KINDS[d.kind].need;
    return pinMarkup('device', d.id, d, KINDS[d.kind].icon, d.name, short ? 'short' : 'enough', u, wide);
  }).join('');
  svg.setAttribute('viewBox', `0 0 ${view.w * UNITS} ${view.h * UNITS}`);
  svg.dataset.tool = ui.tool;
  svg.style.setProperty('--u', u);
  const pulse = p => `<g class="pulse" transform="translate(${px(p.x)} ${px(p.y)}) scale(${u.toFixed(3)})"><circle r="14"/></g>`;
  svg.innerHTML = `
    <defs><pattern id="dots" width="100" height="100" patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r="${(1.1 * u).toFixed(2)}"/><circle cx="100" cy="0" r="${(1.1 * u).toFixed(2)}"/><circle cx="0" cy="100" r="${(1.1 * u).toFixed(2)}"/><circle cx="100" cy="100" r="${(1.1 * u).toFixed(2)}"/></pattern></defs>
    <rect class="dots" width="100%" height="100%" fill="url(#dots)"/>
    ${path.length > 1 ? `<polyline class="cable ${tooLong ? 'long' : ''}" points="${path.map(p => `${px(p.x)},${px(p.y)}`).join(' ')}"/>` : ''}
    <g class="walls">${wallMarkup(view)}</g>
    ${view.rooms.map(r => `<g class="room ${ui.selected && ui.selected.id === r.id && ui.selected.type === 'room' ? 'selected' : ''}" data-type="room" data-id="${r.id}" transform="translate(${px(r.x)} ${px(r.y)}) scale(${(wide ? u : u * 0.75).toFixed(3)})"><text>${esc(r.name)}</text></g>`).join('')}
    ${rayMarkup(view, u)}${ghostMarkup(u)}
    ${pulse(view.router)}${view.node ? pulse(view.node) : ''}
    ${pins}
    ${pinMarkup('socket', 'socket', view.socket, ICONS.socket, 'Line socket', '', u, false)}
    ${view.node ? pinMarkup('node', 'node', view.node, ICONS.node, 'Mesh node', '', u, wide) : ''}
    ${pinMarkup('router', 'router', view.router, ICONS.router, 'Router', '', u, wide)}
    ${draftMarkup(u)}`;
  if (focusKey) {
    const again = svg.querySelector(focusKey);
    if (again) again.focus({preventScroll: true});
  }
}

function setPressed(groupId, attr, value) {
  $(groupId).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset[attr] === String(value))));
}

function setHtml(el, html) {
  if (el.dataset.html === html) return;
  el.innerHTML = html;
  el.dataset.html = html;
}

function drawChrome() {
  setPressed('tools', 'tool', ui.tool);
  setPressed('layers', 'layer', ui.layer);
  setPressed('bands', 'band', plan.band);
  $('undo').disabled = !past.length;
  $('redo').disabled = !future.length;
  $('template').value = ui.fromTemplate;
  $('cable').value = plan.cable;
  $('cable-out').textContent = `${plan.cable} m`;
  $('wall-only').checked = plan.wallOnly;
  $('has-node').checked = Boolean(plan.node);
  const [title, sub] = headline();
  if (!ui.searching || !ui.search) {
    $('headline').textContent = title;
    $('subline').textContent = sub;
  }
  const ramp = (stops, lo, hi) => `linear-gradient(90deg, ${Array.from({length: 13}, (_, i) => `rgb(${mixStops(stops, lo + ((hi - lo) * i) / 12).join(' ')})`).join(', ')})`;
  setHtml($('legend'), ui.layer === 'signal'
    ? `<span class="ramp" style="background:${ramp(SIGNAL_STOPS, -90, -34)}"></span><span class="ticks"><span>No signal</span><span>Browsing</span><span>Video calls</span><span>Full speed</span></span>`
    : `<span class="ramp" style="background:${ramp(SPOT_STOPS, 0, 1)}"></span><span class="ticks"><span>Worst place for the router</span><span>Best place. Faded squares break your limits</span></span>`);
}

/** Contextual row: the selected item's settings, or the current tool's. */
function drawOptions() {
  const el = $('options');
  const key = JSON.stringify([ui.tool, ui.selected, ui.material, ui.kind, ui.selected && selectedItem() && {...selectedItem(), x: 0, y: 0, x1: 0, x2: 0, y1: 0, y2: 0, name: ''}]);
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  const choose = (attr, entries, value) => `<div class="chips" role="group">${entries.map(([k, o]) => `<button type="button" data-${attr}="${k}" aria-pressed="${k === value}">${attr.endsWith('material') ? `<i class="swatch m-${k}"></i>` : ''}${esc(o.name)}</button>`).join('')}</div>`;
  const item = selectedItem();
  const remove = '<button type="button" class="quiet" data-delete>Delete</button>';
  if (item && ui.selected.type === 'seg') el.innerHTML = choose('set-material', Object.entries(MATERIALS), item.m) + remove;
  else if (item && ui.selected.type === 'device') {
    el.innerHTML = `<label class="field"><span>Name</span><input id="item-name" maxlength="${LIMITS.name}" value="${esc(item.name)}"></label>
      <label class="field"><span>Type</span><select id="item-kind">${Object.entries(KINDS).map(([k, o]) => `<option value="${k}" ${k === item.kind ? 'selected' : ''}>${o.name}, needs ${dbm(o.need)}</option>`).join('')}</select></label>${remove}`;
  } else if (item && ui.selected.type === 'room') {
    el.innerHTML = `<label class="field"><span>Room name</span><input id="item-name" maxlength="${LIMITS.name}" value="${esc(item.name)}"></label>${remove}`;
  } else if (ui.tool === 'draw') el.innerHTML = choose('material', Object.entries(MATERIALS), ui.material);
  else if (ui.tool === 'device') el.innerHTML = choose('kind', Object.entries(KINDS), ui.kind);
  else {
    const hints = {
      move: 'Drag the router or any pin. Point at the plan to see what the walls take.',
      room: 'Click inside a room to name it.',
      erase: 'Click a wall, device or room name to remove it.',
    };
    el.innerHTML = `<p>${hints[ui.tool]}</p>`;
  }
}

function drawChoices(view) {
  const {search} = ui;
  const now = scoreOf(view);
  const same = o => o && Math.hypot(o.router.x - plan.router.x, o.router.y - plan.router.y) < 0.01
    && (o.node ? Boolean(plan.node) && Math.hypot(o.node.x - plan.node.x, o.node.y - plan.node.y) < 0.01 : !plan.node);
  const row = (name, score, detail, button, cls = '') => `<div class="choice ${cls}">
    <span class="what">${name}<small>${detail}</small></span>
    <b>${score === null ? '–' : Math.round(score)}</b>
    <span class="meter"><i style="width:${score === null ? 0 : score.toFixed(1)}%"></i></span>${button}</div>`;
  const shortText = p => {
    const n = shortDevices(p).length;
    if (!p.devices.length) return 'Floor coverage only';
    return n ? `${plural(n, 'device')} short of signal` : 'Every device has enough';
  };
  const option = (key, name, verb, none) => {
    const o = search && search[key];
    if (!o) return row(name, null, search ? none : 'Checking…', '');
    const button = same(o) ? '<em>In place</em>' : `<button type="button" data-apply="${key}" ${ui.searching ? 'disabled' : ''}>${verb}</button>`;
    return row(name, o.score, shortText({...plan, ...o}), button, ui.searching ? 'stale' : '');
  };
  setHtml($('choices'),
    row(plan.node ? 'Router and node now' : 'Where it is now', now, shortText(view), '', 'now')
    + option('one', 'Best spot, one router', 'Move it', 'No spot fits your limits')
    + option('two', 'Best spots, router and node', plan.node ? 'Move both' : 'Try it', 'No node position links up'));
  $('searched').textContent = search && !ui.searching
    ? `Tried ${plural(search.tried, 'router spot')} and ${search.pairs.toLocaleString('en')} router and node pairs. Scores are out of 100.`
    : 'Checking every spot…';
}

function drawDevices(view) {
  const html = view.devices.map(d => {
    const v = signalFor(view, d);
    const {need} = KINDS[d.kind];
    const gap = Math.max(1, need - Math.round(v));
    const pos = x => clamp(((x + 90) / 56) * 100, 0, 100).toFixed(1);
    return `<li class="${v < need ? 'short' : 'enough'}"><button type="button" data-device="${d.id}">
      <span class="dname">${esc(d.name)}</span><span class="dval">${dbm(v)}</span>
      <span class="gauge" aria-hidden="true"><i style="width:${pos(v)}%"></i><u style="left:${pos(need)}%"></u></span>
      <span class="dstate">${v < need ? `${gap} dB short` : 'Enough'}</span></button></li>`;
  }).join('');
  setHtml($('devices'), html || '<li class="none">No devices yet. Choose Device and click the plan where you need signal.</li>');
}

/** What the breakdown describes: the hovered point, the selected device, or the worst device. */
function probeTarget(view) {
  if (ui.probe) return {p: ui.probe, name: roomAt(ui.probe) || 'This point'};
  if (ui.selected && ui.selected.type === 'device') {
    const d = view.devices.find(o => o.id === ui.selected.id);
    if (d) return {p: d, name: d.name};
  }
  if (!view.devices.length) return null;
  const worst = view.devices
    .map(d => ({d, margin: signalFor(view, d) - KINDS[d.kind].need}))
    .reduce((a, b) => (b.margin < a.margin ? b : a)).d;
  return {p: worst, name: worst.name};
}

function drawBudget(view) {
  const target = probeTarget(view);
  if (!target) {
    setHtml($('budget'), '<p>Point at the plan to see what the walls take from the signal.</p>');
    return;
  }
  const t = trace(view, target.p);
  const grouped = t.hits.reduce((acc, h) => {
    const i = acc.findIndex(o => o.m === h.m);
    return i < 0 ? [...acc, {m: h.m, loss: h.loss, n: 1}] : acc.map((o, k) => (k === i ? {...o, loss: o.loss + h.loss, n: o.n + 1} : o));
  }, []);
  const air = Math.max(0, t.air);
  const parts = [{m: 'air', label: `${metres(t.distance)} of air`, loss: air},
    ...grouped.map(o => ({m: o.m, label: `${o.n > 1 ? `${o.n} × ` : ''}${MATERIALS[o.m].name.split(',')[0].toLowerCase()}`, loss: o.loss}))];
  // Round so the parts shown always add up to the total shown.
  const total = BANDS[view.band].at1m - Math.round(t.value);
  const wallsShown = grouped.reduce((s, o) => s + Math.round(o.loss), 0);
  const shownLoss = p => (p.m === 'air' ? Math.max(0, total - wallsShown) : Math.round(p.loss));
  setHtml($('budget'), `<p><b>${esc(target.name)}</b> gets ${dbm(t.value)} from the ${t.from.label}. Lost on the way: ${Math.max(0, total)} dB</p>
    <div class="stack">${parts.map(p => `<span class="part b-${p.m}" style="flex-grow:${Math.max(p.loss, 0.1).toFixed(2)}"><i></i><span>${p.label}</span><b>${shownLoss(p)}</b></span>`).join('')}</div>`);
}

/* ---------- Editing ---------- */

const LIST_OF = {seg: 'segs', device: 'devices', room: 'rooms'};

function selectedItem() {
  if (!ui.selected || !LIST_OF[ui.selected.type]) return null;
  return plan[LIST_OF[ui.selected.type]].find(o => o.id === ui.selected.id) || null;
}

function removeItem(type, id) {
  if (type === 'node') commit({...plan, node: null});
  else if (LIST_OF[type]) commit({...plan, [LIST_OF[type]]: plan[LIST_OF[type]].filter(o => o.id !== id)});
  else {
    toast('The router and line socket always stay on the plan.');
    return;
  }
  ui.selected = null;
  ui.fromTemplate = '';
  render();
}

function addWall(a, b) {
  if (Math.hypot(a.x - b.x, a.y - b.y) < CELL / 2) return;
  if (plan.segs.length >= LIMITS.segs) {
    toast(`A plan can hold ${LIMITS.segs} walls.`);
    return;
  }
  ui.fromTemplate = '';
  commit({...plan, segs: [...plan.segs, {id: newId('s'), m: ui.material, x1: a.x, y1: a.y, x2: b.x, y2: b.y}]});
}

function addPoint(type, p) {
  const list = LIST_OF[type];
  if (plan[list].length >= LIMITS[list]) {
    toast(`A plan can hold ${LIMITS[list]} ${list}.`);
    return;
  }
  const id = newId(type[0]);
  const spot = inPlan(p, plan, snapCell, CELL / 2);
  const item = type === 'device' ? {id, kind: ui.kind, name: KINDS[ui.kind].name, ...spot} : {id, name: 'Room', ...spot};
  ui.fromTemplate = '';
  ui.selected = {type, id};
  commit({...plan, [list]: [...plan[list], item]});
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const input = $('item-name');
    if (input && !matchMedia('(pointer: coarse)').matches) {
      input.focus({preventScroll: true});
      input.select();
    }
  }));
}

/** Keep nearly straight walls straight. */
function straighten(a, b) {
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  if (dy <= dx * 0.14) return {...b, y: a.y};
  if (dx <= dy * 0.14) return {...b, x: a.x};
  return b;
}

function withPin(type, id, p) {
  const spot = inPlan(p, plan, snapCell, CELL / 2);
  if (type === 'device' || type === 'room') return {...plan, [LIST_OF[type]]: patchItem(plan[LIST_OF[type]], id, spot)};
  return {...plan, [type]: spot};
}

function pinAt(type, id) {
  return LIST_OF[type] ? plan[LIST_OF[type]].find(o => o.id === id) : plan[type];
}

function pointerPoint(e) {
  const r = $('overlay').getBoundingClientRect();
  return {x: clamp(((e.clientX - r.left) / r.width) * plan.w, 0, plan.w), y: clamp(((e.clientY - r.top) / r.height) * plan.h, 0, plan.h)};
}

function onDown(e) {
  if (e.button > 0 || ui.drag) return;
  stopGlide();
  ui.cursor = null;
  ui.keyStart = null;
  const p = pointerPoint(e);
  const el = e.target.closest('[data-type]');
  const {type, id, end} = el ? el.dataset : {};
  const svg = $('overlay');
  if (ui.tool === 'draw' && type !== 'end') {
    const start = inPlan(p, plan, snapLine);
    ui.selected = null;
    ui.drag = {type: 'draw', start, end: start, pointer: e.pointerId};
    svg.setPointerCapture(e.pointerId);
  } else if (ui.tool === 'erase') {
    if (type && type !== 'end') removeItem(type, id);
  } else if (type && type !== 'seg' && type !== 'end') {
    ui.selected = {type, id};
    ui.probe = null;
    ui.drag = {type: 'pin', kind: type, id, before: plan, grab: p, origin: pinAt(type, id), pointer: e.pointerId};
    svg.setPointerCapture(e.pointerId);
  } else if (type === 'end') {
    ui.drag = {type: 'end', id, end, before: plan, pointer: e.pointerId};
    svg.setPointerCapture(e.pointerId);
  } else if (ui.tool === 'device' || ui.tool === 'room') {
    e.preventDefault();
    addPoint(ui.tool, p);
  } else {
    ui.selected = type === 'seg' ? {type, id} : null;
    ui.probe = p;
  }
  render();
}

function onMove(e) {
  const p = pointerPoint(e);
  const {drag} = ui;
  if (!drag) {
    if (ui.tool !== 'move' || e.pointerType === 'touch') return;
    ui.probe = e.target.closest('.pin') ? null : p;
    render();
    return;
  }
  if (e.pointerId !== drag.pointer) return;
  if (drag.type === 'draw') ui.drag = {...drag, end: straighten(drag.start, inPlan(p, plan, snapLine))};
  else if (drag.type === 'pin') {
    const next = withPin(drag.kind, drag.id, {x: drag.origin.x + p.x - drag.grab.x, y: drag.origin.y + p.y - drag.grab.y});
    const was = pinAt(drag.kind, drag.id);
    plan = next;
    const is = pinAt(drag.kind, drag.id);
    if (was.x !== is.x || was.y !== is.y) scheduleSearch();
  } else {
    const spot = inPlan(p, plan, snapLine);
    const s = plan.segs.find(o => o.id === drag.id);
    const other = drag.end === '1' ? 2 : 1;
    const q = straighten({x: s[`x${other}`], y: s[`y${other}`]}, spot);
    if (q.x !== s[`x${other}`] || q.y !== s[`y${other}`]) {
      plan = {...plan, segs: patchItem(plan.segs, drag.id, {[`x${drag.end}`]: q.x, [`y${drag.end}`]: q.y})};
      scheduleSearch();
    }
  }
  render();
}

function onUp(e) {
  const {drag} = ui;
  if (!drag || e.pointerId !== drag.pointer) return;
  ui.drag = null;
  if (drag.type === 'draw') {
    if (e.type !== 'pointercancel') addWall(drag.start, drag.end);
  } else {
    const strip = p => JSON.stringify(p);
    if (strip(plan) !== strip(drag.before)) {
      const next = plan;
      plan = drag.before;
      if (drag.kind !== 'router' && drag.kind !== 'node') ui.fromTemplate = '';
      commit(next);
    } else plan = drag.before;
  }
  render();
}

const ARROWS = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};

function useToolAtCursor() {
  const p = ui.cursor;
  if (ui.tool === 'draw') {
    if (ui.keyStart) {
      addWall(ui.keyStart, p);
      ui.keyStart = null;
    } else ui.keyStart = p;
  } else if (ui.tool === 'device' || ui.tool === 'room') {
    ui.cursor = null;
    addPoint(ui.tool, p);
  } else {
    const near = (list, type) => list.map(o => ({type, id: o.id, d: type === 'seg' ? pointToSegment(p.x, p.y, o) : Math.hypot(p.x - o.x, p.y - o.y)}));
    const hit = [...near(plan.devices, 'device'), ...near(plan.rooms, 'room'), ...near(plan.segs, 'seg')].filter(o => o.d < 0.3).sort((a, b) => a.d - b.d)[0];
    if (!hit) toast('Nothing under the cursor.');
    else if (ui.tool === 'erase') removeItem(hit.type, hit.id);
    else ui.selected = {type: hit.type, id: hit.id};
  }
}

function onPlanKey(e) {
  const arrow = ARROWS[e.key];
  const pin = e.target.closest('.pin');
  if (pin) {
    const {type, id} = pin.dataset;
    if (arrow) {
      const step = e.shiftKey ? 1 : CELL;
      const o = pinAt(type, id);
      stopGlide();
      ui.probe = null;
      ui.cursor = null;
      if (type !== 'router' && type !== 'node') ui.fromTemplate = '';
      commit(withPin(type, id, {x: o.x + arrow[0] * step, y: o.y + arrow[1] * step}));
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      removeItem(type, id);
      $('overlay').focus({preventScroll: true});
    } else if (e.key === 'Enter' || e.key === ' ') ui.selected = {type, id};
    else return;
  } else if (arrow) {
    const from = ui.cursor || {x: snapLine(plan.w / 2), y: snapLine(plan.h / 2)};
    const step = e.shiftKey ? 1 : CELL;
    ui.cursor = inPlan({x: from.x + arrow[0] * step, y: from.y + arrow[1] * step}, plan, snapLine);
    ui.probe = ui.tool === 'move' ? ui.cursor : null;
  } else if ((e.key === 'Enter' || e.key === ' ') && ui.cursor) useToolAtCursor();
  else if ((e.key === 'Delete' || e.key === 'Backspace') && ui.selected) removeItem(ui.selected.type, ui.selected.id);
  else if (e.key === 'Escape') Object.assign(ui, {cursor: null, keyStart: null, selected: null, probe: null, drag: null});
  else return;
  e.preventDefault();
  render();
}

/* ---------- PNG export ---------- */

function savePng() {
  const width = 1600;
  const height = Math.round((width * plan.h) / plan.w);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height + 110;
  const ctx = canvas.getContext('2d');
  const k = width / plan.w;
  paintHeatTo(ctx, width, height, plan);
  const g = geometry(plan.segs, plan.w, plan.h);
  const stroke = (s, colour, size) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(s.x1 * k, s.y1 * k);
    ctx.lineTo(s.x2 * k, s.y2 * k);
    ctx.stroke();
  };
  const style = getComputedStyle(document.documentElement);
  ctx.lineCap = 'round';
  g.cut.forEach(s => stroke(s, s.m === 'door' ? '#23132E' : '#F8F7FB', s.m === 'concrete' ? 16 : 11));
  g.cut.forEach(s => stroke(s, style.getPropertyValue(`--m-${s.m}`).trim(), s.m === 'concrete' ? 11 : 6));
  const text = (t, x, y, font) => {
    ctx.font = font;
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#160B22';
    ctx.lineJoin = 'round';
    const half = ctx.measureText(t).width / 2 + 10;
    const cx = clamp(x, half, width - half);
    ctx.strokeText(t, cx, y);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(t, cx, y);
  };
  ctx.textAlign = 'center';
  plan.rooms.forEach(r => text(r.name, r.x * k, r.y * k + 8, '600 24px system-ui, sans-serif'));
  const pin = (p, icon, name, fill, ink) => {
    ctx.save();
    ctx.translate(p.x * k, p.y * k);
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.scale(1.8, 1.8);
    ctx.translate(-8, -8);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5;
    ctx.stroke(new Path2D(icon));
    ctx.restore();
    text(name, p.x * k, p.y * k + (p.y > plan.h - 0.9 ? -34 : 50), '500 22px system-ui, sans-serif');
  };
  plan.devices.forEach(d => pin(d, KINDS[d.kind].icon, `${d.name} ${dbm(signalFor(plan, d))}`, '#F8F7FB', '#23132E'));
  if (plan.node) pin(plan.node, ICONS.node, 'Mesh node', '#23132E', '#FFC04D');
  pin(plan.router, ICONS.router, 'Router', '#23132E', '#FFC04D');
  ctx.fillStyle = '#F8F7FB';
  ctx.fillRect(0, height, width, 110);
  ctx.fillStyle = '#23132E';
  ctx.textAlign = 'left';
  ctx.font = '600 34px Futura, "Century Gothic", system-ui, sans-serif';
  ctx.fillText(`Signal score ${Math.round(scoreOf(plan))} of 100`, 36, height + 66);
  ctx.textAlign = 'right';
  ctx.font = '400 24px system-ui, sans-serif';
  ctx.fillText(`${plan.band} GHz estimate, made with Signalnook`, width - 36, height + 64);
  canvas.toBlob(blob => {
    if (!blob) {
      toast('This browser could not make the image.');
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'signalnook-plan.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Image saved.');
  }, 'image/png');
}

/* ---------- Wiring ---------- */

const onButton = (id, fn) => $(id).addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) fn(b.dataset);
});

function toggleNode(on) {
  stopGlide();
  if (!on) {
    commit({...plan, node: null});
    return;
  }
  const g = geometry(plan.segs, plan.w, plan.h);
  const middle = g.cells.map(g.centre).sort((a, b) => Math.hypot(a.x - plan.w / 2, a.y - plan.h / 2) - Math.hypot(b.x - plan.w / 2, b.y - plan.h / 2))[0];
  commit({...plan, node: middle});
}

function bind() {
  onButton('tools', d => { Object.assign(ui, {tool: d.tool, selected: null, probe: null, keyStart: null}); render(); });
  onButton('layers', d => { ui.layer = d.layer; render(); });
  onButton('bands', d => commit({...plan, band: Number(d.band)}));
  onButton('choices', d => {
    const option = d.apply && ui.search && ui.search[d.apply];
    if (option) {
      ui.layer = 'signal';
      applyOption({router: option.router, node: option.node});
    }
  });
  onButton('devices', d => { Object.assign(ui, {selected: {type: 'device', id: d.device}, probe: null, tool: 'move', layer: 'signal'}); render(); });
  onButton('options', d => {
    if (d.material) ui.material = d.material;
    if (d.kind) ui.kind = d.kind;
    if (d.setMaterial) commit({...plan, segs: patchItem(plan.segs, ui.selected.id, {m: d.setMaterial})});
    if ('delete' in d) removeItem(ui.selected.type, ui.selected.id);
    render();
  });
  $('options').addEventListener('change', e => {
    const item = selectedItem();
    if (!item) return;
    const list = LIST_OF[ui.selected.type];
    if (e.target.id === 'item-name') {
      const name = e.target.value.trim() || (item.kind ? KINDS[item.kind].name : 'Room');
      e.target.value = name;
      if (name !== item.name) commit({...plan, [list]: patchItem(plan[list], item.id, {name})});
    }
    if (e.target.id === 'item-kind') commit({...plan, devices: patchItem(plan.devices, item.id, {kind: e.target.value})});
  });
  $('options').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'item-name') e.target.blur(); });
  $('cable').addEventListener('input', e => commit({...plan, cable: Number(e.target.value)}));
  $('wall-only').addEventListener('change', e => commit({...plan, wallOnly: e.target.checked}));
  $('has-node').addEventListener('change', e => toggleNode(e.target.checked));
  $('template').addEventListener('change', e => {
    const key = e.target.value;
    if (!TEMPLATE_KEYS[key]) return;
    stopGlide();
    Object.assign(ui, {fromTemplate: key, selected: null, probe: null, cursor: null, keyStart: null, search: null, tool: key.startsWith('blank') ? 'draw' : 'move', layer: 'signal'});
    if (key.startsWith('blank')) ui.material = 'brick';
    commit(TEMPLATE_KEYS[key]());
  });
  $('undo').addEventListener('click', undo);
  $('redo').addEventListener('click', redo);
  $('share').addEventListener('click', copyLink);
  $('png').addEventListener('click', savePng);

  const svg = $('overlay');
  svg.addEventListener('pointerdown', onDown);
  svg.addEventListener('pointermove', onMove);
  svg.addEventListener('pointerup', onUp);
  svg.addEventListener('pointercancel', onUp);
  svg.addEventListener('pointerleave', () => { if (!ui.drag && ui.probe) { ui.probe = null; render(); } });
  svg.addEventListener('keydown', onPlanKey);
  document.addEventListener('keydown', e => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || e.target.matches('input:not([type=range]):not([type=checkbox])')) return;
    e.preventDefault();
    if (e.shiftKey) redo();
    else undo();
  });
  window.addEventListener('hashchange', () => {
    if (!location.hash.startsWith('#p=')) return;
    ui.search = null;
    commit(loadInitial());
  });
  new ResizeObserver(render).observe($('plan'));
}

plan = loadInitial();
bind();
scheduleSearch(0);
render();
