'use strict';

/* ---------- constants ---------- */
const STORE_KEY = 'clearsit.v1';
const VIEW_W = 720;
const VIEW_H = 420;
const PAD = 36;
const DAY_COLOURS = ['#2F5BEA', '#0E9F6E', '#D97706', '#C026D3', '#DC2626', '#0891B2', '#7C3AED', '#65A30D', '#DB2777', '#475569'];
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Mon 2', 'Tue 2', 'Wed 2', 'Thu 2'];
const PERIOD_NAMES = { 1: ['Day'], 2: ['AM', 'PM'], 3: ['AM', 'Midday', 'PM'] };
const DEFAULTS = { days: 5, periods: 2, seats: 120 };
const LIMITS = { daysMin: 1, daysMax: 10, seatsMin: 1, seatsMax: 5000 };
const RESTARTS = 40;
const BASE_ITERS = 25000;
const MIN_ITERS = 6000;
const ITER_BUDGET_ENROL = 3000;
const W_B2B = 6;
const W_SAME_DAY = 2;
const W_NEXT_DAY = 1;
const TEMP_START = 4;
const TEMP_END = 0.03;
const REPLAY_MS = 320;
const REPLAY_HOLD_MS = 1800;
const INPUT_DEBOUNCE_MS = 450;
const MAX_COURSE_LEN = 24;
const MAX_NAME_LEN = 60;
const LABEL_MAX = 9;
const SAMPLE_SEED = 20261205;
const SAMPLE_SIZE = 90;
const SAMPLE_CROSS = 0.06;
const SAMPLE_TRACKS = [
  { w: 3, core: ['MATH', 'PHYS', 'CHEM', 'BIO', 'CS', 'FMATH'] },
  { w: 3, core: ['HIST', 'ENG', 'GEOG', 'SOC', 'PSYCH', 'FRENCH'] },
  { w: 2, core: ['ECON', 'BUS', 'MATH', 'PSYCH', 'GEOG', 'CS'] },
  { w: 2, core: ['ART', 'MUSIC', 'ENG', 'FRENCH', 'PSYCH', 'HIST'] }
];
const FIRST = ['Ava', 'Ben', 'Chloe', 'Dev', 'Elena', 'Femi', 'Grace', 'Hugo', 'Isla', 'Jonah', 'Kiran', 'Lena', 'Maya', 'Noah', 'Omar', 'Priya', 'Quinn', 'Rosa', 'Sami', 'Tara', 'Umar', 'Vera', 'Wes', 'Xin', 'Yara', 'Zack', 'Amara', 'Leo', 'Nina', 'Theo', 'Ines', 'Kofi', 'Mila', 'Ravi', 'Sofia', 'Aiden', 'Hana', 'Luca', 'Zoe', 'Felix'];
const LAST = ['Patel', 'Okafor', 'Nguyen', 'Silva', 'Kowalski', 'Haddad', 'Brennan', 'Ito', 'Mensah', 'Garcia', 'Novak', 'Rossi', 'Khan', 'Murphy', 'Larsen', 'Adeyemi', 'Chen', 'Dubois', 'Weber', 'Costa', 'Ahmed', 'Park', 'Moreau', 'Singh', 'Byrne', 'Lopez', 'Fischer', 'Abara', 'Sato', 'Reyes'];

const $ = (id) => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';

/* ---------- utilities ---------- */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svgEl(tag, attrs) {
  const node = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
  return node;
}

function clampInt(v, lo, hi, fallback) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
}

/* ---------- sample data ---------- */
function buildSample() {
  const rng = mulberry32(SAMPLE_SEED);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const all = [...new Set(SAMPLE_TRACKS.flatMap((t) => t.core))];
  const totalW = SAMPLE_TRACKS.reduce((s, t) => s + t.w, 0);
  const used = new Set();
  const lines = [];
  while (lines.length < SAMPLE_SIZE) {
    const name = `${pick(FIRST)} ${pick(LAST)}`;
    if (used.has(name)) continue;
    used.add(name);
    let r = rng() * totalW;
    const track = SAMPLE_TRACKS.find((t) => (r -= t.w) < 0) || SAMPLE_TRACKS[0];
    const count = rng() < 0.45 ? 4 : 3;
    const set = new Set();
    while (set.size < count) {
      const c = rng() < SAMPLE_CROSS ? pick(all) : pick(track.core);
      if (c === 'FMATH' && !set.has('MATH')) {
        if (set.size + 2 > count) continue;
        set.add('MATH');
      }
      set.add(c);
    }
    lines.push(`${name}: ${[...set].join(', ')}`);
  }
  return lines.join('\n');
}

/* ---------- parsing and model ---------- */
const normCourse = (s) => s.trim().replace(/\s+/g, ' ').toUpperCase().slice(0, MAX_COURSE_LEN);

function parseRoster(text) {
  const students = [];
  let bad = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^([^:]+):(.*)$/);
    const courses = m ? [...new Set(m[2].split(/[,;\t|]+/).map(normCourse).filter(Boolean))] : [];
    const name = m ? m[1].trim().slice(0, MAX_NAME_LEN) : '';
    if (!name || !courses.length) { bad += 1; continue; }
    students.push({ name, courses });
  }
  return { students, bad };
}

function buildModel(parsed) {
  const names = [...new Set(parsed.students.flatMap((s) => s.courses))].sort();
  const index = new Map(names.map((c, i) => [c, i]));
  const n = names.length;
  const w = Array.from({ length: n }, () => new Int32Array(n));
  const enrol = new Int32Array(n);
  const byCourse = names.map(() => []);
  const students = parsed.students.map((s) => ({ name: s.name, c: s.courses.map((x) => index.get(x)) }));
  students.forEach((s, si) => {
    s.c.forEach((a, i) => {
      enrol[a] += 1;
      byCourse[a].push(si);
      for (let j = i + 1; j < s.c.length; j++) { w[a][s.c[j]] += 1; w[s.c[j]][a] += 1; }
    });
  });
  const nbrs = w.map((row) => row.reduce((out, v, j) => (v > 0 ? [...out, j] : out), []));
  return { names, index, n, w, enrol, byCourse, students, nbrs, bad: parsed.bad };
}

/* ---------- lower bounds ---------- */
function greedyClique(m) {
  let best = [];
  for (let v = 0; v < m.n; v++) {
    const cand = [...m.nbrs[v]].sort((a, b) => m.nbrs[b].length - m.nbrs[a].length);
    const q = [v];
    cand.forEach((u) => { if (q.every((x) => m.w[x][u] > 0)) q.push(u); });
    if (q.length > best.length) best = q;
  }
  return best;
}

function lowerBound(m, seats) {
  if (!m.n) return { lb: 0, clique: [] };
  const clique = greedyClique(m);
  const total = m.enrol.reduce((s, e) => s + e, 0);
  return { lb: Math.max(clique.length, Math.ceil(total / seats)), clique };
}

/* ---------- DSatur colouring ---------- */
function pickNext(m, colour, tie) {
  let best = -1;
  let key = null;
  for (let v = 0; v < m.n; v++) {
    if (colour[v] !== -1) continue;
    const sat = new Set(m.nbrs[v].map((u) => colour[u]).filter((c) => c !== -1)).size;
    const k = [sat, m.nbrs[v].length, m.enrol[v], tie[v]];
    if (!key || k[0] > key[0] || (k[0] === key[0] && (k[1] > key[1] || (k[1] === key[1] && (k[2] > key[2] || (k[2] === key[2] && k[3] > key[3])))))) {
      best = v;
      key = k;
    }
  }
  return best;
}

function dsatur(m, seats, pinClasses, rng) {
  const colour = new Int32Array(m.n).fill(-1);
  const load = pinClasses.map(() => 0);
  const fixed = pinClasses.map((pc) => pc.pos);
  pinClasses.forEach((pc, ci) => pc.courses.forEach((v) => { colour[v] = ci; load[ci] += m.enrol[v]; }));
  const tie = Float64Array.from({ length: m.n }, () => rng());
  const steps = [];
  let left = m.n - pinClasses.reduce((s, pc) => s + pc.courses.length, 0);
  for (; left > 0; left--) {
    const v = pickNext(m, colour, tie);
    const used = new Set(m.nbrs[v].map((u) => colour[u]).filter((c) => c !== -1));
    let c = 0;
    while (c < load.length && (used.has(c) || load[c] + m.enrol[v] > seats)) c++;
    const fresh = c === load.length;
    if (fresh) { load.push(0); fixed.push(-1); }
    colour[v] = c;
    load[c] += m.enrol[v];
    steps.push({ v, sat: used.size, c, fresh });
  }
  return { colour, load, fixed, steps, k: load.length };
}

function bestColouring(m, seats, pinClasses) {
  let best = null;
  for (let r = 0; r < RESTARTS; r++) {
    const res = dsatur(m, seats, pinClasses, mulberry32(1000 + r));
    if (!best || res.k < best.k) best = res;
  }
  return best;
}

/* ---------- spreading and annealing ---------- */
function spread(res, P) {
  const taken = new Set(res.fixed.filter((p) => p >= 0));
  const free = [...Array(P).keys()].filter((p) => !taken.has(p));
  const loose = res.fixed.map((p, ci) => (p < 0 ? ci : -1)).filter((ci) => ci >= 0);
  const classPos = [...res.fixed];
  loose.forEach((ci, i) => { classPos[ci] = free[Math.floor((i * free.length) / loose.length)]; });
  return Int32Array.from(res.colour, (c) => classPos[c]);
}

function studentCost(courses, pos, periods) {
  let cost = 0;
  for (let i = 0; i < courses.length; i++) {
    for (let j = i + 1; j < courses.length; j++) {
      const a = Math.min(pos[courses[i]], pos[courses[j]]);
      const b = Math.max(pos[courses[i]], pos[courses[j]]);
      const da = Math.floor(a / periods);
      const db = Math.floor(b / periods);
      if (da === db) cost += b - a === 1 ? W_B2B : W_SAME_DAY;
      else if (db - da === 1) cost += W_NEXT_DAY;
    }
  }
  return cost;
}

function rescore(st, m, ctx, list) {
  let delta = 0;
  const next = list.map((si) => {
    const c = studentCost(m.students[si].c, st.pos, ctx.periods);
    delta += c - st.sc[si];
    return c;
  });
  return { delta, next };
}

function commit(st, list, next, delta) {
  list.forEach((si, i) => { st.sc[si] = next[i]; });
  st.cost += delta;
}

function tryRelocate(st, m, ctx, T, rng) {
  const v = ctx.movable[Math.floor(rng() * ctx.movable.length)];
  const q = Math.floor(rng() * ctx.P);
  const p = st.pos[v];
  if (q === p || st.load[q] + m.enrol[v] > ctx.seats) return;
  if (m.nbrs[v].some((u) => st.pos[u] === q)) return;
  st.pos[v] = q;
  const { delta, next } = rescore(st, m, ctx, m.byCourse[v]);
  if (delta <= 0 || rng() < Math.exp(-delta / T)) {
    commit(st, m.byCourse[v], next, delta);
    st.load[p] -= m.enrol[v];
    st.load[q] += m.enrol[v];
  } else {
    st.pos[v] = p;
  }
}

function trySwap(st, m, ctx, T, rng) {
  const p = Math.floor(rng() * ctx.P);
  const q = Math.floor(rng() * ctx.P);
  if (p === q || ctx.pinnedPos.has(p) || ctx.pinnedPos.has(q)) return;
  const moved = [];
  for (let v = 0; v < m.n; v++) if (st.pos[v] === p || st.pos[v] === q) moved.push(v);
  const affected = [...new Set(moved.flatMap((v) => m.byCourse[v]))];
  const flip = () => moved.forEach((v) => { st.pos[v] = st.pos[v] === p ? q : p; });
  flip();
  const { delta, next } = rescore(st, m, ctx, affected);
  if (delta <= 0 || rng() < Math.exp(-delta / T)) {
    commit(st, affected, next, delta);
    [st.load[p], st.load[q]] = [st.load[q], st.load[p]];
  } else {
    flip();
  }
}

function anneal(m, start, ctx) {
  const rng = mulberry32(77 + m.n);
  const st = { pos: Int32Array.from(start), load: new Float64Array(ctx.P), sc: [], cost: 0 };
  m.enrol.forEach((e, v) => { st.load[st.pos[v]] += e; });
  st.sc = m.students.map((s) => studentCost(s.c, st.pos, ctx.periods));
  st.cost = st.sc.reduce((s, c) => s + c, 0);
  if (!ctx.movable.length || ctx.P < 2) return st.pos;
  const totalEnrol = m.enrol.reduce((s, e) => s + e, 0);
  const iters = Math.max(MIN_ITERS, Math.min(BASE_ITERS, Math.round((BASE_ITERS * ITER_BUDGET_ENROL) / Math.max(1, totalEnrol))));
  let best = st.cost;
  let bestPos = Int32Array.from(st.pos);
  for (let it = 0; it < iters; it++) {
    const T = TEMP_START * Math.pow(TEMP_END / TEMP_START, it / iters);
    if (rng() < 0.8) tryRelocate(st, m, ctx, T, rng);
    else trySwap(st, m, ctx, T, rng);
    if (st.cost < best) { best = st.cost; bestPos = Int32Array.from(st.pos); }
  }
  return bestPos;
}

/* ---------- stats ---------- */
function computeStats(m, pos, P, periods) {
  const load = new Array(P).fill(0);
  m.enrol.forEach((e, v) => { load[pos[v]] += e; });
  let b2b = 0;
  let sameDay = 0;
  let nextDay = 0;
  m.students.forEach((s) => {
    const ps = s.c.map((v) => pos[v]).sort((a, b) => a - b);
    const days = ps.map((p) => Math.floor(p / periods));
    if (ps.some((p, i) => i > 0 && p - ps[i - 1] === 1 && days[i] === days[i - 1])) b2b += 1;
    if (days.some((d, i) => i > 0 && d === days[i - 1])) sameDay += 1;
    if (days.some((d, i) => i > 0 && d - days[i - 1] === 1)) nextDay += 1;
  });
  let clashes = 0;
  m.nbrs.forEach((list, v) => list.forEach((u) => { if (u > v && pos[u] === pos[v]) clashes += 1; }));
  return { load, peak: Math.max(0, ...load), b2b, sameDay, nextDay, clashes };
}

/* ---------- state ---------- */
let state = loadState();
let model = buildModel({ students: [], bad: 0 });
let solution = null;
let layout = { key: '', x: [], y: [] };
let view = { nodes: [], edges: [], hover: -1, student: -1, replay: null, pinCourse: -1 };
let inputTimer = 0;

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (raw && typeof raw.rosterText === 'string') {
      return {
        rosterText: raw.rosterText,
        days: clampInt(raw.days, LIMITS.daysMin, LIMITS.daysMax, DEFAULTS.days),
        periods: clampInt(raw.periods, 1, 3, DEFAULTS.periods),
        seats: clampInt(raw.seats, LIMITS.seatsMin, LIMITS.seatsMax, DEFAULTS.seats),
        pins: raw.pins && typeof raw.pins === 'object' ? { ...raw.pins } : {}
      };
    }
  } catch (err) {
    console.warn('Clearsit: could not read saved state, using the sample.', err);
  }
  return { rosterText: buildSample(), ...DEFAULTS, pins: {} };
}

function saveState() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Clearsit: could not save state.', err);
  }
}

const slotCount = () => state.days * state.periods;
const dayOf = (p) => Math.floor(p / state.periods);
const slotLabel = (p) => (state.periods === 1 ? DAY_NAMES[dayOf(p)] : `${DAY_NAMES[dayOf(p)]} ${PERIOD_NAMES[state.periods][p % state.periods]}`);
const dayColour = (p) => DAY_COLOURS[dayOf(p) % DAY_COLOURS.length];

/* ---------- pins ---------- */
function pinIssue(m, pins, v, p) {
  let seats = m.enrol[v];
  for (const [name, q] of Object.entries(pins)) {
    const u = m.index.get(name);
    if (u === undefined || u === v || q !== p) continue;
    if (m.w[v][u] > 0) return `${m.names[u]} is pinned there and shares ${m.w[v][u]} student${m.w[v][u] > 1 ? 's' : ''}.`;
    seats += m.enrol[u];
  }
  if (seats > state.seats) return `Pinned exams there would need ${seats} seats; the hall has ${state.seats}.`;
  return '';
}

function cleanPins(m) {
  const kept = {};
  const dropped = [];
  Object.entries(state.pins).forEach(([name, p]) => {
    const v = m.index.get(name);
    if (v === undefined) return;
    if (!Number.isInteger(p) || p < 0 || p >= slotCount() || pinIssue(m, kept, v, p)) { dropped.push(name); return; }
    kept[name] = p;
  });
  state.pins = kept;
  return dropped;
}

function pinClassesFor(m, pins) {
  const byPos = new Map();
  Object.entries(pins).forEach(([name, p]) => {
    const v = m.index.get(name);
    if (v === undefined) return;
    if (!byPos.has(p)) byPos.set(p, []);
    byPos.get(p).push(v);
  });
  return [...byPos.entries()].map(([pos, courses]) => ({ pos, courses }));
}

/* ---------- solving ---------- */
function computeSolution(m, pins) {
  const P = slotCount();
  const { lb, clique } = lowerBound(m, state.seats);
  const base = { ok: false, k: 0, lb, clique, pos: null, steps: [], colour: null, stats: null, message: '' };
  if (!m.n) return base;
  const huge = m.names.find((_, v) => m.enrol[v] > state.seats);
  if (huge) return { ...base, message: `${huge} has ${m.enrol[m.index.get(huge)]} students but the hall seats ${state.seats}. Raise the hall seats or split the exam.` };
  const res = bestColouring(m, state.seats, pinClassesFor(m, pins));
  const out = { ...base, k: res.k, steps: res.steps, colour: res.colour };
  if (res.k > P) return { ...out, message: `These exams need at least ${res.k} sittings, but ${state.days} day${state.days > 1 ? 's' : ''} x ${state.periods} period${state.periods > 1 ? 's' : ''} gives only ${P}. Add days or periods.` };
  const pinnedSet = new Set(Object.keys(pins).map((n) => m.index.get(n)).filter((v) => v !== undefined));
  const ctx = { P, periods: state.periods, seats: state.seats, movable: [...Array(m.n).keys()].filter((v) => !pinnedSet.has(v)), pinnedPos: new Set(Object.values(pins)) };
  const pos = anneal(m, spread(res, P), ctx);
  return { ...out, ok: true, pos, pinnedSet, stats: computeStats(m, pos, P, state.periods) };
}

function solve(opts = {}) {
  stopReplay(false);
  if (opts.reparse !== false) {
    model = buildModel(parseRoster(state.rosterText));
    refreshLayout(model);
  }
  const dropped = cleanPins(model);
  solution = computeSolution(model, state.pins);
  const notes = [solution.message, dropped.length ? `Removed pin${dropped.length > 1 ? 's' : ''} that no longer fit: ${dropped.join(', ')}.` : ''].filter(Boolean);
  saveState();
  renderAll(notes);
}

/* ---------- graph layout ---------- */
function refreshLayout(m) {
  const key = `${m.names.join('|')}#${m.nbrs.map((a) => a.join('.')).join(',')}`;
  if (key === layout.key) return;
  layout = { key, ...forceLayout(m) };
}

function forceLayout(m) {
  const n = m.n;
  const rng = mulberry32(7 + n);
  const x = Float64Array.from({ length: n }, (_, i) => VIEW_W / 2 + Math.cos((i / n) * 6.283) * 160 + rng() * 20);
  const y = Float64Array.from({ length: n }, (_, i) => VIEW_H / 2 + Math.sin((i / n) * 6.283) * 120 + rng() * 20);
  const k = Math.sqrt((VIEW_W * VIEW_H) / Math.max(n, 1)) * 0.6;
  const maxW = Math.max(1, ...m.w.map((row) => Math.max(0, ...row)));
  let temp = VIEW_W / 8;
  for (let it = 0; it < 300; it++) {
    const dx = new Float64Array(n);
    const dy = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const ex = x[i] - x[j];
        const ey = y[i] - y[j];
        const d = Math.max(1, Math.hypot(ex, ey));
        const rep = (k * k) / d;
        const att = m.w[i][j] > 0 ? ((d * d) / k) * (0.35 + 0.65 * (m.w[i][j] / maxW)) : 0;
        const f = (rep - att) / d;
        dx[i] += ex * f; dy[i] += ey * f; dx[j] -= ex * f; dy[j] -= ey * f;
      }
      dx[i] += (VIEW_W / 2 - x[i]) * 0.03 * k / 10;
      dy[i] += (VIEW_H / 2 - y[i]) * 0.05 * k / 10;
    }
    for (let i = 0; i < n; i++) {
      const d = Math.max(1e-6, Math.hypot(dx[i], dy[i]));
      const step = Math.min(d, temp);
      x[i] += (dx[i] / d) * step;
      y[i] += (dy[i] / d) * step;
    }
    temp *= 0.985;
  }
  return { x: normalise(x, PAD, VIEW_W - PAD), y: normalise(y, PAD, VIEW_H - PAD - 12) };
}

function normalise(arr, lo, hi) {
  if (!arr.length) return [];
  const min = Math.min(...arr);
  const max = Math.max(...arr);
  const span = max - min || 1;
  return Array.from(arr, (v) => (arr.length === 1 ? (lo + hi) / 2 : lo + ((v - min) / span) * (hi - lo)));
}

/* ---------- rendering: scores, alert, roster info ---------- */
function scoreCard(k, v, d, tone) {
  return `<div class="score ${tone || ''}"><div class="k">${esc(k)}</div><div class="v">${v}</div><div class="d">${esc(d)}</div></div>`;
}

function renderScores() {
  const box = $('scores');
  if (!solution || !solution.ok) {
    const k = solution && solution.k ? String(solution.k) : '-';
    box.innerHTML = scoreCard('Sittings needed', k, model.n ? `Lower bound ${solution.lb}` : 'Add a roster') +
      scoreCard('Back-to-back', '-', 'students with papers in a row') +
      scoreCard(state.periods > 2 ? 'Two in a day' : 'Day after day', '-', 'spread of each student\'s papers') +
      scoreCard('Fullest sitting', '-', `hall seats ${state.seats}`);
    return;
  }
  const s = solution.stats;
  const optimal = solution.k === solution.lb;
  const pct = Math.round((s.peak / state.seats) * 100);
  box.innerHTML =
    scoreCard('Sittings needed', `${solution.k}<small> / min ${solution.lb}</small>`, `${s.clashes} clashes${optimal ? ' · proven optimal' : ''}`, s.clashes === 0 ? 'good' : 'warn') +
    scoreCard('Back-to-back', String(s.b2b), s.b2b ? 'students with papers in a row' : 'nobody sits two in a row', s.b2b ? 'warn' : 'good') +
    thirdCard(s) +
    scoreCard('Fullest sitting', `${s.peak}<small> / ${state.seats}</small>`, `${pct}% of the hall`);
}

function thirdCard(s) {
  if (state.periods > 2) {
    return scoreCard('Two in a day', String(s.sameDay), s.sameDay ? 'students with 2+ papers a day' : 'one paper a day for everyone', s.sameDay ? '' : 'good');
  }
  return scoreCard('Day after day', String(s.nextDay), s.nextDay ? 'students with papers on back-to-back days' : 'a rest day between every paper', s.nextDay ? '' : 'good');
}

function renderAlert(notes) {
  const box = $('alert');
  box.hidden = !notes.length;
  box.textContent = notes.join(' ');
}

function renderRosterInfo() {
  const students = model.students.length;
  $('roster-count').textContent = students ? `${students} students · ${model.n} courses` : '';
  const note = $('roster-note');
  note.classList.toggle('bad', model.bad > 0);
  note.innerHTML = model.bad
    ? `${model.bad} line${model.bad > 1 ? 's' : ''} skipped: use <code>Name: COURSE, COURSE</code>`
    : 'One student per line: <code>Name: MATH, PHYS, ART</code>';
  const list = $('names');
  list.textContent = '';
  model.students.forEach((s) => { const o = el('option'); o.value = s.name; list.append(o); });
}

/* ---------- rendering: timetable ---------- */
function placed(node, col, row) {
  node.style.gridColumn = String(col);
  node.style.gridRow = String(row);
  return node;
}

function renderCell(p) {
  const cell = el('div', 'cell');
  cell.style.setProperty('--c', dayColour(p));
  cell.append(el('span', 'cellh', state.periods === 1 ? 'All day' : PERIOD_NAMES[state.periods][p % state.periods]));
  const here = solution && solution.ok ? [...Array(model.n).keys()].filter((v) => solution.pos[v] === p) : [];
  here.sort((a, b) => model.enrol[b] - model.enrol[a]).forEach((v) => cell.append(chip(v)));
  if (here.length) {
    const load = solution.stats.load[p];
    cell.classList.add('used');
    cell.append(el('span', 'loadt', `${load} / ${state.seats} seats`));
    const bar = el('div', 'load');
    const fill = el('span');
    fill.style.width = `${Math.min(100, (load / state.seats) * 100)}%`;
    bar.append(fill);
    cell.append(bar);
  } else {
    cell.append(el('span', 'loadt', 'Free'));
  }
  return cell;
}

function chip(v) {
  const b = el('button', 'chip');
  b.type = 'button';
  b.dataset.v = String(v);
  if (solution.pinnedSet.has(v)) b.classList.add('pinned');
  b.append(el('span', '', model.names[v]), el('span', 'n', String(model.enrol[v])));
  b.setAttribute('aria-label', `${model.names[v]}, ${model.enrol[v]} students, ${slotLabel(solution.pos[v])}${solution.pinnedSet.has(v) ? ', pinned' : ''}. Press to pin.`);
  return b;
}

function renderGrid() {
  const g = $('grid');
  g.textContent = '';
  g.className = 'grid';
  if (!model.n) {
    g.style.gridTemplateColumns = '1fr';
    g.append(el('p', 'muted', 'Paste a roster or press Sample to build a timetable.'));
    return;
  }
  g.style.gridTemplateColumns = `auto repeat(${state.days}, minmax(96px, 1fr))`;
  g.append(placed(el('span', 'corner', ''), 1, 1));
  PERIOD_NAMES[state.periods].forEach((name, p) => g.append(placed(el('span', 'perh', state.periods === 1 ? '' : name), 1, p + 2)));
  for (let d = 0; d < state.days; d++) {
    const head = placed(el('span', 'dayh'), d + 2, 1);
    const sw = el('i');
    sw.style.background = DAY_COLOURS[d % DAY_COLOURS.length];
    head.append(sw, document.createTextNode(DAY_NAMES[d]));
    g.append(head);
    for (let p = 0; p < state.periods; p++) g.append(placed(renderCell(d * state.periods + p), d + 2, p + 2));
  }
}

/* ---------- rendering: graph ---------- */
function nodeFill(v) {
  if (solution && solution.ok) return dayColour(solution.pos[v]);
  if (solution && solution.colour) return DAY_COLOURS[solution.colour[v] % DAY_COLOURS.length];
  return '#B9B3A6';
}

function nodeRadius(v) {
  const max = Math.max(1, ...model.enrol);
  return 9 + 13 * Math.sqrt(model.enrol[v] / max);
}

function renderGraph() {
  const svg = $('graph');
  svg.textContent = '';
  view.nodes = [];
  view.edges = [];
  if (!model.n) {
    svg.append(Object.assign(svgEl('text', { x: VIEW_W / 2, y: VIEW_H / 2, 'text-anchor': 'middle', fill: '#5D6676', 'font-size': 15 }), { textContent: 'Add a roster to see which courses clash' }));
    return;
  }
  const maxW = Math.max(1, ...model.w.map((row) => Math.max(0, ...row)));
  const edgeLayer = svgEl('g', {});
  model.nbrs.forEach((list, a) => list.forEach((b) => {
    if (b < a) return;
    const line = svgEl('line', { class: 'edge', x1: layout.x[a], y1: layout.y[a], x2: layout.x[b], y2: layout.y[b], 'stroke-width': (0.6 + 3.4 * (model.w[a][b] / maxW)).toFixed(2), opacity: 0.28 });
    view.edges.push({ a, b, line });
    edgeLayer.append(line);
  }));
  svg.append(edgeLayer);
  model.names.forEach((name, v) => svg.append(graphNode(name, v)));
}

function graphNode(name, v) {
  const g = svgEl('g', { class: 'node', tabindex: 0, role: 'button', 'data-v': v, 'aria-label': `${name}, ${model.enrol[v]} students, clashes with ${model.nbrs[v].length} courses` });
  const r = nodeRadius(v);
  const circle = svgEl('circle', { cx: layout.x[v], cy: layout.y[v], r, fill: nodeFill(v) });
  const label = svgEl('text', { x: layout.x[v], y: layout.y[v] + r + 12, 'text-anchor': 'middle' });
  label.textContent = name.length > LABEL_MAX ? `${name.slice(0, LABEL_MAX - 1)}…` : name;
  g.append(circle, label);
  view.nodes[v] = { g, circle };
  return g;
}

function paintNodes() {
  view.nodes.forEach((node, v) => node.circle.setAttribute('fill', nodeFill(v)));
}

function renderLegend() {
  const box = $('legend');
  box.textContent = '';
  if (!model.n) return;
  const byDay = Boolean(solution && solution.ok && !view.replay);
  const count = byDay ? state.days : (solution && solution.k) || 0;
  for (let i = 0; i < Math.min(count, DAY_COLOURS.length); i++) {
    const item = el('span');
    const dot = el('i');
    dot.style.background = DAY_COLOURS[i];
    item.append(dot, document.createTextNode(byDay ? DAY_NAMES[i] : `Sitting ${i + 1}`));
    box.append(item);
  }
  legendHint(box);
}

function legendHint(box) {
  const s = el('span', '', 'Bigger node = more students · thicker link = more shared students');
  box.append(s);
}

function renderLog(html) {
  $('log').innerHTML = html;
}

function defaultLog() {
  if (!model.n) return '';
  if (!solution || !solution.ok) return 'Colours show the sittings DSatur found; fix the calendar to place them on days.';
  return `<b>${solution.k}</b> sittings needed for <b>${model.n}</b> courses; the largest group of mutually clashing courses has <b>${solution.clique.length}</b>, so fewer is impossible${solution.lb > solution.clique.length ? ' (the hall size raises that to ' + solution.lb + ')' : ''}.`;
}

function renderAll(notes) {
  renderRosterInfo();
  renderAlert(notes || []);
  renderScores();
  renderGrid();
  renderGraph();
  renderLegend();
  renderLog(defaultLog());
  renderFinder();
}

/* ---------- highlighting ---------- */
function studentCourses() {
  return view.student >= 0 ? model.students[view.student].c : null;
}

function applyHighlight() {
  const svg = $('graph');
  const grid = $('grid');
  let set = null;
  if (view.replay) set = null;
  else if (view.hover >= 0) set = new Set([view.hover, ...model.nbrs[view.hover]]);
  else if (studentCourses()) set = new Set(studentCourses());
  svg.classList.toggle('hovering', Boolean(set));
  view.nodes.forEach((node, v) => node.g.classList.toggle('on', Boolean(set && set.has(v))));
  view.edges.forEach((e) => {
    const on = set && (view.hover >= 0 ? e.a === view.hover || e.b === view.hover : set.has(e.a) && set.has(e.b));
    e.line.classList.toggle('on', Boolean(on));
  });
  const glow = view.hover >= 0 ? new Set([view.hover]) : set;
  grid.classList.toggle('dim', Boolean(glow));
  grid.querySelectorAll('.chip').forEach((c) => c.classList.toggle('glow', Boolean(glow && glow.has(Number(c.dataset.v)))));
}

function showTip(v) {
  const tip = $('tip');
  if (v < 0) { tip.hidden = true; return; }
  const top = [...model.nbrs[v]].sort((a, b) => model.w[v][b] - model.w[v][a])[0];
  const where = solution && solution.ok ? ` · ${slotLabel(solution.pos[v])}` : '';
  tip.innerHTML = `<b>${esc(model.names[v])}</b> · ${model.enrol[v]} students${esc(where)}<br>` +
    (top === undefined ? 'Clashes with nothing' : `Clashes with ${model.nbrs[v].length} course${model.nbrs[v].length > 1 ? 's' : ''}; most with ${esc(model.names[top])} (${model.w[v][top]} shared)`);
  const box = $('graph').getBoundingClientRect();
  const scale = box.width / VIEW_W;
  const x = Math.min(box.width - 110, Math.max(110, layout.x[v] * scale));
  tip.style.left = `${x}px`;
  tip.style.top = `${(layout.y[v] - nodeRadius(v)) * scale}px`;
  tip.hidden = false;
}

function setHover(v) {
  view.hover = v;
  applyHighlight();
}

/* ---------- replay ---------- */
function stopReplay(restore) {
  if (!view.replay) return;
  clearTimeout(view.replay.timer);
  view.replay = null;
  const btn = $('replay');
  btn.setAttribute('aria-pressed', 'false');
  btn.textContent = 'Replay solve';
  if (restore) { paintNodes(); renderLog(defaultLog()); renderLegend(); applyHighlight(); }
}

function startReplay() {
  if (view.replay) { stopReplay(true); return; }
  if (!solution || !solution.steps.length) { renderLog('Nothing to replay yet: add a roster first.'); return; }
  const btn = $('replay');
  btn.setAttribute('aria-pressed', 'true');
  btn.textContent = 'Stop replay';
  view.nodes.forEach((node, v) => node.circle.setAttribute('fill', solution.pinnedSet && solution.pinnedSet.has(v) ? classColour(solution.colour[v]) : '#D5D0C4'));
  view.replay = { i: 0, timer: 0 };
  applyHighlight();
  renderLegend();
  renderLog('DSatur starts with the most constrained course and colours one course at a time…');
  view.replay.timer = setTimeout(replayStep, REPLAY_MS * 2);
  $('graph').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
}

const classColour = (c) => DAY_COLOURS[c % DAY_COLOURS.length];

function replayStep() {
  const rp = view.replay;
  if (!rp) return;
  const step = solution.steps[rp.i];
  if (!step) {
    renderLog(`Done: <b>${solution.k}</b> sittings (minimum possible: <b>${solution.lb}</b>). Annealing then spreads them over the week to cut back-to-back papers.`);
    rp.timer = setTimeout(() => stopReplay(true), REPLAY_HOLD_MS);
    return;
  }
  const node = view.nodes[step.v];
  node.circle.setAttribute('fill', classColour(step.c));
  node.g.classList.remove('pulse');
  void node.g.getBoundingClientRect();
  node.g.classList.add('pulse');
  const name = esc(model.names[step.v]);
  const why = step.fresh ? `every existing sitting clashes or is full, so it opens <b>sitting ${step.c + 1}</b>` : `earliest sitting with no clash and free seats is <b>sitting ${step.c + 1}</b>`;
  renderLog(`${rp.i + 1}/${solution.steps.length} · <b>${name}</b>: ${step.sat} different sitting${step.sat === 1 ? '' : 's'} among its neighbours; ${why}.`);
  rp.i += 1;
  rp.timer = setTimeout(replayStep, REPLAY_MS);
}

/* ---------- pin dialog ---------- */
function openPin(v) {
  if (!solution || !solution.ok) return;
  view.pinCourse = v;
  const pinned = Object.prototype.hasOwnProperty.call(state.pins, model.names[v]);
  $('pin-title').textContent = `Pin ${model.names[v]}`;
  $('pin-info').textContent = `${model.enrol[v]} students · clashes with ${model.nbrs[v].length} course${model.nbrs[v].length === 1 ? '' : 's'} · now ${slotLabel(solution.pos[v])}`;
  const sel = $('pin-slot');
  sel.textContent = '';
  for (let p = 0; p < slotCount(); p++) {
    const o = el('option', '', slotLabel(p));
    o.value = String(p);
    sel.append(o);
  }
  sel.value = String(solution.pos[v]);
  $('pin-remove').hidden = !pinned;
  $('pin-error').textContent = '';
  $('pin-dialog').showModal();
  sel.focus();
}

function onPinSubmit(e) {
  const action = e.submitter ? e.submitter.value : 'cancel';
  const v = view.pinCourse;
  const name = model.names[v];
  if (action === 'unpin') {
    const rest = { ...state.pins };
    delete rest[name];
    state.pins = rest;
    solve({ reparse: false });
    return;
  }
  if (action !== 'pin') return;
  const p = Number($('pin-slot').value);
  const others = { ...state.pins };
  delete others[name];
  const issue = pinIssue(model, others, v, p);
  const next = { ...others, [name]: p };
  const trial = issue ? null : computeSolution(model, next);
  if (issue || !trial.ok) {
    e.preventDefault();
    $('pin-error').textContent = issue || `With that pin the exams need ${trial.k} sittings; the calendar has ${slotCount()}.`;
    return;
  }
  state.pins = next;
  stopReplay(false);
  solution = trial;
  saveState();
  renderAll([]);
}

/* ---------- student finder ---------- */
function findStudent(q) {
  const t = q.trim().toLowerCase();
  if (!t) return -1;
  const names = model.students.map((s) => s.name.toLowerCase());
  const exact = names.indexOf(t);
  if (exact >= 0) return exact;
  const pre = names.findIndex((n) => n.startsWith(t));
  return pre >= 0 ? pre : names.findIndex((n) => n.includes(t));
}

function renderFinder() {
  const q = $('find').value;
  view.student = solution && solution.ok ? findStudent(q) : -1;
  const list = $('week');
  list.textContent = '';
  if (q.trim() && view.student < 0) list.append(el('li', 'empty', solution && solution.ok ? 'No student matches that name.' : 'Solve a timetable first.'));
  if (view.student >= 0) weekItems(model.students[view.student]).forEach((li) => list.append(li));
  applyHighlight();
}

function weekItems(s) {
  const exams = [...s.c].sort((a, b) => solution.pos[a] - solution.pos[b]);
  const head = el('li', 'empty', `${s.name}: ${exams.length} paper${exams.length === 1 ? '' : 's'}`);
  return [head, ...exams.map((v, i) => {
    const p = solution.pos[v];
    const prev = i > 0 ? solution.pos[exams[i - 1]] : -9;
    const li = el('li');
    const left = el('span');
    const dot = el('i', 'dot');
    dot.style.background = dayColour(p);
    const b = el('b', '', model.names[v]);
    left.append(dot, b, document.createTextNode(` · ${slotLabel(p)}`));
    li.append(left);
    if (p - prev === 1 && dayOf(p) === dayOf(prev)) li.append(el('span', 'flag', 'back-to-back'));
    else if (dayOf(p) === dayOf(prev)) li.append(el('span', 'flag', 'same day'));
    return li;
  })];
}

/* ---------- export ---------- */
function exportCsv() {
  if (!solution || !solution.ok) { renderAlert(['Nothing to export yet: the timetable is not solved.']); return; }
  const cell = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const rows = [...Array(model.n).keys()].sort((a, b) => solution.pos[a] - solution.pos[b] || model.names[a].localeCompare(model.names[b]));
  const lines = ['day,period,course,candidates,sitting_seats,pinned'].concat(rows.map((v) => {
    const p = solution.pos[v];
    return [DAY_NAMES[dayOf(p)], state.periods === 1 ? 'All day' : PERIOD_NAMES[state.periods][p % state.periods], model.names[v], model.enrol[v], solution.stats.load[p], solution.pinnedSet.has(v) ? 'yes' : 'no'].map(cell).join(',');
  }));
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  const a = el('a');
  a.href = url;
  a.download = 'clearsit-timetable.csv';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- events ---------- */
function readSettings() {
  state.days = clampInt($('days').value, LIMITS.daysMin, LIMITS.daysMax, DEFAULTS.days);
  state.periods = clampInt($('periods').value, 1, 3, DEFAULTS.periods);
  state.seats = clampInt($('seats').value, LIMITS.seatsMin, LIMITS.seatsMax, DEFAULTS.seats);
  writeSettings();
  solve({ reparse: false });
}

function writeSettings() {
  $('days').value = String(state.days);
  $('periods').value = String(state.periods);
  $('seats').value = String(state.seats);
}

function nodeFromEvent(e) {
  const g = e.target.closest && e.target.closest('.node, .chip');
  return g ? Number(g.dataset.v) : -1;
}

function bindGraph() {
  const svg = $('graph');
  svg.addEventListener('pointerover', (e) => { const v = nodeFromEvent(e); if (v >= 0) { setHover(v); showTip(v); } });
  svg.addEventListener('pointerout', (e) => { if (nodeFromEvent(e) >= 0) { setHover(-1); showTip(-1); } });
  svg.addEventListener('focusin', (e) => { const v = nodeFromEvent(e); if (v >= 0) { setHover(v); showTip(v); } });
  svg.addEventListener('focusout', () => { setHover(-1); showTip(-1); });
  svg.addEventListener('click', (e) => { const v = nodeFromEvent(e); if (v >= 0) openPin(v); });
  svg.addEventListener('keydown', (e) => {
    const v = nodeFromEvent(e);
    if (v >= 0 && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openPin(v); }
  });
}

function bindGrid() {
  const grid = $('grid');
  grid.addEventListener('click', (e) => { const v = nodeFromEvent(e); if (v >= 0) openPin(v); });
  grid.addEventListener('pointerover', (e) => { const v = nodeFromEvent(e); if (v >= 0) setHover(v); });
  grid.addEventListener('pointerout', (e) => { if (nodeFromEvent(e) >= 0) setHover(-1); });
  grid.addEventListener('focusin', (e) => { const v = nodeFromEvent(e); if (v >= 0) setHover(v); });
  grid.addEventListener('focusout', () => setHover(-1));
}

function bindControls() {
  $('roster').addEventListener('input', () => {
    state.rosterText = $('roster').value;
    clearTimeout(inputTimer);
    inputTimer = setTimeout(() => solve(), INPUT_DEBOUNCE_MS);
  });
  ['days', 'periods', 'seats'].forEach((id) => $(id).addEventListener('change', readSettings));
  $('solve').addEventListener('click', () => { state.rosterText = $('roster').value; solve(); });
  $('sample').addEventListener('click', () => { resetTo(buildSample()); });
  $('clear').addEventListener('click', () => { resetTo(''); $('roster').focus(); });
  $('find').addEventListener('input', renderFinder);
  $('replay').addEventListener('click', startReplay);
  $('export').addEventListener('click', exportCsv);
  $('pin-form').addEventListener('submit', onPinSubmit);
  $('pin-dialog').addEventListener('close', () => { view.pinCourse = -1; });
}

function resetTo(text) {
  state = { ...state, ...DEFAULTS, rosterText: text, pins: {} };
  $('roster').value = text;
  $('find').value = '';
  writeSettings();
  solve();
}

function init() {
  $('roster').value = state.rosterText;
  writeSettings();
  bindControls();
  bindGraph();
  bindGrid();
  solve();
}

init();
