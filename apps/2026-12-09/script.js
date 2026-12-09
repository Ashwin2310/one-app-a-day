'use strict';

/* ---------- constants ---------- */
const SETTLE_EPS = 0.001;
const MAX_DURATION_S = 5;
const SAMPLES = 600;
const LIB_KEY = 'snapcoil.library.v1';
const LOOP_PAUSE_MS = 850;
const GRAPH = {w: 600, h: 340, l: 44, r: 16, t: 22, b: 30};
const RANGES = {
  mass: [0.2, 5], stiffness: [20, 1000], damping: [1, 80], velocity: [-10, 30],
  bounciness: [0.1, 0.75], gravity: [6, 40], precision: [0, 100]
};
const DEFAULT_STATE = Object.freeze({
  mode: 'spring', mass: 1, stiffness: 380, damping: 26, velocity: 0,
  bounciness: 0.45, gravity: 16, precision: 55
});
const PRESETS = [
  {name: 'Gentle', mode: 'spring', mass: 1, stiffness: 120, damping: 14, velocity: 0},
  {name: 'Snappy', mode: 'spring', mass: 1, stiffness: 380, damping: 26, velocity: 0},
  {name: 'Bouncy', mode: 'spring', mass: 1, stiffness: 300, damping: 12, velocity: 0},
  {name: 'Jelly', mode: 'spring', mass: 1, stiffness: 200, damping: 5.5, velocity: 0},
  {name: 'Stiff', mode: 'spring', mass: 1, stiffness: 800, damping: 50, velocity: 0},
  {name: 'Molasses', mode: 'spring', mass: 3, stiffness: 80, damping: 30, velocity: 0},
  {name: 'Drop', mode: 'bounce', bounciness: 0.45, gravity: 16},
  {name: 'Pinball', mode: 'bounce', bounciness: 0.68, gravity: 30}
];

/* ---------- physics ---------- */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function springFn({mass, stiffness, damping, velocity}) {
  const w0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  const A = -1;
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const B = (velocity + zeta * w0 * A) / wd;
    return {zeta, fn: (t) => 1 + Math.exp(-zeta * w0 * t) * (A * Math.cos(wd * t) + B * Math.sin(wd * t))};
  }
  if (zeta === 1) {
    const B = velocity + w0 * A;
    return {zeta, fn: (t) => 1 + Math.exp(-w0 * t) * (A + B * t)};
  }
  const s = Math.sqrt(zeta * zeta - 1);
  const r1 = -w0 * (zeta - s);
  const r2 = -w0 * (zeta + s);
  const C2 = (velocity - r1 * A) / (r2 - r1);
  const C1 = A - C2;
  return {zeta, fn: (t) => 1 + C1 * Math.exp(r1 * t) + C2 * Math.exp(r2 * t)};
}

function settleTime(fn) {
  let last = 0;
  for (let t = 0; t <= MAX_DURATION_S; t += 0.001) {
    if (Math.abs(fn(t) - 1) > SETTLE_EPS) last = t;
  }
  return {time: last, capped: last >= MAX_DURATION_S - 0.002};
}

function bounceModel({bounciness, gravity}) {
  const t0 = Math.sqrt(2 / gravity);
  const hops = [];
  let start = t0;
  let speed = gravity * t0 * bounciness;
  while ((speed * speed) / (2 * gravity) > SETTLE_EPS * 2 && hops.length < 40) {
    const len = (2 * speed) / gravity;
    hops.push({start, len, speed});
    start += len;
    speed *= bounciness;
  }
  const fn = (t) => {
    if (t <= t0) return 0.5 * gravity * t * t;
    const hop = hops.find((h) => t < h.start + h.len);
    if (!hop) return 1;
    const tau = t - hop.start;
    return 1 - (hop.speed * tau - 0.5 * gravity * tau * tau);
  };
  const impacts = [t0, ...hops.map((h) => h.start + h.len)];
  return {fn, total: start, hops: hops.length, impacts, firstHop: bounciness * bounciness};
}

function buildMotion(state) {
  if (state.mode === 'bounce') {
    const b = bounceModel(state);
    const duration = Math.ceil(b.total * 100) / 100;
    return {
      ...b, duration, capped: false, ratio: b.hops, overshoot: 0,
      ease: (p) => (p >= 1 ? 1 : b.fn(p * duration)),
      extra: b.impacts.map((t) => t / duration).filter((p) => p > 0 && p < 1)
    };
  }
  const s = springFn(state);
  const settle = settleTime(s.fn);
  const duration = Math.max(0.05, Math.ceil(settle.time * 100) / 100);
  const ease = (p) => (p >= 1 ? 1 : s.fn(p * duration));
  return {duration, capped: settle.capped, ratio: s.zeta, ease, extra: [], overshoot: 0};
}

function sample(ease, extra) {
  const xs = Array.from({length: SAMPLES + 1}, (_, i) => i / SAMPLES);
  const all = [...new Set([...xs, ...extra])].sort((a, b) => a - b);
  return all.map((x) => ({x, y: x === 0 ? 0 : x === 1 ? 1 : ease(x)}));
}

/* Iterative Ramer-Douglas-Peucker using vertical distance (error in progress at a given time). */
function rdp(points, eps) {
  const keep = new Array(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const pa = points[a];
    const pb = points[b];
    let worst = -1;
    let idx = -1;
    for (let i = a + 1; i < b; i += 1) {
      const p = points[i];
      const lineY = pa.y + ((pb.y - pa.y) * (p.x - pa.x)) / (pb.x - pa.x || 1);
      const d = Math.abs(p.y - lineY);
      if (d > worst) { worst = d; idx = i; }
    }
    if (worst > eps && idx > 0) {
      keep[idx] = true;
      stack.push([a, idx], [idx, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

function maxError(points, kept) {
  let j = 0;
  let worst = 0;
  points.forEach((p) => {
    while (j < kept.length - 2 && kept[j + 1].x < p.x) j += 1;
    const a = kept[j];
    const b = kept[j + 1] || a;
    const y = b.x === a.x ? a.y : a.y + ((b.y - a.y) * (p.x - a.x)) / (b.x - a.x);
    worst = Math.max(worst, Math.abs(p.y - y));
  });
  return worst;
}

const fmt = (v, d) => {
  const s = Number(v.toFixed(d)).toString();
  return s === '-0' ? '0' : s;
};

function toLinear(kept) {
  const rounded = kept.map((p) => ({x: Number((p.x * 100).toFixed(2)), y: fmt(p.y, 4)}));
  const last = rounded.length - 1;
  /* A stop may drop its percentage when it sits exactly halfway between two explicit neighbours. */
  const {parts} = rounded.reduce((acc, p, i) => {
    if (i === 0 || i === last) return {parts: [...acc.parts, p.y], omitted: false};
    const even = Math.abs(p.x - (rounded[i - 1].x + rounded[i + 1].x) / 2) < 0.006;
    const omit = even && !acc.omitted && i + 1 < last;
    return {parts: [...acc.parts, omit ? p.y : `${p.y} ${fmt(p.x, 2)}%`], omitted: omit};
  }, {parts: [], omitted: false});
  return `linear(${parts.join(', ')})`;
}

const epsFor = (precision) => Math.pow(10, -1.3 - (precision / 100) * 2.4);

function compute(state) {
  const motion = buildMotion(state);
  const points = sample(motion.ease, motion.extra);
  const kept = rdp(points, epsFor(state.precision));
  const maxY = Math.max(...points.map((p) => p.y));
  const easing = toLinear(kept);
  return {
    ...motion, points, kept, easing, maxY,
    error: maxError(points, kept),
    overshoot: state.mode === 'spring' ? Math.max(0, maxY - 1) : motion.firstHop
  };
}

/* ---------- state, URL, storage ---------- */
function sanitize(raw) {
  const base = {...DEFAULT_STATE};
  const mode = raw && raw.mode === 'bounce' ? 'bounce' : 'spring';
  const nums = Object.keys(RANGES).reduce((acc, key) => {
    const v = Number(raw && raw[key]);
    return Number.isFinite(v) ? {...acc, [key]: clamp(v, RANGES[key][0], RANGES[key][1])} : acc;
  }, {});
  return {...base, ...nums, mode};
}

const HASH_KEYS = {mode: 'm', mass: 'ms', stiffness: 'k', damping: 'c', velocity: 'v', bounciness: 'e', gravity: 'g', precision: 'p'};

function stateFromHash() {
  if (!location.hash || location.hash.length < 3) return null;
  const params = new URLSearchParams(location.hash.slice(1));
  const raw = Object.entries(HASH_KEYS).reduce((acc, [key, short]) => (
    params.has(short) ? {...acc, [key]: params.get(short)} : acc
  ), {});
  return Object.keys(raw).length ? sanitize(raw) : null;
}

function hashFor(state) {
  const keys = state.mode === 'spring'
    ? ['mode', 'mass', 'stiffness', 'damping', 'velocity', 'precision']
    : ['mode', 'bounciness', 'gravity', 'precision'];
  const params = new URLSearchParams(keys.map((k) => [HASH_KEYS[k], String(state[k])]));
  return `#${params.toString()}`;
}

function loadLibrary() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LIB_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((it) => it && typeof it.name === 'string' && it.state && typeof it.id === 'string')
      .map((it) => ({id: it.id, name: it.name.slice(0, 24), state: sanitize(it.state)}));
  } catch (err) {
    console.warn('Snapcoil: library could not be read, starting empty.', err);
    return [];
  }
}

function saveLibrary(items) {
  try {
    localStorage.setItem(LIB_KEY, JSON.stringify(items));
    return true;
  } catch (err) {
    console.warn('Snapcoil: library could not be saved.', err);
    return false;
  }
}

/* ---------- DOM helpers ---------- */
const $ = (id) => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';
const LINEAR_OK = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('transition-timing-function', 'linear(0, 0.5 30%, 1)');
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');

function svgEl(tag, attrs) {
  const el = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
  return el;
}

function pathFrom(points, sx, sy) {
  return points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(2)} ${sy(p.y).toFixed(2)}`).join(' ');
}

function thumbSvg(state, w, h) {
  const {kept, maxY} = compute(state);
  const lo = Math.min(0, ...kept.map((p) => p.y));
  const hi = Math.max(1, maxY);
  const svg = svgEl('svg', {viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true'});
  const sy = (y) => h - 1.5 - ((y - lo) / (hi - lo || 1)) * (h - 3);
  svg.appendChild(svgEl('path', {
    d: pathFrom(kept, (x) => 1 + x * (w - 2), sy), fill: 'none', stroke: '#FF7A45', 'stroke-width': 1.6, 'stroke-linejoin': 'round'
  }));
  return svg;
}

let toastTimer = 0;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

async function copyText(text, fallbackNode) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    console.warn('Snapcoil: clipboard unavailable, selecting text instead.', err);
    if (fallbackNode) {
      const range = document.createRange();
      range.selectNodeContents(fallbackNode);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
    return false;
  }
}

/* ---------- graph ---------- */
const graphEl = $('graph');
const head = {line: null, dot: null, sx: null, sy: null};

function drawGraph(state, result) {
  const {w, h, l, r, t, b} = GRAPH;
  const ys = result.points.map((p) => p.y);
  const lo = Math.min(-0.05, Math.min(...ys) - 0.05);
  const hi = Math.max(1.15, Math.max(...ys) + 0.06);
  const sx = (x) => l + x * (w - l - r);
  const sy = (y) => t + (1 - (y - lo) / (hi - lo)) * (h - t - b);
  graphEl.replaceChildren();

  [0, 0.25, 0.5, 0.75, 1].forEach((x) => {
    graphEl.appendChild(svgEl('line', {class: 'grid', x1: sx(x), x2: sx(x), y1: t, y2: h - b}));
    const lbl = svgEl('text', {class: 'lbl', x: sx(x), y: h - 10, 'text-anchor': x === 0 ? 'start' : x === 1 ? 'end' : 'middle'});
    lbl.textContent = `${Math.round(x * result.duration * 1000)}ms`;
    graphEl.appendChild(lbl);
  });
  [0, 0.5, 1].forEach((y) => {
    graphEl.appendChild(svgEl('line', {class: y === 1 ? 'target' : y === 0 ? 'axis' : 'grid', x1: l, x2: w - r, y1: sy(y), y2: sy(y)}));
    const lbl = svgEl('text', {class: 'lbl', x: l - 8, y: sy(y) + 4, 'text-anchor': 'end'});
    lbl.textContent = String(y);
    graphEl.appendChild(lbl);
  });

  const overPts = result.points.map((p) => ({x: p.x, y: state.mode === 'spring' ? Math.max(p.y, 1) : 1}));
  if (state.mode === 'spring' && result.maxY > 1.0005) {
    graphEl.appendChild(svgEl('path', {class: 'over', d: `${pathFrom(overPts, sx, sy)} Z`}));
  }
  const curve = pathFrom(result.points, sx, sy);
  graphEl.appendChild(svgEl('path', {class: 'glow', d: curve}));
  graphEl.appendChild(svgEl('path', {class: 'curve', d: curve}));
  graphEl.appendChild(svgEl('path', {class: 'simp', d: pathFrom(result.kept, sx, sy)}));
  const radius = result.kept.length > 90 ? 2 : 3.4;
  result.kept.forEach((p) => graphEl.appendChild(svgEl('circle', {class: 'pt', cx: sx(p.x), cy: sy(p.y), r: radius})));

  head.line = svgEl('line', {class: 'head-line', x1: l, x2: l, y1: t, y2: h - b, opacity: 0});
  head.dot = svgEl('circle', {class: 'head', cx: sx(0), cy: sy(0), r: 6, opacity: 0});
  head.sx = sx;
  head.sy = sy;
  graphEl.append(head.line, head.dot);
}

function moveHead(p, ease) {
  if (!head.dot) return;
  const visible = p >= 0 && p <= 1;
  head.dot.setAttribute('opacity', visible ? 1 : 0);
  head.line.setAttribute('opacity', visible ? 0.35 : 0);
  if (!visible) return;
  const x = head.sx(p);
  head.dot.setAttribute('cx', x);
  head.dot.setAttribute('cy', head.sy(ease(p)));
  head.line.setAttribute('x1', x);
  head.line.setAttribute('x2', x);
}

/* ---------- previews ---------- */
const PREVIEWS = {
  toggle: {
    alternate: true,
    style: (y, el) => {
      const track = el.parentElement;
      const dist = track.clientWidth - el.offsetWidth - 8;
      return {transform: `translateX(${(y * dist).toFixed(2)}px)`};
    }
  },
  pop: {alternate: false, style: (y) => ({transform: `scale(${(0.25 + 0.75 * y).toFixed(4)})`, opacity: clamp(y * 1.6, 0, 1)})},
  sheet: {alternate: false, style: (y) => ({transform: `translateY(${((1 - y) * 105).toFixed(2)}%)`})},
  tabs: {alternate: true, style: (y) => ({transform: `translateX(${(y * 200).toFixed(2)}%)`})}
};

let current = null;
let loopTimer = 0;
let cycle = 0;
let anims = [];

function keyframesFor(def, el, result, reverse) {
  const at = (y) => def.style(reverse ? 1 - y : y, el);
  if (LINEAR_OK) return {frames: [at(0), at(1)], easing: result.easing};
  const frames = Array.from({length: 61}, (_, i) => ({...at(result.ease(i / 60)), offset: i / 60}));
  return {frames, easing: 'linear'};
}

function playPreview(name, reverse) {
  const el = document.querySelector(`[data-anim="${name}"]`);
  const def = PREVIEWS[name];
  if (!el || !def || !current) return null;
  el.getAnimations().forEach((a) => a.cancel());
  const {frames, easing} = keyframesFor(def, el, current, reverse && def.alternate);
  return el.animate(frames, {duration: current.duration * 1000, easing, fill: 'both'});
}

function playAll() {
  clearTimeout(loopTimer);
  const reverse = cycle % 2 === 1;
  anims = Object.keys(PREVIEWS).map((name) => playPreview(name, reverse)).filter(Boolean);
  cycle += 1;
  if (!REDUCED.matches && current) {
    loopTimer = setTimeout(playAll, current.duration * 1000 + LOOP_PAUSE_MS);
  }
}

function tick() {
  const a = anims[0];
  if (a && current && a.playState === 'running') {
    moveHead(Number(a.currentTime) / (current.duration * 1000), current.ease);
  } else {
    moveHead(-1, null);
  }
  requestAnimationFrame(tick);
}

/* ---------- export ---------- */
let exportTab = 'var';

function slugFor(state) {
  const match = PRESETS.find((p) => matchesPreset(state, p));
  return match ? match.name.toLowerCase() : state.mode;
}

function snippet(state, result, tab) {
  const ms = Math.round(result.duration * 1000);
  const slug = slugFor(state);
  if (tab === 'rule') {
    return `.knob {\n  transition: transform ${ms}ms ${result.easing};\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .knob { transition-duration: 1ms; }\n}`;
  }
  if (tab === 'js') {
    return `element.animate(\n  [{transform: 'translateX(0)'}, {transform: 'translateX(240px)'}],\n  {\n    duration: ${ms},\n    easing: '${result.easing}',\n    fill: 'both'\n  }\n);`;
  }
  return `:root {\n  --ease-${slug}: ${result.easing};\n  --ease-${slug}-duration: ${ms}ms;\n}\n\n/* use: transition: transform var(--ease-${slug}-duration) var(--ease-${slug}); */`;
}

const COPY_LABELS = {var: 'Copy CSS', rule: 'Copy rule', js: 'Copy JS'};

function renderExport() {
  $('code').textContent = snippet(state, current, exportTab);
  $('copyBtn').textContent = COPY_LABELS[exportTab];
  document.querySelectorAll('.tabs-row [role="tab"]').forEach((tab) => {
    const on = tab.dataset.tab === exportTab;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    if (on) $('codePanel').setAttribute('aria-labelledby', tab.id);
  });
}

/* ---------- controls ---------- */
let state = {...DEFAULT_STATE};
const SLIDERS = ['mass', 'stiffness', 'damping', 'velocity', 'bounciness', 'gravity', 'precision'];
const OUT_FMT = {
  mass: (v) => `${fmt(v, 1)} kg`,
  stiffness: (v) => `${fmt(v, 0)}`,
  damping: (v) => `${fmt(v, 1)}`,
  velocity: (v) => `${fmt(v, 1)}/s`,
  bounciness: (v) => fmt(v, 2),
  gravity: (v) => `${fmt(v, 1)} g`,
  precision: (v) => `±${fmt(epsFor(v) * 100, 2)}%`
};

function matchesPreset(s, p) {
  if (s.mode !== p.mode) return false;
  const keys = p.mode === 'spring' ? ['mass', 'stiffness', 'damping', 'velocity'] : ['bounciness', 'gravity'];
  return keys.every((k) => Math.abs(s[k] - p[k]) < 1e-9);
}

function syncControls() {
  SLIDERS.forEach((key) => {
    const input = $(key);
    input.value = String(state[key]);
    const [lo, hi] = RANGES[key];
    input.style.setProperty('--fill', `${((state[key] - lo) / (hi - lo)) * 100}%`);
    $(`${key}Out`).textContent = OUT_FMT[key](state[key]);
  });
  document.querySelectorAll('.seg-btn').forEach((btn) => {
    const on = btn.dataset.mode === state.mode;
    btn.setAttribute('aria-checked', String(on));
    btn.tabIndex = on ? 0 : -1;
  });
  $('springSliders').hidden = state.mode !== 'spring';
  $('bounceSliders').hidden = state.mode !== 'bounce';
  document.querySelectorAll('.chip').forEach((chip) => {
    chip.setAttribute('aria-pressed', String(matchesPreset(state, PRESETS[Number(chip.dataset.i)])));
  });
}

function renderReadouts() {
  const r = current;
  $('rDuration').textContent = String(Math.round(r.duration * 1000));
  const spring = state.mode === 'spring';
  $('lRatio').textContent = spring ? 'ζ' : 'hops';
  $('rRatio').textContent = spring ? fmt(r.ratio, 2) : String(r.ratio);
  $('lOver').textContent = spring ? 'overshoot' : 'first hop';
  $('rOvershoot').textContent = `${fmt(r.overshoot * 100, 1)}%`;
  $('rWarn').hidden = !r.capped;
  $('rPoints').textContent = String(r.kept.length);
  $('rError').textContent = `${fmt(r.error * 100, 2)}%`;
  $('rChars').textContent = String(r.easing.length);
  graphEl.setAttribute('aria-label', `${spring ? 'Spring' : 'Bounce'} easing curve over ${Math.round(r.duration * 1000)} ms, ${r.kept.length} points kept`);
}

let hashTimer = 0;
let replayTimer = 0;

function update(next, {replay = true} = {}) {
  state = sanitize(next);
  current = compute(state);
  syncControls();
  renderReadouts();
  drawGraph(state, current);
  renderExport();
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => history.replaceState(null, '', hashFor(state)), 200);
  if (replay) {
    clearTimeout(replayTimer);
    replayTimer = setTimeout(() => { cycle = 0; playAll(); }, 120);
  }
}

function buildPresets() {
  const wrap = $('presets');
  PRESETS.forEach((p, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.dataset.i = String(i);
    btn.setAttribute('aria-pressed', 'false');
    btn.appendChild(thumbSvg({...DEFAULT_STATE, ...p}, 22, 12));
    btn.appendChild(document.createTextNode(p.name));
    btn.addEventListener('click', () => update({...state, ...p}));
    wrap.appendChild(btn);
  });
}

/* ---------- library ---------- */
let library = loadLibrary();

function renderLibrary() {
  const list = $('library');
  list.replaceChildren();
  library.forEach((item) => {
    const li = document.createElement('li');
    const load = document.createElement('button');
    load.type = 'button';
    load.className = 'lib-load';
    load.appendChild(thumbSvg(item.state, 36, 22));
    const name = document.createElement('span');
    name.textContent = item.name;
    load.appendChild(name);
    load.setAttribute('aria-label', `Load ${item.name}`);
    load.addEventListener('click', () => { update(item.state); toast(`Loaded ${item.name}`); });
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'lib-del';
    del.textContent = '×';
    del.setAttribute('aria-label', `Delete ${item.name}`);
    del.addEventListener('click', () => {
      library = library.filter((it) => it.id !== item.id);
      saveLibrary(library);
      renderLibrary();
      toast(`Deleted ${item.name}`);
    });
    li.append(load, del);
    list.appendChild(li);
  });
  $('libEmpty').hidden = library.length > 0;
}

function onSave(event) {
  event.preventDefault();
  const input = $('saveName');
  const fallback = PRESETS.find((p) => matchesPreset(state, p));
  const name = (input.value.trim() || (fallback ? `${fallback.name} copy` : `Curve ${library.length + 1}`)).slice(0, 24);
  const item = {id: `c${Date.now().toString(36)}${library.length}`, name, state: {...state}};
  library = [item, ...library].slice(0, 24);
  const ok = saveLibrary(library);
  input.value = '';
  renderLibrary();
  toast(ok ? `Saved ${name}` : 'Saved for this visit only (storage is blocked)');
}

/* ---------- wiring ---------- */
function bindKeysAcross(selector, onPick) {
  const items = () => [...document.querySelectorAll(selector)];
  items().forEach((el) => el.addEventListener('keydown', (e) => {
    const list = items();
    const i = list.indexOf(el);
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const target = list[(i + step + list.length) % list.length];
    target.focus();
    onPick(target);
  }));
}

function bind() {
  SLIDERS.forEach((key) => {
    $(key).addEventListener('input', (e) => update({...state, [key]: Number(e.target.value)}, {replay: true}));
  });
  document.querySelectorAll('.seg-btn').forEach((btn) => btn.addEventListener('click', () => update({...state, mode: btn.dataset.mode})));
  bindKeysAcross('.seg-btn', (btn) => update({...state, mode: btn.dataset.mode}));
  const pickTab = (tab) => { exportTab = tab.dataset.tab; renderExport(); };
  document.querySelectorAll('.tabs-row [role="tab"]').forEach((tab) => tab.addEventListener('click', () => pickTab(tab)));
  bindKeysAcross('.tabs-row [role="tab"]', pickTab);

  document.querySelectorAll('.pv').forEach((btn) => btn.addEventListener('click', () => {
    const a = playPreview(btn.dataset.pv, false);
    if (a && btn.dataset.pv === 'toggle') anims = [a, ...anims.slice(1)];
  }));
  $('replayBtn').addEventListener('click', () => { cycle = 0; playAll(); });
  $('copyBtn').addEventListener('click', async () => {
    const ok = await copyText($('code').textContent, $('code'));
    if (ok) {
      $('copyBtn').textContent = 'Copied';
      setTimeout(renderExport, 1400);
      toast('Copied to clipboard');
    } else {
      toast('Selected: press Ctrl or Cmd + C to copy');
    }
  });
  $('shareBtn').addEventListener('click', async () => {
    history.replaceState(null, '', hashFor(state));
    const ok = await copyText(location.href, null);
    toast(ok ? 'Share link copied' : 'Copy the address bar to share this curve');
  });
  $('resetBtn').addEventListener('click', () => {
    exportTab = 'var';
    update({...DEFAULT_STATE});
    toast('Reset to Snappy');
  });
  $('saveForm').addEventListener('submit', onSave);
  window.addEventListener('hashchange', () => {
    const fromHash = stateFromHash();
    if (fromHash) update(fromHash);
  });
  REDUCED.addEventListener('change', () => { cycle = 0; playAll(); });
}

function init() {
  $('supportNote').hidden = LINEAR_OK;
  buildPresets();
  bind();
  renderLibrary();
  update(stateFromHash() || {...DEFAULT_STATE});
  requestAnimationFrame(tick);
}

init();
