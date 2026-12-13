'use strict';

/* ---------- Constants ---------- */
const STORAGE_KEY = 'brimplate.v1';
const MACROS = [
  { key: 'kcal', label: 'Calories', unit: 'kcal', color: 'var(--kcal)' },
  { key: 'p', label: 'Protein', unit: 'g', color: 'var(--p)' },
  { key: 'c', label: 'Carbs', unit: 'g', color: 'var(--c)' },
  { key: 'f', label: 'Fat', unit: 'g', color: 'var(--f)' },
];
const MEALS = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
  { key: 'snack', label: 'Snacks' },
];
const SOLVER = {
  maxFoods: 3, sweeps: 40, minGrams: 15, step: 5, overPenalty: 2,
  extraFoodCost: 0.0008, maxKcalPerFood: 650, maxGrams: 300, plans: 3,
};
// Largest sensible single serving (g) so plans stay realistic; others default to SOLVER.maxGrams
const SERVING_CAP = {
  chicken: 220, turkey: 120, salmon: 200, tuna: 220, prawns: 200, beef: 200, tofu: 250, eggs: 200,
  whey: 30, cheddar: 60, mozzarella: 125, oats: 100, granola: 80, bread: 120, wrap: 120, hummus: 90,
  broccoli: 200, spinach: 150, berries: 150, banana: 240, apple: 180, avocado: 150, 'olive-oil': 14,
  pb: 32, almonds: 45, chocolate: 40, honey: 21, milk: 500, cottage: 250, 'greek-yog': 300, skyr: 300,
};
const ON_TARGET = { kcal: 60, p: 8 };
const RING_R = 52;
const RING_LEN = 2 * Math.PI * RING_R;
const TOAST_MS = 6000;

// name, kcal, protein, carbs, fat per 100 g, optional natural unit
const BUILTIN_FOODS = [
  ['eggs', 'Eggs', 143, 12.6, 0.7, 9.5, ['egg', 50]],
  ['greek-yog', 'Greek yoghurt 0%', 59, 10.3, 3.6, 0.4],
  ['skyr', 'Skyr', 63, 11, 4, 0.2],
  ['cottage', 'Cottage cheese', 98, 11, 3.4, 4.3],
  ['chicken', 'Chicken breast, cooked', 165, 31, 0, 3.6],
  ['turkey', 'Turkey slices', 104, 18, 3, 2, ['slice', 20]],
  ['salmon', 'Salmon, baked', 206, 22, 0, 12],
  ['tuna', 'Tuna in water, drained', 116, 26, 0, 1, ['can', 110]],
  ['prawns', 'Prawns, cooked', 99, 24, 0.2, 0.3],
  ['beef', 'Lean beef mince, cooked', 170, 26, 0, 7],
  ['tofu', 'Tofu, firm', 144, 17, 3, 9],
  ['edamame', 'Edamame', 121, 12, 9, 5],
  ['whey', 'Whey protein', 400, 80, 8, 6, ['scoop', 30]],
  ['milk', 'Milk, semi-skimmed', 50, 3.4, 4.8, 1.7, ['glass', 250]],
  ['cheddar', 'Cheddar', 403, 25, 1.3, 33, ['slice', 20]],
  ['mozzarella', 'Mozzarella, light', 254, 24, 3, 16],
  ['oats', 'Rolled oats', 389, 16.9, 66, 6.9],
  ['granola', 'Granola', 471, 10, 64, 20],
  ['bread', 'Wholemeal bread', 247, 13, 41, 3.4, ['slice', 40]],
  ['wrap', 'Tortilla wrap', 310, 8, 52, 7.5, ['wrap', 60]],
  ['rice', 'White rice, cooked', 130, 2.7, 28, 0.3],
  ['brown-rice', 'Brown rice, cooked', 123, 2.7, 26, 1],
  ['pasta', 'Pasta, cooked', 158, 5.8, 31, 0.9],
  ['quinoa', 'Quinoa, cooked', 120, 4.4, 21, 1.9],
  ['potato', 'Potato, boiled', 87, 1.9, 20, 0.1],
  ['sweet-potato', 'Sweet potato, baked', 90, 2, 21, 0.2],
  ['lentils', 'Lentils, cooked', 116, 9, 20, 0.4],
  ['chickpeas', 'Chickpeas, cooked', 164, 8.9, 27, 2.6],
  ['black-beans', 'Black beans, cooked', 132, 8.9, 24, 0.5],
  ['hummus', 'Hummus', 166, 8, 14, 10, ['tbsp', 30]],
  ['broccoli', 'Broccoli', 35, 2.4, 7, 0.4],
  ['spinach', 'Spinach', 23, 2.9, 3.6, 0.4],
  ['banana', 'Banana', 89, 1.1, 23, 0.3, ['banana', 120]],
  ['apple', 'Apple', 52, 0.3, 14, 0.2, ['apple', 180]],
  ['berries', 'Blueberries', 57, 0.7, 14, 0.3],
  ['avocado', 'Avocado', 160, 2, 9, 15, ['half', 75]],
  ['olive-oil', 'Olive oil', 884, 0, 0, 100, ['tbsp', 14]],
  ['pb', 'Peanut butter', 588, 25, 20, 50, ['tbsp', 16]],
  ['almonds', 'Almonds', 579, 21, 22, 50, ['handful', 30]],
  ['chocolate', 'Dark chocolate 70%', 598, 7.8, 46, 43, ['square', 10]],
  ['honey', 'Honey', 304, 0.3, 82, 0, ['tsp', 7]],
].map(([id, name, kcal, p, c, f, unit]) =>
  Object.freeze({ id, name, kcal, p, c, f, unit: unit ? { name: unit[0], g: unit[1] } : null, custom: false }));

const DEMO_PANTRY = ['eggs', 'greek-yog', 'cottage', 'chicken', 'salmon', 'tuna', 'tofu', 'bread', 'rice',
  'potato', 'sweet-potato', 'broccoli', 'spinach', 'avocado', 'olive-oil', 'lentils', 'pasta', 'banana',
  'berries', 'whey', 'pb', 'oats', 'milk'];
const DEMO_TODAY = [
  ['oats', 70, 'breakfast'], ['milk', 250, 'breakfast'], ['banana', 120, 'breakfast'], ['pb', 16, 'breakfast'],
  ['chicken', 130, 'lunch'], ['rice', 220, 'lunch'], ['broccoli', 100, 'lunch'], ['olive-oil', 10, 'lunch'],
  ['greek-yog', 170, 'snack'],
];
const DEMO_DAY_TEMPLATES = [
  [['oats', 80, 'breakfast'], ['milk', 250, 'breakfast'], ['chicken', 160, 'lunch'], ['rice', 250, 'lunch'],
    ['salmon', 150, 'dinner'], ['potato', 250, 'dinner'], ['broccoli', 120, 'dinner'], ['greek-yog', 200, 'snack']],
  [['eggs', 150, 'breakfast'], ['bread', 80, 'breakfast'], ['tuna', 110, 'lunch'], ['wrap', 120, 'lunch'],
    ['beef', 150, 'dinner'], ['pasta', 280, 'dinner'], ['almonds', 30, 'snack'], ['banana', 120, 'snack']],
  [['skyr', 250, 'breakfast'], ['granola', 50, 'breakfast'], ['lentils', 250, 'lunch'], ['bread', 40, 'lunch'],
    ['tofu', 200, 'dinner'], ['brown-rice', 250, 'dinner'], ['olive-oil', 14, 'dinner'], ['whey', 30, 'snack']],
];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/* ---------- Pure helpers ---------- */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round1 = (v) => Math.round(v * 10) / 10;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function dateKey(d) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}
function daysAgo(n) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}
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
let idCounter = 0;
const newId = (prefix) => `${prefix}-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;

function nutrients(food, grams) {
  const k = grams / 100;
  return { kcal: food.kcal * k, p: food.p * k, c: food.c * k, f: food.f * k };
}
function addN(a, b) {
  return { kcal: a.kcal + b.kcal, p: a.p + b.p, c: a.c + b.c, f: a.f + b.f };
}
const ZERO = Object.freeze({ kcal: 0, p: 0, c: 0, f: 0 });

function formatPortion(food, grams) {
  if (food.unit) {
    const n = grams / food.unit.g;
    if (Math.abs(n - Math.round(n)) < 0.01 && n >= 1) {
      const count = Math.round(n);
      const plural = count === 1 ? food.unit.name : pluralise(food.unit.name);
      return `${count} ${plural}`;
    }
  }
  return `${Math.round(grams)} g`;
}
// "4 eggs" needs no name after it; "2 slices" does ("2 slices wholemeal bread")
function portionSuffix(food, grams) {
  const name = food.name.toLowerCase();
  const portion = formatPortion(food, grams);
  const unitWord = food.unit ? food.unit.name.toLowerCase() : '';
  const namedByUnit = !portion.endsWith(' g') && unitWord && name.startsWith(unitWord);
  return namedByUnit ? '' : ` ${name}`;
}
function pluralise(word) {
  if (word === 'half') return 'halves';
  if (/(ch|sh|s)$/.test(word)) return `${word}es`;
  return `${word}s`;
}

/* ---------- State ---------- */
function buildDemoState() {
  const log = {};
  const rand = mulberry32(1213);
  for (let i = 6; i >= 1; i -= 1) {
    const tpl = DEMO_DAY_TEMPLATES[i % DEMO_DAY_TEMPLATES.length];
    const scale = 0.82 + rand() * 0.34;
    log[dateKey(daysAgo(i))] = tpl.map(([foodId, g, meal]) =>
      ({ id: newId('e'), foodId, grams: Math.round((g * scale) / 5) * 5, meal }));
  }
  log[dateKey(daysAgo(0))] = DEMO_TODAY.map(([foodId, grams, meal]) => ({ id: newId('e'), foodId, grams, meal }));
  return {
    targets: { weight: 72, pPerKg: 2.1, p: 151, c: 215, f: 70, kcal: 2100 },
    customFoods: [],
    pantry: DEMO_PANTRY.slice(),
    log,
  };
}

function validEntry(e) {
  return e && typeof e.id === 'string' && typeof e.foodId === 'string' && isNum(e.grams) && e.grams > 0 &&
    MEALS.some((m) => m.key === e.meal);
}
function validFood(f) {
  return f && typeof f.id === 'string' && typeof f.name === 'string' && f.name.length > 0 &&
    ['kcal', 'p', 'c', 'f'].every((k) => isNum(f[k]) && f[k] >= 0) &&
    (f.unit === null || (f.unit && typeof f.unit.name === 'string' && isNum(f.unit.g) && f.unit.g > 0));
}
function parseState(raw) {
  const s = JSON.parse(raw);
  const t = s && s.targets;
  const targetsOk = t && ['weight', 'pPerKg', 'p', 'c', 'f', 'kcal'].every((k) => isNum(t[k]) && t[k] >= 0) &&
    t.kcal > 0 && t.p > 0;
  if (!targetsOk || !Array.isArray(s.customFoods) || !Array.isArray(s.pantry) || !s.log || typeof s.log !== 'object') {
    throw new Error('Saved data has an unexpected shape.');
  }
  if (!s.customFoods.every(validFood) || !s.pantry.every((id) => typeof id === 'string')) {
    throw new Error('Saved foods are malformed.');
  }
  const log = Object.fromEntries(Object.entries(s.log)
    .filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(v))
    .map(([k, v]) => [k, v.filter(validEntry)]));
  return { targets: { ...t }, customFoods: s.customFoods.map((f) => ({ ...f, custom: true })), pantry: s.pantry.slice(), log };
}

function loadState() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (err) {
    console.warn('Brimplate: storage unavailable', err);
    return { state: buildDemoState(), notice: 'Storage is blocked in this browser, so changes will not be saved.' };
  }
  if (!raw) return { state: buildDemoState(), notice: '' };
  try {
    return { state: parseState(raw), notice: '' };
  } catch (err) {
    console.warn('Brimplate: could not read saved data', err);
    return { state: buildDemoState(), notice: 'Saved data could not be read, so the demo day was loaded instead.' };
  }
}

function saveState(s) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch (err) {
    console.warn('Brimplate: save failed', err);
    showNotice('Could not save to this browser. Your changes last only until you close the tab.');
  }
}

let state;
let lastDeleted = null;
let toastTimer = 0;

function allFoods(s) { return BUILTIN_FOODS.concat(s.customFoods); }
function foodMap(s) { return new Map(allFoods(s).map((f) => [f.id, f])); }
function todayKey() { return dateKey(new Date()); }
function dayEntries(s, key) { return s.log[key] || []; }

function totalsFor(s, entries) {
  const map = foodMap(s);
  return entries.reduce((acc, e) => {
    const food = map.get(e.foodId);
    return food ? addN(acc, nutrients(food, e.grams)) : acc;
  }, ZERO);
}

function setState(next) {
  state = next;
  saveState(state);
  render();
}

function withEntries(s, key, entries) {
  return { ...s, log: { ...s.log, [key]: entries } };
}

/* ---------- Solver ---------- */
function gapOf(targets, eaten) {
  return {
    kcal: Math.max(0, targets.kcal - eaten.kcal), p: Math.max(0, targets.p - eaten.p),
    c: Math.max(0, targets.c - eaten.c), f: Math.max(0, targets.f - eaten.f),
  };
}
const KEYS = ['kcal', 'p', 'c', 'f'];

function maxGramsFor(food) {
  const byEnergy = food.kcal > 0 ? (SOLVER.maxKcalPerFood * 100) / food.kcal : SOLVER.maxGrams;
  const byUnit = food.unit ? food.unit.g * 4 : SOLVER.maxGrams;
  const cap = SERVING_CAP[food.id] || Math.min(SOLVER.maxGrams, byUnit);
  return Math.min(cap, byEnergy);
}

// Bounded coordinate-descent least squares: minimise sum_k (w_k (A x - r)_k)^2, 0 <= x_j <= max_j
function solvePortions(foods, gap, weights) {
  const cols = foods.map((food) => KEYS.map((k, i) => (food[k] / 100) * weights[i]));
  const b = KEYS.map((k, i) => gap[k] * weights[i]);
  const norms = cols.map((col) => col.reduce((s, v) => s + v * v, 0));
  const x = foods.map(() => 0);
  const resid = b.slice();
  for (let sweep = 0; sweep < SOLVER.sweeps; sweep += 1) {
    for (let j = 0; j < foods.length; j += 1) {
      if (norms[j] === 0) continue;
      const col = cols[j];
      let dot = 0;
      for (let k = 0; k < 4; k += 1) dot += col[k] * (resid[k] + col[k] * x[j]);
      const nx = clamp(dot / norms[j], 0, maxGramsFor(foods[j]));
      const dx = nx - x[j];
      if (dx !== 0) {
        for (let k = 0; k < 4; k += 1) resid[k] -= col[k] * dx;
        x[j] = nx;
      }
    }
  }
  return x;
}

function roundPortion(food, grams) {
  const cap = maxGramsFor(food);
  if (food.unit) {
    const n = Math.min(Math.round(grams / food.unit.g), Math.max(1, Math.floor(cap / food.unit.g + 1e-9)));
    return n >= 1 ? n * food.unit.g : 0;
  }
  const g = Math.min(Math.round(grams / SOLVER.step) * SOLVER.step, Math.floor(cap / SOLVER.step) * SOLVER.step);
  return g >= SOLVER.minGrams ? g : 0;
}

function scorePlan(items, gap, targets) {
  const got = items.reduce((acc, it) => addN(acc, nutrients(it.food, it.grams)), ZERO);
  let score = 0;
  KEYS.forEach((k) => {
    const err = (got[k] - gap[k]) / targets[k];
    score += err * err;
    if (k === 'kcal' && err > 0) score += SOLVER.overPenalty * err * err;
  });
  score += items.length * SOLVER.extraFoodCost;
  const fit = KEYS.reduce((acc, k) => {
    const denom = Math.max(gap[k], targets[k] * 0.1);
    return acc + clamp(1 - Math.abs(got[k] - gap[k]) / denom, 0, 1);
  }, 0) / KEYS.length;
  return { got, score, fit };
}

function* subsets(n, maxSize) {
  for (let i = 0; i < n; i += 1) {
    yield [i];
    if (maxSize < 2) continue;
    for (let j = i + 1; j < n; j += 1) {
      yield [i, j];
      if (maxSize < 3) continue;
      for (let k = j + 1; k < n; k += 1) yield [i, j, k];
    }
  }
}

function solvePlans(gap, targets, pantryFoods) {
  const weights = KEYS.map((k) => 1 / targets[k]);
  const best = new Map();
  let combos = 0;
  for (const idx of subsets(pantryFoods.length, SOLVER.maxFoods)) {
    combos += 1;
    const foods = idx.map((i) => pantryFoods[i]);
    const x = solvePortions(foods, gap, weights);
    const items = foods.map((food, j) => ({ food, grams: roundPortion(food, x[j]) })).filter((it) => it.grams > 0);
    if (items.length === 0) continue;
    const key = items.map((it) => `${it.food.id}:${it.grams}`).sort().join('|');
    if (best.has(key)) continue;
    best.set(key, { items, ...scorePlan(items, gap, targets) });
  }
  const ranked = [...best.values()].sort((a, b) => a.score - b.score);
  return { plans: pickDiverse(ranked, SOLVER.plans), combos };
}

// Each option gets a different lead food (its biggest calorie source), so the three feel different
function leadFood(plan) {
  return plan.items.reduce((a, b) => (b.food.kcal * b.grams > a.food.kcal * a.grams ? b : a)).food.id;
}
function pickDiverse(ranked, count) {
  const picked = [];
  const leads = new Set();
  for (const plan of ranked) {
    if (picked.length === count) break;
    const lead = leadFood(plan);
    if (!leads.has(lead)) {
      leads.add(lead);
      picked.push(plan);
    }
  }
  for (const plan of ranked) {
    if (picked.length === count) break;
    if (!picked.includes(plan)) picked.push(plan);
  }
  return picked;
}

/* ---------- DOM helpers ---------- */
const $ = (id) => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  applyAttrs(node, attrs);
  [].concat(children).forEach((c) => node.append(c instanceof Node ? c : document.createTextNode(String(c))));
  return node;
}
function svg(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  [].concat(children).forEach((c) => node.append(c instanceof Node ? c : document.createTextNode(String(c))));
  return node;
}
function applyAttrs(node, attrs) {
  Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v === true) node.setAttribute(k, '');
    else if (v !== false && v !== null && v !== undefined) node.setAttribute(k, v);
  });
}
function fmt(k, v) {
  return k === 'kcal' ? Math.round(v).toLocaleString() : String(Math.round(v));
}

/* ---------- Rendering ---------- */
const ringNodes = {};
function buildRings() {
  const host = $('rings');
  MACROS.forEach((m) => {
    const bar = svg('circle', {
      class: 'bar', cx: 64, cy: 64, r: RING_R, fill: 'none', stroke: m.color, 'stroke-width': 12,
      'stroke-linecap': 'round', 'stroke-dasharray': RING_LEN, 'stroke-dashoffset': RING_LEN,
      transform: 'rotate(-90 64 64)',
    });
    const num = svg('text', { class: 'num', x: 64, y: 66, 'text-anchor': 'middle' }, '0');
    const of = svg('text', { class: 'of', x: 64, y: 86, 'text-anchor': 'middle' }, '');
    const icon = svg('svg', { viewBox: '0 0 128 128', role: 'img', 'aria-label': m.label }, [
      svg('circle', { class: 'track', cx: 64, cy: 64, r: RING_R, fill: 'none', 'stroke-width': 12 }), bar, num, of,
    ]);
    const left = el('div', { class: 'left' });
    host.append(el('div', { class: 'ring' }, [icon, el('div', { class: 'label', style: `color:${m.color}` }, m.label), left]));
    ringNodes[m.key] = { bar, num, of, left, icon };
  });
}

function renderRings(eaten, targets) {
  MACROS.forEach((m) => {
    const n = ringNodes[m.key];
    const ratio = eaten[m.key] / targets[m.key];
    const over = eaten[m.key] - targets[m.key];
    n.bar.setAttribute('stroke-dashoffset', String(RING_LEN * (1 - clamp(ratio, 0, 1))));
    n.bar.setAttribute('stroke', over > (m.key === 'kcal' ? 50 : 5) ? 'var(--over)' : m.color);
    n.num.textContent = fmt(m.key, eaten[m.key]);
    n.of.textContent = `of ${fmt(m.key, targets[m.key])} ${m.unit}`;
    const isOver = over > 0.5;
    n.left.className = isOver ? 'left over' : 'left';
    n.left.textContent = isOver ? `+${fmt(m.key, over)} ${m.unit} over` : `${fmt(m.key, -over)} ${m.unit} left`;
    n.icon.setAttribute('aria-label', `${m.label}: ${fmt(m.key, eaten[m.key])} of ${fmt(m.key, targets[m.key])} ${m.unit}`);
  });
}

function renderHeadline(gap) {
  const h = $('headline');
  h.textContent = '';
  if (gap.kcal < ON_TARGET.kcal && gap.p < ON_TARGET.p) {
    h.append('Day complete. Nicely done.');
    return;
  }
  const lead = gap.p >= ON_TARGET.p ? `${Math.round(gap.p)} g protein` : `${Math.round(gap.kcal)} kcal`;
  h.append(el('b', {}, lead), ' to go');
}

function defaultMeal(entries) {
  const used = new Set(entries.map((e) => e.meal));
  const free = ['breakfast', 'lunch', 'dinner'].find((k) => !used.has(k));
  return free || 'snack';
}

function mealSelect(selected, attrs) {
  const sel = el('select', attrs);
  MEALS.forEach((m) => sel.append(el('option', { value: m.key, selected: m.key === selected }, m.label)));
  return sel;
}

function renderPlans(eaten, gap, entries) {
  const host = $('plans');
  host.textContent = '';
  const t = state.targets;
  $('gap-label').textContent = `Remaining: ${fmt('kcal', gap.kcal)} kcal · ${Math.round(gap.p)} P · ${Math.round(gap.c)} C · ${Math.round(gap.f)} F`;
  if (gap.kcal < ON_TARGET.kcal && gap.p < ON_TARGET.p) {
    host.append(el('div', { class: 'empty-state' }, [el('strong', {}, 'You are on target.'), 'Nothing left to fill today.']));
    $('solve-meta').textContent = '';
    return;
  }
  const map = foodMap(state);
  const pantryFoods = state.pantry.map((id) => map.get(id)).filter(Boolean);
  if (pantryFoods.length === 0) {
    host.append(el('div', { class: 'empty-state' }, [el('strong', {}, 'Your kitchen is empty.'),
      'Tick a few foods under "In my kitchen" and plans will appear here.']));
    $('solve-meta').textContent = '';
    return;
  }
  const t0 = performance.now();
  const { plans, combos } = solvePlans(gap, t, pantryFoods);
  const ms = performance.now() - t0;
  const meal = defaultMeal(entries);
  plans.forEach((plan, i) => host.append(planCard(plan, i, eaten, meal)));
  $('solve-meta').textContent = `Searched ${combos.toLocaleString()} combinations of ${pantryFoods.length} kitchen foods in ${Math.max(1, Math.round(ms))} ms.`;
}

function planCard(plan, index, eaten, meal) {
  const t = state.targets;
  const pct = Math.round(plan.fit * 100);
  const items = el('ul', { class: 'plan-items' }, plan.items.map((it) =>
    el('li', {}, [el('b', {}, formatPortion(it.food, it.grams)), portionSuffix(it.food, it.grams)])));
  const proj = el('div', { class: 'proj' }, MACROS.map((m) => {
    const end = eaten[m.key] + plan.got[m.key];
    const width = clamp(end / (t[m.key] * 1.2), 0, 1) * 100;
    const over = end - t[m.key] > (m.key === 'kcal' ? 50 : 5);
    return el('div', { class: 'proj-item' }, [
      `${m.label} ${fmt(m.key, end)}/${fmt(m.key, t[m.key])}`,
      el('div', { class: 'proj-bar', 'aria-hidden': 'true' }, [
        el('span', { style: `width:${width}%;background:${over ? 'var(--over)' : m.color}` }),
        el('i', { style: `left:${100 / 1.2}%` }),
      ]),
    ]);
  }));
  const select = mealSelect(meal, { 'aria-label': `Meal for plan ${index + 1}` });
  const btn = el('button', { type: 'button', class: 'btn primary small' }, `Log as ${labelOf(meal).toLowerCase()}`);
  select.addEventListener('change', () => { btn.textContent = `Log as ${labelOf(select.value).toLowerCase()}`; });
  btn.addEventListener('click', () => logPlan(plan, select.value));
  const kcal = Math.round(plan.got.kcal);
  return el('article', { class: index === 0 ? 'plan best' : 'plan', 'aria-label': `Plan ${index + 1}` }, [
    el('div', { class: 'plan-top' }, [
      el('span', { class: 'plan-name' }, `${index === 0 ? 'Best fit' : `Option ${index + 1}`} · ${kcal} kcal`),
      el('span', { class: pct >= 85 ? 'fit' : 'fit mid' }, `${pct}% match`),
    ]),
    items, proj,
    el('div', { class: 'plan-actions' }, [select, btn]),
  ]);
}
const labelOf = (key) => (MEALS.find((m) => m.key === key) || MEALS[3]).label;

function logPlan(plan, meal) {
  const key = todayKey();
  const added = plan.items.map((it) => ({ id: newId('e'), foodId: it.food.id, grams: it.grams, meal }));
  setState(withEntries(state, key, dayEntries(state, key).concat(added)));
  showToast(`Logged ${added.length} food${added.length > 1 ? 's' : ''} to ${labelOf(meal).toLowerCase()}`, () => {
    const ids = new Set(added.map((a) => a.id));
    setState(withEntries(state, key, dayEntries(state, key).filter((e) => !ids.has(e.id))));
  });
}

function renderLog(entries) {
  const host = $('log');
  host.textContent = '';
  const map = foodMap(state);
  MEALS.forEach((m) => {
    const list = entries.filter((e) => e.meal === m.key);
    const kcal = totalsFor(state, list).kcal;
    const section = el('div', { class: 'meal' }, [
      el('div', { class: 'meal-head' }, [el('h3', {}, m.label), el('span', {}, `${fmt('kcal', kcal)} kcal`)]),
    ]);
    if (list.length === 0) {
      section.append(el('p', { class: 'meal-empty' }, 'Nothing logged yet.'));
    } else {
      section.append(el('ul', { class: 'entries' }, list.map((e) => {
        const food = map.get(e.foodId);
        const name = food ? food.name : 'Removed food';
        const n = food ? nutrients(food, e.grams) : ZERO;
        return el('li', { class: 'entry' }, [
          el('span', { class: 'entry-name', title: name }, [name, el('small', {}, food ? formatPortion(food, e.grams) : `${e.grams} g`)]),
          el('span', { class: 'entry-kcal' }, `${fmt('kcal', n.kcal)} kcal · ${Math.round(n.p)} P`),
          el('button', { type: 'button', class: 'del', 'aria-label': `Delete ${name}`, onclick: () => deleteEntry(e.id) }, '×'),
        ]);
      })));
    }
    host.append(section);
  });
}

function deleteEntry(id) {
  const key = todayKey();
  const entries = dayEntries(state, key);
  const index = entries.findIndex((e) => e.id === id);
  if (index < 0) return;
  const removed = entries[index];
  setState(withEntries(state, key, entries.filter((e) => e.id !== id)));
  const food = foodMap(state).get(removed.foodId);
  showToast(`Removed ${food ? food.name.toLowerCase() : 'entry'}`, () => {
    const now = dayEntries(state, key);
    const restored = [...now.slice(0, index), removed, ...now.slice(index)];
    setState(withEntries(state, key, restored));
  });
}

function renderChips() {
  const host = $('chips');
  host.textContent = '';
  const pantry = new Set(state.pantry);
  const foods = allFoods(state).slice().sort((a, b) => a.name.localeCompare(b.name));
  foods.forEach((food) => {
    host.append(el('button', {
      type: 'button', class: food.custom ? 'chip custom' : 'chip', 'aria-pressed': String(pantry.has(food.id)),
      onclick: () => togglePantry(food.id),
    }, food.name));
  });
  $('pantry-count').textContent = `${state.pantry.length} of ${foods.length} ticked`;
}

function togglePantry(id) {
  const has = state.pantry.includes(id);
  const pantry = has ? state.pantry.filter((p) => p !== id) : state.pantry.concat(id);
  setState({ ...state, pantry });
  const btn = [...$('chips').children].find((b) => b.textContent === foodMap(state).get(id).name);
  if (btn) btn.focus();
}

function renderWeek() {
  const host = $('week');
  host.textContent = '';
  const t = state.targets;
  const days = [6, 5, 4, 3, 2, 1, 0].map((n) => {
    const d = daysAgo(n);
    const entries = dayEntries(state, dateKey(d));
    const tot = totalsFor(state, entries);
    const acc = entries.length ? accuracy(tot, t) : null;
    return { d, n, tot, acc, count: entries.length };
  });
  const W = 700; const H = 230; const top = 20; const base = 170;
  const maxV = Math.max(t.kcal * 1.25, ...days.map((d) => d.tot.kcal));
  const y = (v) => base - (v / maxV) * (base - top);
  const slot = W / 7; const bw = Math.min(56, slot * 0.55);
  const detail = el('p', { class: 'week-detail', 'aria-live': 'polite' }, 'Focus or hover a bar for details.');
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Calories over the last seven days' });
  chart.append(svg('line', { class: 'tline', x1: 0, x2: W, y1: y(t.kcal), y2: y(t.kcal) }));
  chart.append(svg('text', { x: W - 4, y: y(t.kcal) - 6, 'text-anchor': 'end' }, `target ${fmt('kcal', t.kcal)}`));
  days.forEach((day, i) => {
    const cx = slot * i + slot / 2;
    const over = day.tot.kcal > t.kcal + 50;
    const label = `${DAY_NAMES[day.d.getDay()]} ${day.d.getDate()}: ${fmt('kcal', day.tot.kcal)} kcal, ${Math.round(day.tot.p)} g protein${day.acc === null ? ', nothing logged' : `, ${day.acc}% on target`}`;
    const bar = svg('rect', {
      class: `wbar${day.n === 0 ? ' today' : ''}${over ? ' over' : ''}`, x: cx - bw / 2, y: y(day.tot.kcal),
      width: bw, height: Math.max(2, base - y(day.tot.kcal)), rx: 8, tabindex: 0, role: 'img', 'aria-label': label,
    }, [svg('title', {}, label)]);
    const show = () => { detail.textContent = label; };
    bar.addEventListener('mouseenter', show);
    bar.addEventListener('focus', show);
    chart.append(bar);
    chart.append(svg('text', { x: cx, y: base + 22, 'text-anchor': 'middle' }, day.n === 0 ? 'Today' : DAY_NAMES[day.d.getDay()]));
    chart.append(svg('text', { class: 'acc', x: cx, y: base + 42, 'text-anchor': 'middle' }, day.n === 0 ? 'so far' : (day.acc === null ? '–' : `${day.acc}%`)));
  });
  host.append(chart, detail);
  const logged = days.filter((d) => d.acc !== null && d.n > 0);
  const avg = logged.length ? Math.round(logged.reduce((s, d) => s + d.acc, 0) / logged.length) : null;
  $('week-avg').textContent = avg === null ? 'No past days logged yet' : `Past days average ${avg}% on target`;
}

function accuracy(tot, t) {
  const miss = KEYS.reduce((s, k) => s + Math.min(1, Math.abs(tot[k] - t[k]) / t[k]), 0) / KEYS.length;
  return Math.round((1 - miss) * 100);
}

function render() {
  const key = todayKey();
  const entries = dayEntries(state, key);
  const eaten = totalsFor(state, entries);
  const gap = gapOf(state.targets, eaten);
  $('today-label').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  renderRings(eaten, state.targets);
  renderHeadline(gap);
  renderPlans(eaten, gap, entries);
  renderLog(entries);
  renderChips();
  renderWeek();
  updatePreview();
}

/* ---------- Add food (combobox) ---------- */
const search = { selected: null, results: [], active: -1 };

function usageCounts() {
  const counts = new Map();
  Object.values(state.log).forEach((list) => list.forEach((e) => counts.set(e.foodId, (counts.get(e.foodId) || 0) + 1)));
  return counts;
}

function findFoods(query) {
  const q = query.trim().toLowerCase();
  const counts = usageCounts();
  const foods = allFoods(state);
  const rank = (f) => {
    const name = f.name.toLowerCase();
    if (!q) return 0;
    if (name.startsWith(q)) return 0;
    if (name.split(/[\s,]+/).some((w) => w.startsWith(q))) return 1;
    return name.includes(q) ? 2 : -1;
  };
  return foods
    .map((f) => ({ f, r: rank(f), u: counts.get(f.id) || 0 }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || b.u - a.u || a.f.name.localeCompare(b.f.name))
    .slice(0, 8)
    .map((x) => x.f);
}

function openResults() {
  const input = $('search');
  const list = $('results');
  search.results = findFoods(input.value);
  search.active = search.results.length ? 0 : -1;
  list.textContent = '';
  if (search.results.length === 0) {
    list.append(el('li', { class: 'none', role: 'option', 'aria-disabled': 'true' }, 'No match. Add it as a custom food.'));
  }
  search.results.forEach((food, i) => {
    const per = food.unit ? `${Math.round(food.kcal * food.unit.g / 100)} kcal / ${food.unit.name}` : `${food.kcal} kcal / 100 g`;
    list.append(el('li', {
      id: `opt-${i}`, role: 'option', 'aria-selected': String(i === search.active),
      class: i === search.active ? 'active' : '',
      onmousedown: (ev) => { ev.preventDefault(); chooseFood(food); },
    }, [el('span', {}, food.name), el('small', {}, `${per} · ${round1(food.p)} P`)]));
  });
  list.hidden = false;
  input.setAttribute('aria-expanded', 'true');
  syncActive();
}

function closeResults() {
  $('results').hidden = true;
  $('search').setAttribute('aria-expanded', 'false');
  $('search').removeAttribute('aria-activedescendant');
}

function syncActive() {
  const items = [...$('results').querySelectorAll('[id^="opt-"]')];
  items.forEach((li, i) => {
    li.classList.toggle('active', i === search.active);
    li.setAttribute('aria-selected', String(i === search.active));
  });
  if (search.active >= 0 && items[search.active]) {
    $('search').setAttribute('aria-activedescendant', items[search.active].id);
    items[search.active].scrollIntoView({ block: 'nearest' });
  }
}

function chooseFood(food) {
  search.selected = food;
  $('search').value = food.name;
  $('grams').value = String(food.unit ? food.unit.g : 100);
  closeResults();
  updatePreview();
  $('grams').focus();
  $('grams').select();
}

function readGrams() {
  const v = Number($('grams').value);
  return isNum(v) && v >= 1 && v <= 2000 ? v : null;
}

function updatePreview() {
  const food = search.selected;
  const grams = readGrams();
  $('unit-hint').textContent = food && food.unit && grams ? `≈ ${round1(grams / food.unit.g)} ${pluralise(food.unit.name)}` : '';
  if (!food) {
    $('add-preview').textContent = 'Pick a food to see its macros before logging.';
    return;
  }
  if (grams === null) {
    $('add-preview').textContent = 'Enter between 1 and 2000 grams.';
    return;
  }
  const n = nutrients(food, grams);
  $('add-preview').textContent = `${food.name}, ${Math.round(grams)} g: ${Math.round(n.kcal)} kcal · ${round1(n.p)} g protein · ${round1(n.c)} g carbs · ${round1(n.f)} g fat`;
}

function submitAdd(ev) {
  ev.preventDefault();
  const input = $('search');
  if (!search.selected || search.selected.name !== input.value) {
    const match = findFoods(input.value)[0];
    if (!match || !input.value.trim()) {
      input.setAttribute('aria-invalid', 'true');
      $('add-preview').textContent = 'Choose a food from the list first.';
      input.focus();
      return;
    }
    search.selected = match;
  }
  const grams = readGrams();
  if (grams === null) {
    $('grams').setAttribute('aria-invalid', 'true');
    updatePreview();
    $('grams').focus();
    return;
  }
  input.removeAttribute('aria-invalid');
  $('grams').removeAttribute('aria-invalid');
  const key = todayKey();
  const entry = { id: newId('e'), foodId: search.selected.id, grams: Math.round(grams), meal: $('meal').value };
  const name = search.selected.name;
  setState(withEntries(state, key, dayEntries(state, key).concat(entry)));
  showToast(`Logged ${name.toLowerCase()} to ${labelOf(entry.meal).toLowerCase()}`, () => {
    setState(withEntries(state, key, dayEntries(state, key).filter((e) => e.id !== entry.id)));
  });
  search.selected = null;
  input.value = '';
  updatePreview();
  input.focus();
}

function onSearchKey(ev) {
  const open = !$('results').hidden;
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    ev.preventDefault();
    if (!open) { openResults(); return; }
    const n = search.results.length;
    if (!n) return;
    search.active = (search.active + (ev.key === 'ArrowDown' ? 1 : -1) + n) % n;
    syncActive();
  } else if (ev.key === 'Enter' && open && search.active >= 0) {
    ev.preventDefault();
    chooseFood(search.results[search.active]);
  } else if (ev.key === 'Escape' && open) {
    ev.preventDefault();
    closeResults();
  }
}

/* ---------- Targets dialog ---------- */
function fillTargets() {
  const t = state.targets;
  $('t-weight').value = t.weight;
  $('t-pkg').value = t.pPerKg;
  $('t-c').value = t.c;
  $('t-f').value = t.f;
  $('t-kcal').value = t.kcal;
  updateTargetCheck();
}
function readTargets() {
  const num = (id) => Number($(id).value);
  const weight = num('t-weight'); const pPerKg = num('t-pkg');
  return { weight, pPerKg, p: Math.round(weight * pPerKg), c: num('t-c'), f: num('t-f'), kcal: num('t-kcal') };
}
function targetErrors(t) {
  const bad = [];
  if (!(t.weight >= 30 && t.weight <= 250)) bad.push('weight 30-250 kg');
  if (!(t.pPerKg >= 0.6 && t.pPerKg <= 3.5)) bad.push('protein 0.6-3.5 g/kg');
  if (!(t.c >= 0 && t.c <= 900)) bad.push('carbs 0-900 g');
  if (!(t.f >= 10 && t.f <= 300)) bad.push('fat 10-300 g');
  if (!(t.kcal >= 900 && t.kcal <= 6000)) bad.push('calories 900-6000');
  return bad;
}
function updateTargetCheck() {
  const t = readTargets();
  $('t-p').value = isNum(t.p) ? t.p : '';
  const sum = Math.round(t.p * 4 + t.c * 4 + t.f * 9);
  const diff = sum - t.kcal;
  $('t-check').textContent = isNum(sum)
    ? `Macros add up to ${sum.toLocaleString()} kcal (${diff >= 0 ? '+' : ''}${diff} vs your calorie target).`
    : '';
  return sum;
}
function saveTargets(ev) {
  ev.preventDefault();
  const t = readTargets();
  const bad = targetErrors(t);
  if (bad.length) {
    $('t-error').textContent = `Check: ${bad.join(', ')}.`;
    return;
  }
  $('t-error').textContent = '';
  setState({ ...state, targets: t });
  $('targets-dialog').close();
}

/* ---------- Custom food dialog ---------- */
function saveCustom(ev) {
  ev.preventDefault();
  const name = $('c-name').value.trim();
  const vals = ['c-kcal', 'c-p', 'c-c', 'c-f'].map((id) => Number($(id).value));
  const [kcal, p, c, f] = vals;
  const unitName = $('c-unit').value.trim();
  const unitG = Number($('c-unit-g').value);
  const errors = [];
  if (!name) errors.push('a name');
  if (allFoods(state).some((x) => x.name.toLowerCase() === name.toLowerCase())) errors.push('a name not already used');
  if (vals.some((v, i) => $(['c-kcal', 'c-p', 'c-c', 'c-f'][i]).value === '' || !isNum(v) || v < 0)) errors.push('all four numbers');
  if (kcal > 900) errors.push('calories at most 900 per 100 g');
  if (p + c + f > 100) errors.push('macros totalling at most 100 g');
  if (unitName && !(unitG >= 1 && unitG <= 1000)) errors.push('grams per unit (1-1000)');
  if (errors.length) {
    $('c-error').textContent = `Please give ${errors.join(', ')}.`;
    return;
  }
  const food = { id: newId('custom'), name, kcal, p, c, f, unit: unitName ? { name: unitName, g: unitG } : null, custom: true };
  const pantry = $('c-pantry').checked ? state.pantry.concat(food.id) : state.pantry;
  setState({ ...state, customFoods: state.customFoods.concat(food), pantry });
  $('custom-form').reset();
  $('c-error').textContent = '';
  $('custom-dialog').close();
  showToast(`Added ${name}`, null);
}

/* ---------- Toast, notice, export, reset ---------- */
function showToast(text, undo) {
  clearTimeout(toastTimer);
  lastDeleted = undo;
  $('toast-text').textContent = text;
  $('toast-undo').hidden = !undo;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; lastDeleted = null; }, TOAST_MS);
}
function showNotice(text) {
  $('notice').textContent = text;
  $('notice').hidden = !text;
}
function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: `brimplate-${todayKey()}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function resetDemo() {
  if (!window.confirm('Replace everything with the demo day? Your own logs and custom foods will be lost.')) return;
  showNotice('');
  setState(buildDemoState());
}

/* ---------- Wiring ---------- */
function init() {
  const loaded = loadState();
  state = loaded.state;
  showNotice(loaded.notice);
  buildRings();
  const mealSel = $('meal');
  MEALS.forEach((m) => mealSel.append(el('option', { value: m.key }, m.label)));
  mealSel.value = defaultMeal(dayEntries(state, todayKey()));

  const input = $('search');
  input.addEventListener('input', () => {
    search.selected = null;
    input.removeAttribute('aria-invalid');
    openResults();
    updatePreview();
  });
  input.addEventListener('focus', openResults);
  input.addEventListener('blur', () => setTimeout(closeResults, 120));
  input.addEventListener('keydown', onSearchKey);
  $('grams').addEventListener('input', () => { $('grams').removeAttribute('aria-invalid'); updatePreview(); });
  $('add-form').addEventListener('submit', submitAdd);

  $('open-targets').addEventListener('click', () => { fillTargets(); $('t-error').textContent = ''; $('targets-dialog').showModal(); });
  $('targets-form').addEventListener('input', updateTargetCheck);
  $('targets-form').addEventListener('submit', saveTargets);
  $('t-use-sum').addEventListener('click', () => { $('t-kcal').value = Math.round(updateTargetCheck() / 10) * 10; updateTargetCheck(); });
  $('t-cancel').addEventListener('click', () => $('targets-dialog').close());

  $('open-custom').addEventListener('click', () => { $('c-error').textContent = ''; $('custom-dialog').showModal(); $('c-name').focus(); });
  $('custom-form').addEventListener('submit', saveCustom);
  $('c-cancel').addEventListener('click', () => $('custom-dialog').close());

  $('pantry-all').addEventListener('click', () => setState({ ...state, pantry: allFoods(state).map((f) => f.id) }));
  $('pantry-none').addEventListener('click', () => setState({ ...state, pantry: [] }));
  $('export-btn').addEventListener('click', exportData);
  $('reset-btn').addEventListener('click', resetDemo);
  $('toast-undo').addEventListener('click', () => {
    const undo = lastDeleted;
    $('toast').hidden = true;
    clearTimeout(toastTimer);
    lastDeleted = null;
    if (undo) undo();
  });

  render();
}

document.addEventListener('DOMContentLoaded', init);
