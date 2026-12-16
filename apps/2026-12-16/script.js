'use strict';

/* ---------- Constants ---------- */
const STORE_KEY = 'servetide.v1';
const COOK_KEY = 'servetide.cook.v1';
const SERVE = 2160;            // index of the serving minute: the planner can look back 36 hours
const MIN_MS = 60000;
const OVEN_TOLERANCE = 10;     // degrees C that dishes may differ and still share the oven
const OVEN_CHANGE = 10;        // minutes the oven needs to reach another temperature
const PREHEAT = 15;
const OVEN_IDLE_OFF = 45;
const EXACT_LIMIT = 6;         // up to this many dishes every order is tried
const SEARCH_ROUNDS = 400;
const LIMITS = {dishes: 14, steps: 10, mins: 720, hold: 240, temp: [40, 300], cooks: 4, shelves: 4, rings: 6};
const PUSH_STEP = 5;
const PUSH_MAX = 240;
const REHEARSAL_SECONDS = 60;
const STATIONS = {hands: 'Hands', oven: 'Oven', hob: 'Hob', rest: 'Resting'};
const KITCHEN = {
  cooks: {label: 'Cooks', one: 'cook'},
  shelves: {label: 'Oven shelves', one: 'oven shelf'},
  rings: {label: 'Hob rings', one: 'hob ring'},
};

/* ---------- Menus ---------- */
const step = (name, station, mins, opts = {}) => ({name, station, mins, temp: opts.temp || 180, wait: !!opts.wait, hands: !!opts.hands});
const WAIT = {wait: true};
const STIR = {hands: true};
const DISHES = {
  'Roast chicken': {hold: 15, steps: [step('Season and truss', 'hands', 10, WAIT), step('Roast', 'oven', 80, {temp: 190}), step('Rest under foil', 'rest', 20)]},
  'Roast potatoes': {hold: 5, steps: [step('Peel and cut', 'hands', 15, WAIT), step('Parboil', 'hob', 10), step('Drain and rough up', 'hands', 5), step('Roast', 'oven', 50, {temp: 200})]},
  'Yorkshire puddings': {hold: 3, steps: [step('Whisk batter', 'hands', 8, WAIT), step('Bake', 'oven', 22, {temp: 210})]},
  'Honey carrots': {hold: 8, steps: [step('Peel and slice', 'hands', 10, WAIT), step('Simmer and glaze', 'hob', 18)]},
  'Spring greens': {hold: 4, steps: [step('Shred', 'hands', 5, WAIT), step('Steam', 'hob', 6)]},
  'Gravy': {hold: 15, steps: [step('Whisk and reduce', 'hob', 10, STIR)]},
  'Roast turkey': {hold: 30, steps: [step('Butter and season', 'hands', 20, WAIT), step('Roast', 'oven', 190, {temp: 180}), step('Rest under foil', 'rest', 40)]},
  'Stuffing': {hold: 10, steps: [step('Fry onions, mix', 'hob', 15, {hands: true, wait: true}), step('Bake', 'oven', 35, {temp: 190})]},
  'Pigs in blankets': {hold: 8, steps: [step('Wrap', 'hands', 12, WAIT), step('Bake', 'oven', 30, {temp: 200})]},
  'Brussels sprouts': {hold: 5, steps: [step('Trim and halve', 'hands', 10, WAIT), step('Pan-fry', 'hob', 12, STIR)]},
  'Bread sauce': {hold: 25, steps: [step('Infuse milk', 'hob', 20, WAIT), step('Stir in crumbs', 'hob', 8, STIR)]},
  'Chicken curry': {hold: 20, steps: [step('Chop onions, garlic, ginger', 'hands', 12, WAIT), step('Fry the base', 'hob', 12, STIR), step('Simmer', 'hob', 35)]},
  'Basmati rice': {hold: 8, steps: [step('Rinse and soak', 'rest', 20, WAIT), step('Boil', 'hob', 12), step('Steam off the heat', 'rest', 10)]},
  'Dal': {hold: 25, steps: [step('Simmer lentils', 'hob', 35, WAIT), step('Temper spices', 'hob', 5, STIR)]},
  'Naan': {hold: 4, steps: [step('Mix dough', 'hands', 10), step('Prove', 'rest', 60, WAIT), step('Roll out', 'hands', 8, WAIT), step('Bake', 'oven', 8, {temp: 240})]},
  'Raita': {hold: 60, steps: [step('Grate and mix', 'hands', 8)]},
  'Lasagne': {hold: 10, steps: [step('Ragu and white sauce', 'hob', 40, {hands: true, wait: true}), step('Layer', 'hands', 12, WAIT), step('Bake', 'oven', 45, {temp: 180}), step('Settle', 'rest', 10)]},
  'Garlic bread': {hold: 3, steps: [step('Butter', 'hands', 6, WAIT), step('Bake', 'oven', 12, {temp: 200})]},
  'Green salad': {hold: 15, steps: [step('Wash and dress', 'hands', 8)]},
  'Apple crumble': {hold: 30, steps: [step('Peel apples, rub topping', 'hands', 20, WAIT), step('Bake', 'oven', 40, {temp: 180})]},
};
const MENUS = {
  'Sunday roast': ['Roast chicken', 'Roast potatoes', 'Yorkshire puddings', 'Honey carrots', 'Spring greens', 'Gravy'],
  'Christmas dinner': ['Roast turkey', 'Roast potatoes', 'Stuffing', 'Pigs in blankets', 'Brussels sprouts', 'Honey carrots', 'Bread sauce', 'Gravy'],
  'Curry night': ['Chicken curry', 'Dal', 'Basmati rice', 'Naan', 'Raita'],
  'Lasagne supper': ['Lasagne', 'Garlic bread', 'Green salad', 'Apple crumble'],
  'Empty menu': [],
};

/* ---------- Small helpers ---------- */
const $ = (id) => document.getElementById(id);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
let idCount = 0;
const newId = () => `i${Date.now().toString(36)}${(idCount++).toString(36)}`;
const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
const timeFormat = new Intl.DateTimeFormat(undefined, {hour: 'numeric', minute: '2-digit'});
const clockText = (ms) => timeFormat.format(new Date(ms));
const duration = (mins) => {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return [h ? `${h} h` : '', m || !h ? `${m} min` : ''].filter(Boolean).join(' ');
};
const countdown = (ms) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const pad = (n) => String(n).padStart(2, '0');
  const h = Math.floor(total / 3600);
  return `${h ? `${h}:` : ''}${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
};

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  Object.entries(props).forEach(([key, value]) => {
    if (value === undefined || value === null || value === false) return;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (key === 'value' || key === 'checked') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  });
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

function seededRandom(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- Scheduler ---------- */
const dishName = (dish) => dish.name.trim() || 'Unnamed dish';
const stepName = (s) => s.name.trim() || STATIONS[s.station];
const usesHands = (s) => s.station === 'hands' || (s.hands && s.station === 'hob');

/** Splits a dish into runs of steps that must follow on directly. */
function blocksOf(dish) {
  const blocks = [];
  let current = [];
  dish.steps.forEach((s, i) => {
    current = [...current, s];
    if (s.wait || i === dish.steps.length - 1) {
      const mins = current.reduce((sum, x) => sum + x.mins, 0);
      let at = 0;
      blocks.push({mins, parts: current.map((x) => { const from = at; at += x.mins; return {step: x, from, to: at}; })});
      current = [];
    }
  });
  return blocks;
}

/** Minute-by-minute occupancy. Buffers are reused between attempts for speed. */
const grid = {
  hands: new Uint8Array(SERVE + 1),
  hob: new Uint8Array(SERVE + 1),
  oven: new Uint8Array(SERVE + 1),
  low: new Float32Array(SERVE + 1),
  high: new Float32Array(SERVE + 1),
};
function clearGrid() {
  grid.hands.fill(0); grid.hob.fill(0); grid.oven.fill(0);
  grid.low.fill(Infinity); grid.high.fill(-Infinity);
}
function occupy(s, from, to) {
  for (let m = Math.max(0, from); m < Math.min(SERVE, to); m++) {
    if (usesHands(s)) grid.hands[m]++;
    if (s.station === 'hob') grid.hob[m]++;
    if (s.station === 'oven') {
      grid.oven[m]++;
      grid.low[m] = Math.min(grid.low[m], s.temp);
      grid.high[m] = Math.max(grid.high[m], s.temp);
    }
  }
}

/** Latest minute this step may end to clear its earliest conflict, or -1 when it fits. */
function mustEndBy(s, from, to, kitchen) {
  const hands = usesHands(s);
  for (let m = from; m < to; m++) {
    if (hands && grid.hands[m] >= kitchen.cooks) return m;
    if (s.station === 'hob' && grid.hob[m] >= kitchen.rings) return m;
    if (s.station === 'oven' && grid.oven[m] >= kitchen.shelves) return m;
  }
  if (s.station !== 'oven') return -1;
  const last = Math.min(SERVE, to + OVEN_CHANGE);
  for (let m = Math.max(0, from - OVEN_CHANGE); m < last; m++) {
    if (!grid.oven[m]) continue;
    const spread = Math.max(grid.high[m], s.temp) - Math.min(grid.low[m], s.temp);
    if (spread > OVEN_TOLERANCE) return m - OVEN_CHANGE;
  }
  return -1;
}

/** Latest conflict-free start for a block that must end by `latest`. Jumps past conflicts. */
function latestFit(block, latest, kitchen) {
  let start = latest - block.mins;
  while (start >= 0) {
    let shift = 0;
    for (const part of block.parts) {
      const bound = mustEndBy(part.step, start + part.from, start + part.to, kitchen);
      if (bound !== -1) shift = Math.max(shift, start + part.to - bound);
    }
    if (!shift) return start;
    start -= shift;
  }
  return null;
}

/** Places dishes in one given order. Frozen steps (already started) keep their times. */
function placeInOrder(jobs, kitchen, frozen, floor) {
  clearGrid();
  const placed = [];
  const add = (job, s, from, to) => {
    occupy(s, from, to);
    placed.push({dish: job.dish, step: s, from, to});
  };
  jobs.forEach((job) => job.dish.steps.forEach((s) => {
    const fixed = frozen && frozen.get(s.id);
    if (fixed) add(job, s, fixed.from, fixed.to);
  }));
  let cooling = 0;
  let waiting = 0;
  let first = SERVE;
  let late = 0;
  for (const job of jobs) {
    let latest = SERVE;
    for (let b = job.blocks.length - 1; b >= 0; b--) {
      const block = job.blocks[b];
      const fixed = frozen && frozen.get(block.parts[0].step.id);
      let start;
      if (fixed) start = fixed.from;
      else {
        start = latestFit(block, latest, kitchen);
        if (start === null) return null;
        block.parts.forEach((p) => add(job, p.step, start + p.from, start + p.to));
        const earlier = b > 0 && frozen && frozen.get(job.blocks[b - 1].parts.at(-1).step.id);
        late = Math.max(late, floor - start, earlier ? earlier.to - start : 0);
      }
      if (b === job.blocks.length - 1) {
        const wait = SERVE - start - block.mins;
        waiting += wait;
        cooling += Math.max(0, wait - job.dish.hold);
      }
      latest = start;
      first = Math.min(first, start);
    }
  }
  return {placed, first, cooling, late: Math.max(0, late), cost: late * 1000 + cooling * 60 + (SERVE - first) + waiting * 0.2};
}

function* permutations(list) {
  if (list.length < 2) { yield list; return; }
  for (let i = 0; i < list.length; i++) {
    const rest = [...list.slice(0, i), ...list.slice(i + 1)];
    for (const tail of permutations(rest)) yield [list[i], ...tail];
  }
}

function solve(dishes, kitchen, {frozen = null, floor = 0} = {}) {
  const jobs = dishes.filter((d) => d.steps.length).map((dish) => ({dish, blocks: blocksOf(dish)}));
  if (!jobs.length) return {placed: [], first: SERVE, cooling: 0, late: 0, cost: 0};
  let best = null;
  const attempt = (order) => {
    const result = placeInOrder(order, kitchen, frozen, floor);
    const better = result && (!best || result.cost < best.cost);
    if (better) best = result;
    return better;
  };
  if (jobs.length <= EXACT_LIMIT) {
    for (const order of permutations(jobs)) attempt(order);
    return best;
  }
  // Bigger menus: start with the least patient dishes, then keep improving by moving one dish at a time.
  const random = seededRandom(7);
  const total = (job) => job.blocks.reduce((sum, b) => sum + b.mins, 0);
  let order = [...jobs].sort((a, b) => a.dish.hold - b.dish.hold);
  attempt(order);
  const byLength = [...jobs].sort((a, b) => total(b) - total(a));
  if (attempt(byLength)) order = byLength;
  for (let i = 0; i < SEARCH_ROUNDS; i++) {
    const from = Math.floor(random() * order.length);
    const rest = order.filter((_, k) => k !== from);
    const to = Math.floor(random() * order.length);
    const next = [...rest.slice(0, to), order[from], ...rest.slice(to)];
    if (attempt(next)) order = next;
  }
  return best;
}

/** What happens when every recipe simply counts back from dinner on its own. */
function naivePlan(dishes) {
  return dishes.flatMap((dish) => {
    let at = SERVE - dish.steps.reduce((sum, s) => sum + s.mins, 0);
    return dish.steps.map((s) => { const from = at; at += s.mins; return {dish, step: s, from, to: at}; });
  });
}

/** Station usage per minute, with overloaded minutes marked and counted as separate clashes. */
function usageOf(placed, kitchen) {
  clearGrid();
  placed.forEach((p) => occupy(p.step, p.from, p.to));
  const over = {
    hands: (m) => grid.hands[m] > kitchen.cooks,
    oven: (m) => grid.oven[m] > kitchen.shelves || (grid.oven[m] > 0 && grid.high[m] - grid.low[m] > OVEN_TOLERANCE),
    hob: (m) => grid.hob[m] > kitchen.rings,
  };
  const first = placed.reduce((min, p) => Math.min(min, p.from), SERVE);
  let clashes = 0;
  const stations = Object.keys(over).map((key) => {
    const runs = [];
    for (let m = Math.max(0, first); m < SERVE; m++) {
      const used = grid[key][m];
      const bad = over[key](m);
      const last = runs.at(-1);
      if (last && last.used === used && last.bad === bad) last.to = m + 1;
      else {
        if (bad && !(last && last.bad)) clashes++;
        runs.push({from: m, to: m + 1, used, bad});
      }
    }
    return {key, runs: runs.filter((r) => r.used)};
  });
  return {stations, clashes};
}

/** Oven settings over time, changing the dial as rarely as the dishes allow. */
function thermostat(placed) {
  const bakes = placed.filter((p) => p.step.station === 'oven');
  if (!bakes.length) return [];
  const edges = [...new Set(bakes.flatMap((p) => [p.from, p.to]))].sort((a, b) => a - b);
  const spans = [];
  let dial = null;
  edges.slice(0, -1).forEach((from, i) => {
    const to = edges[i + 1];
    const temps = bakes.filter((p) => p.from <= from && p.to >= to).map((p) => p.step.temp);
    if (!temps.length) return;
    if (dial === null || temps.some((t) => Math.abs(t - dial) > OVEN_TOLERANCE)) {
      dial = Math.round((Math.min(...temps) + Math.max(...temps)) / 10) * 5;
    }
    const last = spans.at(-1);
    if (last && last.temp === dial && last.to === from) last.to = to;
    else spans.push({from, to, temp: dial});
  });
  return spans;
}

function ovenEvents(spans) {
  return spans.flatMap((span, i) => {
    const prev = spans[i - 1];
    const idle = prev ? span.from - prev.to : Infinity;
    const id = `oven-${span.temp}-${i}`;
    if (idle > OVEN_IDLE_OFF) {
      const heat = {at: span.from - PREHEAT, id, kind: 'oven', station: 'oven', verb: 'Preheat oven to', temp: span.temp, rank: 0};
      return prev ? [{at: prev.to, id: `off-${i}`, kind: 'oven', station: 'oven', verb: 'Turn the oven off', rank: 1}, heat] : [heat];
    }
    if (prev.temp === span.temp) return [];
    return [{at: Math.max(prev.to, span.from - PREHEAT), id, kind: 'oven', station: 'oven', verb: 'Turn oven to', temp: span.temp, rank: 1}];
  });
}

/** Flattens a plan into the ordered list of things a cook has to do. */
function buildEvents(placed) {
  if (!placed.length) return [];
  const byStep = new Map(placed.map((p) => [p.step.id, p]));
  const jobs = placed.flatMap((p) => {
    const i = p.dish.steps.findIndex((s) => s.id === p.step.id);
    const prev = byStep.get(p.dish.steps[i - 1]?.id);
    const next = byStep.get(p.dish.steps[i + 1]?.id);
    const isHeat = (x) => x && (x.step.station === 'oven' || x.step.station === 'hob');
    const start = {
      at: p.from, id: `go-${p.step.id}`, kind: 'start', station: p.step.station, rank: 2,
      verb: stepName(p.step), dish: dishName(p.dish), mins: p.step.mins,
      temp: p.step.station === 'oven' ? p.step.temp : undefined,
      after: isHeat(prev) && prev.to === p.from ? `straight from the ${prev.step.station}` : '',
    };
    const leaves = isHeat(p) && !(next && next.from === p.to);
    if (!leaves) return [start];
    const verb = p.step.station === 'oven' ? 'Take out of the oven' : 'Take off the heat';
    return [start, {at: p.to, id: `out-${p.step.id}`, kind: 'out', station: p.step.station, verb, dish: dishName(p.dish), rank: 0}];
  });
  const serve = {at: SERVE, id: 'serve', kind: 'serve', station: 'serve', verb: 'Serve everything', rank: 9};
  return [...jobs, ...ovenEvents(thermostat(placed)), serve].sort((a, b) => a.at - b.at || a.rank - b.rank);
}

/** Reruns the plan with one more of each resource and keeps the most helpful change. */
function findBottleneck(dishes, kitchen, plan) {
  if (!plan || !plan.placed.length) return '';
  const trials = Object.keys(KITCHEN).map((key) => {
    const trial = solve(dishes, {...kitchen, [key]: kitchen[key] + 1});
    return {key, gain: trial ? trial.first - plan.first : 0, cooler: trial ? plan.cooling - trial.cooling : 0};
  }).filter((t) => t.cooler > 0 || (t.cooler === 0 && t.gain >= 3));
  const best = trials.sort((a, b) => b.cooler - a.cooler || b.gain - a.gain)[0];
  if (best) {
    const gains = [
      best.gain > 0 ? `start ${duration(best.gain)} later` : '',
      best.cooler > 0 ? `save ${duration(best.cooler)} of food going cold` : '',
    ].filter(Boolean).join(' and ');
    return `What would help most: one more ${KITCHEN[best.key].one} would let you ${gains}.`;
  }
  const longest = plan.placed.reduce((a, b) => (b.from < a.from ? b : a));
  return `No extra cook, shelf or ring would help much. ${dishName(longest.dish)} sets the pace.`;
}

/* ---------- State ---------- */
const withIds = (name) => ({
  id: newId(), name, hold: DISHES[name].hold,
  steps: DISHES[name].steps.map((s) => ({...s, id: newId()})),
});

/** Aims for half past six, or the next quarter hour that still leaves time to cook. */
function suggestServe(dishes, kitchen) {
  const plan = solve(dishes, kitchen);
  const need = (plan ? SERVE - plan.first : 0) + PREHEAT + 30;
  const target = new Date();
  target.setHours(18, 30, 0, 0);
  const soonest = Date.now() + need * MIN_MS;
  const quarter = 15 * MIN_MS;
  const at = target.getTime() >= soonest || target.getTime() <= Date.now() ? target : new Date(Math.ceil(soonest / quarter) * quarter);
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

function sampleState() {
  const dishes = MENUS['Sunday roast'].map(withIds);
  const kitchen = {cooks: 1, shelves: 2, rings: 2};
  return {menu: 'Sunday roast', unit: 'C', sound: false, kitchen, dishes, serve: suggestServe(dishes, kitchen)};
}

const whole = (value, lo, hi, fallback) => (Number.isFinite(Number(value)) && value !== '' && value !== null ? clamp(Math.round(Number(value)), lo, hi) : fallback);
const text = (value) => String(value ?? '').slice(0, 60);

/** Rebuilds saved data field by field so damaged storage can never break the app. */
function cleanState(raw) {
  const sample = sampleState();
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.dishes)) return sample;
  const cleanStep = (s) => ({
    id: newId(), name: text(s?.name), station: STATIONS[s?.station] ? s.station : 'hands',
    mins: whole(s?.mins, 1, LIMITS.mins, 10), temp: whole(s?.temp, ...LIMITS.temp, 180),
    wait: !!s?.wait, hands: !!s?.hands,
  });
  const keep = (id, fresh) => (typeof id === 'string' && id ? {...fresh, id} : fresh);
  return {
    menu: text(raw.menu) || 'My menu',
    unit: raw.unit === 'F' ? 'F' : 'C',
    sound: !!raw.sound,
    serve: /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.serve) ? raw.serve : sample.serve,
    kitchen: Object.fromEntries(Object.keys(KITCHEN).map((k) => [k, whole(raw.kitchen?.[k], 1, LIMITS[k], sample.kitchen[k])])),
    dishes: raw.dishes.slice(0, LIMITS.dishes).map((d) => keep(d?.id, {
      id: newId(), name: text(d?.name), hold: whole(d?.hold, 0, LIMITS.hold, 5),
      steps: (Array.isArray(d?.steps) ? d.steps : []).slice(0, LIMITS.steps).map((s) => keep(s?.id, cleanStep(s))),
    })),
  };
}

function readStore(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (error) {
    console.warn('Saved data could not be read, starting fresh.', error);
    return null;
  }
}
let warnedAboutStore = false;
function writeStore(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    if (!warnedAboutStore) toast('This browser is blocking storage, so your menu will not be saved.');
    warnedAboutStore = true;
    console.warn('Could not save.', error);
  }
}

let state = cleanState(readStore(STORE_KEY));
let view = 'plan';
let plan = null;
let naive = [];
let cook = null;       // {mode, serveMs, placed, done, now, paused, speed}
let events = [];
let openDishes = new Set();

function nextServeMs(serve) {
  const [hours, minutes] = serve.split(':').map(Number);
  const at = new Date();
  at.setHours(hours, minutes, 0, 0);
  if (at.getTime() <= Date.now()) at.setDate(at.getDate() + 1);
  return at.getTime();
}
const serveMs = () => (cook ? cook.serveMs : nextServeMs(state.serve));
const toMs = (minute) => serveMs() + (minute - SERVE) * MIN_MS;
const tempText = (c) => (state.unit === 'F' ? `${Math.round((c * 9 / 5 + 32) / 5) * 5}°F` : `${c}°C`);

/* ---------- Updates ---------- */
function commit(next, {editor = false} = {}) {
  state = next;
  writeStore(STORE_KEY, state);
  replan();
  if (editor) renderCards();
}
function replan() {
  if (!cook) {
    plan = solve(state.dishes, state.kitchen);
    naive = naivePlan(state.dishes);
  }
  renderAll();
}
let typingTimer = 0;
function commitSoon(next) {
  state = next;
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => commit(state), 150);
}
const editDish = (id, patch) => ({...state, dishes: state.dishes.map((d) => (d.id === id ? {...d, ...patch} : d))});
const editStep = (dishId, stepId, patch) => {
  const dish = state.dishes.find((d) => d.id === dishId);
  return editDish(dishId, {steps: dish.steps.map((s) => (s.id === stepId ? {...s, ...patch} : s))});
};

/* ---------- Rendering: plan ---------- */
const currentPlaced = () => {
  if (cook) return cook.placed;
  return view === 'naive' ? naive : (plan ? plan.placed : []);
};

function renderAll() {
  const planned = cook ? cook.placed : (plan ? plan.placed : []);
  events = buildEvents(planned);
  renderSettings();
  renderHeadline(planned);
  renderTimeline();
  renderSheet();
  renderCook();
}

function renderSettings() {
  $('serve').value = cook ? new Date(cook.serveMs - new Date(cook.serveMs).getTimezoneOffset() * MIN_MS).toISOString().slice(11, 16) : state.serve;
  $('serve').disabled = !!cook;
  $('unit').textContent = state.unit === 'C' ? 'Show °F' : 'Show °C';
  document.querySelectorAll('.stepper').forEach((box) => {
    const key = box.dataset.key;
    const n = state.kitchen[key];
    if (!box.children.length) {
      const bump = (by) => commit({...state, kitchen: {...state.kitchen, [key]: clamp(state.kitchen[key] + by, 1, LIMITS[key])}});
      box.append(
        h('span', {class: 'stepper-label'}, KITCHEN[key].label),
        h('button', {type: 'button', 'aria-label': `Fewer: ${KITCHEN[key].label}`, onclick: () => bump(-1)}, '−'),
        h('output', {}),
        h('button', {type: 'button', 'aria-label': `More: ${KITCHEN[key].label}`, onclick: () => bump(1)}, '+'),
      );
    }
    const [less, more] = box.querySelectorAll('button');
    box.querySelector('output').textContent = n;
    less.disabled = !!cook || n <= 1;
    more.disabled = !!cook || n >= LIMITS[key];
  });
}

function coolingNotes(placed) {
  return state.dishes.flatMap((dish) => {
    const mine = placed.filter((p) => p.dish.id === dish.id);
    if (!mine.length) return [];
    const wait = SERVE - Math.max(...mine.map((p) => p.to));
    return wait > dish.hold
      ? [`${dishName(dish)} will be ready ${duration(wait)} early but only keeps for ${duration(dish.hold)}. Plan to keep it warm.`]
      : [];
  });
}

function renderHeadline(placed) {
  const notes = $('notes');
  notes.replaceChildren();
  const ready = placed.length > 0;
  $('start').disabled = !ready;
  $('rehearse').disabled = !ready;
  $('go').hidden = !!cook;
  if (!ready) {
    const broken = !plan && state.dishes.length;
    $('headline').textContent = broken ? 'This menu needs more than 36 hours.' : 'What are you cooking?';
    $('subline').textContent = broken ? 'Shorten a step or remove a dish to get a plan.' : 'Load a menu or add your first dish below, and the plan appears here.';
    $('bottleneck').textContent = '';
    return;
  }
  const startMs = toMs(events[0].at);
  const dinner = clockText(serveMs());
  const late = !cook && startMs < Date.now();
  if (cook) {
    $('headline').textContent = `Dinner lands at ${dinner}.`;
    $('subline').textContent = cook.mode === 'live' ? 'Jobs that have started stay put if you push dinner back.' : 'This is a rehearsal on a sped-up clock. Nothing is saved.';
  } else if (late) {
    const quarter = 5 * MIN_MS;
    const soonest = new Date(Math.ceil((Date.now() + (SERVE - events[0].at + 2) * MIN_MS) / quarter) * quarter);
    const value = `${String(soonest.getHours()).padStart(2, '0')}:${String(soonest.getMinutes()).padStart(2, '0')}`;
    $('headline').textContent = `Too late for ${dinner}.`;
    $('subline').textContent = `You would have had to start at ${clockText(startMs)}.`;
    notes.append(h('li', {}, 'The earliest this menu can be ready is ', h('button', {type: 'button', onclick: () => commit({...state, serve: value})}, `Serve at ${clockText(soonest)}`)));
  } else {
    $('headline').textContent = `Start at ${clockText(startMs)}.`;
    $('subline').textContent = `${plural(state.dishes.filter((d) => d.steps.length).length, 'dish', 'dishes')}, one finish: ${dinner}. That is ${duration(SERVE - events[0].at)} from first job to table.`;
  }
  coolingNotes(placed).forEach((note) => notes.append(h('li', {}, note)));
  $('bottleneck').textContent = cook ? '' : findBottleneck(state.dishes, state.kitchen, plan);
}

/* ---------- Rendering: timeline ---------- */
const bars = new Map();
let range = {from: SERVE - 60, to: SERVE};
const pct = (minute) => `${((minute - range.from) / (range.to - range.from)) * 100}%`;
const width = (mins) => `${(mins / (range.to - range.from)) * 100}%`;

function renderTimeline() {
  const placed = currentPlaced();
  const everything = cook ? placed : [...naive, ...(plan ? plan.placed : [])];
  const firstEvent = events.length ? events[0].at : SERVE - 60;
  const from = Math.min(firstEvent, ...everything.map((p) => p.from));
  const span = SERVE - from;
  range = {from: from - Math.max(3, span * 0.01), to: SERVE + Math.max(2, span * 0.012)};
  $('viewNaive').setAttribute('aria-pressed', String(view === 'naive' && !cook));
  $('viewPlan').setAttribute('aria-pressed', String(view === 'plan' || !!cook));
  $('viewNaive').disabled = !!cook;
  renderAxis(span);
  renderLanes(placed);
  renderStrips(placed);
  const before = usageOf(naive, state.kitchen).clashes;
  $('clash').textContent = !everything.length ? '' : (view === 'naive' && !cook
    ? (before ? `${plural(before, 'clash', 'clashes')}, hatched below` : 'These recipes happen not to clash.')
    : (before ? `${plural(before, 'clash', 'clashes')} untangled` : 'No clashes'));
}

function renderAxis(span) {
  const every = [15, 30, 60, 120, 240, 480].find((n) => span / n <= 9) || 720;
  const ticks = [];
  const lines = [];
  const base = new Date(toMs(SERVE));
  const offset = (base.getHours() * 60 + base.getMinutes()) % every;
  for (let m = SERVE - offset; m >= range.from; m -= every) {
    if ((SERVE - m) / span < 0.07) continue;
    ticks.push(h('span', {style: `left:${pct(m)}`}, clockText(toMs(m))));
    lines.push(h('i', {style: `left:${pct(m)}`}));
  }
  ticks.push(h('span', {class: 'serve-tick', style: `left:${pct(SERVE)}`}, clockText(toMs(SERVE))));
  lines.push(h('i', {class: 'serve-line', style: `left:${pct(SERVE)}`}));
  $('ticks').replaceChildren(...ticks);
  $('grid').replaceChildren(...lines);
}

/** Bars are kept between renders so a new plan slides into place. */
function renderLanes(placed) {
  const lanes = $('lanes');
  const seen = new Set();
  const rows = state.dishes.map((dish) => {
    const key = `lane-${dish.id}`;
    const row = bars.get(key) || h('div', {class: 'lane'}, h('div', {class: 'lane-name'}), h('div', {class: 'track'}));
    bars.set(key, row);
    seen.add(key);
    row.firstChild.textContent = dishName(dish);
    placed.filter((p) => p.dish.id === dish.id).forEach((p) => {
      const bar = bars.get(p.step.id) || h('button', {type: 'button', onclick: () => jumpToStep(dish.id, p.step.id)}, h('span', {}));
      bars.set(p.step.id, bar);
      seen.add(p.step.id);
      const stationText = STATIONS[p.step.station] + (p.step.station === 'oven' ? ` ${tempText(p.step.temp)}` : '');
      const label = `${dishName(dish)}: ${stepName(p.step)}, ${clockText(toMs(p.from))} to ${clockText(toMs(p.to))}, ${stationText}`;
      bar.className = `block ${p.step.station}${usesHands(p.step) && p.step.station === 'hob' ? ' tended' : ''}`;
      bar.style.left = pct(p.from);
      bar.style.width = width(p.to - p.from);
      bar.title = label;
      bar.setAttribute('aria-label', label);
      bar.firstChild.textContent = stepName(p.step);
      if (bar.parentNode !== row.lastChild) row.lastChild.append(bar);
    });
    return row;
  });
  [...bars.keys()].filter((key) => !seen.has(key)).forEach((key) => { bars.get(key).remove(); bars.delete(key); });
  const same = rows.length === lanes.children.length && rows.every((row, i) => lanes.children[i] === row);
  if (!same) lanes.replaceChildren(...rows);
}

function renderStrips(placed) {
  if (!placed.length) { $('strips').replaceChildren(); return; }
  const caps = {hands: state.kitchen.cooks, oven: state.kitchen.shelves, hob: state.kitchen.rings};
  const spans = view === 'naive' && !cook ? [] : thermostat(placed);
  $('strips').replaceChildren(...usageOf(placed, state.kitchen).stations.map(({key, runs}) => {
    const peak = Math.max(caps[key], ...runs.map((r) => r.used));
    const marks = runs.map((r) => h('i', {
      class: `load ${key}${r.bad ? ' bad' : ''}`,
      style: `left:${pct(r.from)};width:${width(r.to - r.from)};height:${(r.used / peak) * 100}%`,
    }));
    const dials = key !== 'oven' ? [] : spans.map((s) => h('b', {style: `left:${pct(s.from)};width:${width(s.to - s.from)}`}, h('span', {}, tempText(s.temp))));
    const names = {hands: plural(caps.hands, 'cook'), oven: plural(caps.oven, 'shelf', 'shelves'), hob: plural(caps.hob, 'ring')};
    return h('div', {class: `lane strip ${key === 'oven' && dials.length ? 'has-dial' : ''}`},
      h('div', {class: 'lane-name'}, STATIONS[key], h('small', {}, names[key])),
      h('div', {class: 'track'}, h('div', {class: 'loads'}, marks, h('u', {style: `bottom:${(caps[key] / peak) * 100}%`})), dials));
  }));
}

/* ---------- Rendering: run sheet ---------- */
const eventTitle = (e) => (e.kind === 'oven' && e.temp ? `${e.verb} ${tempText(e.temp)}` : e.verb);
const eventDetail = (e) => [e.dish, e.mins ? duration(e.mins) : '', e.kind === 'start' && e.station === 'hob' ? 'hob' : '', e.kind === 'start' && e.station === 'oven' ? `oven at ${tempText(e.temp)}` : '', e.after]
  .filter(Boolean).join(', ');

function renderSheet() {
  $('ticketSub').textContent = events.length ? `${state.menu}, ${clockText(serveMs())}` : '';
  $('copy').disabled = $('print').disabled = !events.length;
  if (!events.length) {
    $('sheet').replaceChildren(h('li', {class: 'blank'}, 'Your jobs will print here, in order.'));
    return;
  }
  let lastTime = '';
  $('sheet').replaceChildren(...events.map((e) => {
    const time = clockText(toMs(e.at));
    const shown = time === lastTime ? '' : time;
    lastTime = time;
    const body = [h('time', {}, shown), h('span', {class: 'job'}, h('strong', {}, eventTitle(e)), eventDetail(e) ? h('span', {}, eventDetail(e)) : null)];
    if (!cook) return h('li', {class: `row ${e.station}`}, body);
    return h('li', {class: `row ${e.station}`, 'data-id': e.id}, h('label', {}, h('input', {
      type: 'checkbox', checked: !!cook.done[e.id], 'aria-label': `Done: ${time}, ${eventTitle(e)} ${e.dish || ''}`,
      onchange: (ev) => { cook = {...cook, done: {...cook.done, [e.id]: ev.target.checked}}; saveCook(); markSheet(); },
    }), body));
  }));
}

function markSheet() {
  if (!cook) return;
  const now = cookMinute();
  let current = null;
  [...$('sheet').children].forEach((row, i) => {
    const past = events[i].at <= now;
    row.classList.toggle('past', past && !!cook.done[events[i].id]);
    row.classList.toggle('due', past && !cook.done[events[i].id]);
    if (past) current = row;
  });
  if (current && current !== markSheet.last && document.activeElement?.closest('#sheet') === null) {
    $('sheet').scrollTop = current.offsetTop - $('sheet').clientHeight / 3;
  }
  markSheet.last = current;
}

function sheetText() {
  const lines = events.map((e) => `${clockText(toMs(e.at)).padEnd(9)} ${eventTitle(e)}${eventDetail(e) ? ` (${eventDetail(e)})` : ''}`);
  return [`${state.menu}, dinner at ${clockText(serveMs())}`, '', ...lines].join('\n');
}

/* ---------- Cook mode ---------- */
const cookNow = () => (cook.mode === 'live' ? Date.now() : cook.now);
const cookMinute = () => SERVE + (cookNow() - cook.serveMs) / MIN_MS;
const saveCook = () => writeStore(COOK_KEY, cook && cook.mode === 'live'
  ? {serveMs: cook.serveMs, done: cook.done, times: cook.placed.map((p) => [p.step.id, p.from, p.to])} : null);

let ticker = 0;
let lastFrame = 0;
let lastMinute = -Infinity;

function beginCook(next) {
  cook = {done: {}, paused: false, ...next};
  view = 'plan';
  lastFrame = performance.now();
  lastMinute = cookMinute();
  markSheet.last = null;
  clearInterval(ticker);
  ticker = setInterval(tick, cook.mode === 'live' ? 250 : 60);
  saveCook();
  renderCards();
  replan();
}
function startCook(mode) {
  clearTimeout(typingTimer);
  commit(state);
  if (!plan || !plan.placed.length) return;
  const at = nextServeMs(state.serve);
  const firstMs = at + (events[0].at - SERVE) * MIN_MS;
  if (mode === 'live' && firstMs < Date.now() - MIN_MS) {
    toast('That start time has passed. Pick a later dinner time first.');
    return;
  }
  const lead = SERVE - events[0].at + 2;
  if (state.sound) chime();
  beginCook({mode, serveMs: at, placed: plan.placed, now: at - lead * MIN_MS, speed: (lead * 60) / REHEARSAL_SECONDS});
  $('push').focus({preventScroll: true});
  $('cookbar').scrollIntoView({block: 'nearest'});
}
function stopCook() {
  clearInterval(ticker);
  cook = null;
  writeStore(COOK_KEY, null);
  renderCards();
  replan();
  $('start').focus({preventScroll: true});
}
function restoreCook() {
  const saved = readStore(COOK_KEY);
  if (!saved || !Number.isFinite(saved.serveMs) || !Array.isArray(saved.times) || Date.now() > saved.serveMs + 60 * MIN_MS) return false;
  const times = new Map(saved.times.map(([id, from, to]) => [id, {from, to}]));
  const placed = state.dishes.flatMap((dish) => dish.steps.flatMap((s) => {
    const t = times.get(s.id);
    return t && Number.isFinite(t.from) && Number.isFinite(t.to) ? [{dish, step: s, from: t.from, to: t.to}] : [];
  }));
  if (!placed.length || placed.length !== times.size) return false;
  beginCook({mode: 'live', serveMs: saved.serveMs, placed, done: saved.done && typeof saved.done === 'object' ? saved.done : {}});
  return true;
}

function tick() {
  if (!cook) return;
  const frame = performance.now();
  if (cook.mode === 'rehearse' && !cook.paused) {
    cook = {...cook, now: Math.min(cook.serveMs, cook.now + (frame - lastFrame) * cook.speed)};
  }
  lastFrame = frame;
  const minute = cookMinute();
  if (events.some((e) => e.at > lastMinute && e.at <= minute)) {
    if (state.sound) chime();
    if (cook.mode === 'rehearse') {
      const passed = events.filter((e) => e.at <= minute).map((e) => [e.id, true]);
      cook = {...cook, done: Object.fromEntries(passed)};
      renderSheet();
    }
  }
  lastMinute = minute;
  renderCook();
}

function renderCook() {
  $('cookbar').hidden = !cook;
  $('nowline').hidden = !cook;
  $('locked').hidden = !cook;
  document.body.classList.toggle('cooking', !!cook);
  $('sound').textContent = state.sound ? 'Chimes on' : 'Chimes off';
  $('sound').setAttribute('aria-pressed', String(state.sound));
  if (!cook) return;
  const now = cookMinute();
  const next = events.find((e) => e.at > now);
  const served = now >= SERVE;
  $('nowline').style.left = pct(clamp(now, range.from, SERVE));
  const scroller = $('scroller');
  if (scroller.scrollWidth > scroller.clientWidth && !scroller.matches(':hover, :focus')) {
    scroller.scrollLeft = $('nowline').offsetLeft - scroller.clientWidth / 3;
  }
  $('pause').hidden = cook.mode === 'live' || served;
  $('push').hidden = served;
  $('pause').textContent = cook.paused ? 'Resume' : 'Pause';
  $('clockLabel').textContent = `${cook.mode === 'live' ? 'Now' : 'Rehearsal clock'}: ${clockText(cookNow())}`;
  if (served) {
    $('nextLabel').textContent = 'All done';
    $('nextCount').textContent = 'Dinner is served';
    $('nextWhat').textContent = 'Every dish is ready. Sit down.';
  } else {
    const group = events.filter((e) => e.at === next.at);
    $('nextLabel').textContent = `Next, at ${clockText(toMs(next.at))}`;
    $('nextCount').textContent = countdown((next.at - now) * MIN_MS);
    $('nextWhat').textContent = group.map((e) => `${eventTitle(e)}${e.dish ? `: ${e.dish}` : ''}`).join('. ');
  }
  const running = cook.placed.filter((p) => p.from <= now && p.to > now).sort((a, b) => a.to - b.to);
  const items = running.map((p) => h('li', {class: p.step.station}, h('span', {}, `${dishName(p.dish)}: ${stepName(p.step)}`), h('b', {}, countdown((p.to - now) * MIN_MS))));
  $('timers').replaceChildren(...(items.length ? items : [h('li', {class: 'idle'}, served ? 'No timers running' : 'Nothing on the go')]));
  markSheet();
}

/** Moves dinner back. Blocks already under way stay put; everything else is solved again. */
function pushDinner() {
  const now = cookMinute();
  const started = new Set(cook.placed.filter((p) => p.from <= now).map((p) => p.step.id));
  const frozenIds = new Set(state.dishes.flatMap((dish) => blocksOf(dish)
    .filter((b) => started.has(b.parts[0].step.id)).flatMap((b) => b.parts.map((p) => p.step.id))));
  for (let by = PUSH_STEP; by <= PUSH_MAX; by += PUSH_STEP) {
    const frozen = new Map(cook.placed.filter((p) => frozenIds.has(p.step.id)).map((p) => [p.step.id, {from: p.from - by, to: p.to - by}]));
    const next = solve(state.dishes, state.kitchen, {frozen, floor: Math.ceil(now) - by});
    if (next && next.late <= 0) {
      const total = new Set(cook.placed.map((p) => p.step.id)).size;
      cook = {...cook, serveMs: cook.serveMs + by * MIN_MS, placed: next.placed};
      lastMinute = cookMinute();
      saveCook();
      replan();
      const kept = frozenIds.size;
      toast(`Dinner is now at ${clockText(cook.serveMs)}. ${kept ? `${plural(kept, 'step')} already under way stayed put, ` : ''}${plural(total - kept, 'step')} replanned.`);
      return;
    }
  }
  toast('There is no way to fit the remaining steps. Stop and edit the menu instead.');
}

let audio = null;
function chime() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  audio = audio || new Context();
  audio.resume().catch((error) => console.warn('Chime blocked by the browser.', error));
  [880, 1174.7].forEach((freq, i) => {
    const at = audio.currentTime + i * 0.16;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.22, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
    osc.connect(gain).connect(audio.destination);
    osc.start(at);
    osc.stop(at + 0.55);
  });
}

/* ---------- Rendering: menu editor ---------- */
function numberField(label, suffix, value, [lo, hi], apply, extra = {}) {
  const input = h('input', {type: 'number', inputmode: 'numeric', min: lo, max: hi, value, 'aria-label': `${label} (${suffix})`, ...extra});
  input.addEventListener('input', () => {
    const n = Number(input.value);
    if (input.value !== '' && n >= lo && n <= hi) apply(Math.round(n));
  });
  input.addEventListener('change', () => {
    const n = whole(input.value, lo, hi, value);
    input.value = n;
    apply(n);
  });
  return h('label', {class: 'num'}, input, h('span', {'aria-hidden': 'true'}, suffix));
}

function tempField(dish, s) {
  const toShown = (c) => (state.unit === 'F' ? Math.round(c * 9 / 5 + 32) : c);
  const toC = (n) => (state.unit === 'F' ? Math.round((n - 32) * 5 / 9) : n);
  return numberField('Oven temperature', `°${state.unit}`, toShown(s.temp), LIMITS.temp.map(toShown), (n) => commitSoon(editStep(dish.id, s.id, {temp: toC(n)})));
}

function checkField(label, checked, apply) {
  return h('label', {class: 'check'}, h('input', {type: 'checkbox', checked, onchange: (e) => apply(e.target.checked)}), label);
}

function stepRow(dish, s, i) {
  const last = i === dish.steps.length - 1;
  const restructure = (steps) => commit(editDish(dish.id, {steps}), {editor: true});
  const moveUp = () => {
    const steps = dish.steps.map((x, k) => (k === i - 1 ? dish.steps[i] : k === i ? dish.steps[i - 1] : x));
    restructure(steps);
    document.querySelector(`[data-step="${s.id}"] .step-name`)?.focus();
  };
  const remove = () => {
    const before = state;
    restructure(dish.steps.filter((x) => x.id !== s.id));
    toast(`Removed "${stepName(s)}".`, () => commit(before, {editor: true}));
  };
  return h('li', {class: `step ${s.station}`, 'data-step': s.id},
    h('div', {class: 'step-top'},
      h('select', {'aria-label': 'Where it happens', onchange: (e) => commit(editStep(dish.id, s.id, {station: e.target.value}), {editor: true})},
        Object.entries(STATIONS).map(([key, label]) => h('option', {value: key, selected: key === s.station}, label))),
      h('input', {type: 'text', class: 'step-name', maxlength: 60, value: s.name, placeholder: 'What to do', 'aria-label': 'Step name', oninput: (e) => commitSoon(editStep(dish.id, s.id, {name: e.target.value}))}),
      i > 0 ? h('button', {type: 'button', class: 'icon', 'aria-label': `Move ${stepName(s)} earlier`, title: 'Move earlier', onclick: moveUp}, '↑') : null,
      h('button', {type: 'button', class: 'icon', 'aria-label': `Remove ${stepName(s)}`, title: 'Remove step', onclick: remove}, '×')),
    h('div', {class: 'step-bottom'},
      numberField('Minutes', 'min', s.mins, [1, LIMITS.mins], (n) => commitSoon(editStep(dish.id, s.id, {mins: n}))),
      s.station === 'oven' ? tempField(dish, s) : null,
      s.station === 'hob' ? checkField('Needs stirring', s.hands, (v) => commit(editStep(dish.id, s.id, {hands: v}))) : null,
      last ? null : checkField('Can wait afterwards', s.wait, (v) => commit(editStep(dish.id, s.id, {wait: v})))));
}

function dishCard(dish) {
  const total = dish.steps.reduce((sum, s) => sum + s.mins, 0);
  const remove = () => {
    const before = state;
    commit({...state, dishes: state.dishes.filter((d) => d.id !== dish.id)}, {editor: true});
    $('addDish').focus({preventScroll: true});
    toast(`Removed ${dishName(dish)}.`, () => commit(before, {editor: true}));
  };
  const addStep = () => {
    const fresh = {...step('', 'hands', 10), id: newId()};
    commit(editDish(dish.id, {steps: [...state.dishes.find((d) => d.id === dish.id).steps, fresh]}), {editor: true});
    document.querySelector(`[data-step="${fresh.id}"] .step-name`)?.focus();
  };
  const heading = h('span', {class: 'card-name'}, dishName(dish));
  return h('details', {class: 'card', 'data-dish': dish.id, open: openDishes.has(dish.id), ontoggle: (e) => {
    openDishes = new Set(e.target.open ? [...openDishes, dish.id] : [...openDishes].filter((id) => id !== dish.id));
  }},
  h('summary', {},
    heading,
    h('span', {class: 'card-time'}, total ? duration(total) : 'No steps'),
    h('span', {class: 'mini', 'aria-hidden': 'true'}, dish.steps.map((s) => h('i', {class: s.station, style: `flex-grow:${s.mins}`})))),
  h('div', {class: 'card-body'},
    h('div', {class: 'card-fields'},
      h('label', {class: 'grow'}, 'Dish', h('input', {type: 'text', maxlength: 60, value: dish.name, placeholder: 'Unnamed dish', oninput: (e) => { heading.textContent = e.target.value.trim() || 'Unnamed dish'; commitSoon(editDish(dish.id, {name: e.target.value})); }})),
      h('div', {class: 'hold'}, h('span', {}, 'Stays good for'), numberField('Stays good for', 'min', dish.hold, [0, LIMITS.hold], (n) => commitSoon(editDish(dish.id, {hold: n}))))),
    h('ol', {class: 'steps'}, dish.steps.map((s, i) => stepRow(dish, s, i))),
    h('div', {class: 'card-actions'},
      h('button', {type: 'button', onclick: addStep, disabled: dish.steps.length >= LIMITS.steps}, 'Add a step'),
      h('button', {type: 'button', class: 'plain', onclick: remove}, 'Remove dish'))));
}

function renderCards() {
  $('menu').classList.toggle('is-locked', !!cook);
  $('cards').inert = !!cook;
  $('loadMenu').disabled = !!cook;
  $('addDish').disabled = !!cook || state.dishes.length >= LIMITS.dishes;
  $('cards').replaceChildren(...state.dishes.map(dishCard));
  if (!state.dishes.length) {
    $('cards').append(h('div', {class: 'empty'},
      h('p', {}, 'Nothing on the menu yet. Start from one of these, or add a dish above.'),
      h('button', {type: 'button', onclick: () => loadMenu('Sunday roast')}, 'Sunday roast'),
      h('button', {type: 'button', onclick: () => loadMenu('Curry night')}, 'Curry night')));
  }
}

function jumpToStep(dishId, stepId) {
  if (cook) return;
  const card = document.querySelector(`[data-dish="${dishId}"]`);
  if (!card) return;
  card.open = true;
  const row = card.querySelector(`[data-step="${stepId}"]`);
  row?.querySelector('.step-name').focus({preventScroll: true});
  row?.scrollIntoView({block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
}

function loadMenu(name) {
  const before = state;
  const dishes = MENUS[name].map(withIds);
  openDishes = new Set();
  commit({...state, menu: name === 'Empty menu' ? 'My menu' : name, dishes}, {editor: true});
  toast(name === 'Empty menu' ? 'Menu cleared.' : `Loaded ${name}.`, () => commit(before, {editor: true}));
}
function addDish(name) {
  const dish = DISHES[name] ? withIds(name) : {id: newId(), name: '', hold: 5, steps: [{...step('Prepare', 'hands', 10, WAIT), id: newId()}, {...step('Cook', 'hob', 15), id: newId()}]};
  openDishes = new Set([...openDishes, dish.id]);
  commit({...state, dishes: [...state.dishes, dish]}, {editor: true});
  const card = document.querySelector(`[data-dish="${dish.id}"]`);
  card.querySelector('.card-fields input').focus({preventScroll: true});
  card.scrollIntoView({block: 'nearest'});
}

/* ---------- Toast ---------- */
let toastTimer = 0;
let undoAction = null;
function toast(message, undo = null) {
  clearTimeout(toastTimer);
  undoAction = undo;
  $('toastText').textContent = message;
  $('toastUndo').hidden = !undo;
  $('toast').classList.add('show');
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), undo ? 8000 : 5000);
}

/* ---------- Wiring ---------- */
async function copySheet() {
  try {
    await navigator.clipboard.writeText(sheetText());
    toast('Run sheet copied.');
  } catch (error) {
    console.warn('Clipboard unavailable.', error);
    const area = h('textarea', {class: 'offscreen', value: sheetText()});
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    toast(ok ? 'Run sheet copied.' : 'Copying is blocked here. Use Print instead.');
  }
}

function setView(next) {
  view = next;
  renderTimeline();
  // On narrow screens the clashes pile up at the serving end, so bring that into view.
  $('scroller').scrollLeft = next === 'naive' ? $('scroller').scrollWidth : 0;
}

function wire() {
  $('loadMenu').append(h('option', {value: ''}, 'Choose'), ...Object.keys(MENUS).map((n) => h('option', {value: n}, n)));
  $('addDish').append(h('option', {value: ''}, 'Choose'), h('option', {value: 'new'}, 'Blank dish'), ...Object.keys(DISHES).sort().map((n) => h('option', {value: n}, n)));
  $('loadMenu').addEventListener('change', (e) => { const name = e.target.value; e.target.value = ''; if (MENUS[name]) loadMenu(name); });
  $('addDish').addEventListener('change', (e) => { const name = e.target.value; e.target.value = ''; if (name) addDish(name); });
  $('serve').addEventListener('change', (e) => { if (e.target.value) commit({...state, serve: e.target.value.slice(0, 5)}); else renderSettings(); });
  $('unit').addEventListener('click', () => { state = {...state, unit: state.unit === 'C' ? 'F' : 'C'}; commit(state, {editor: true}); });
  $('viewNaive').addEventListener('click', () => setView('naive'));
  $('viewPlan').addEventListener('click', () => setView('plan'));
  $('start').addEventListener('click', () => startCook('live'));
  $('rehearse').addEventListener('click', () => startCook('rehearse'));
  $('stop').addEventListener('click', stopCook);
  $('push').addEventListener('click', pushDinner);
  $('pause').addEventListener('click', () => { cook = {...cook, paused: !cook.paused}; renderCook(); });
  $('sound').addEventListener('click', () => {
    state = {...state, sound: !state.sound};
    writeStore(STORE_KEY, state);
    if (state.sound) chime();
    renderCook();
  });
  $('copy').addEventListener('click', copySheet);
  $('print').addEventListener('click', () => window.print());
  $('toastUndo').addEventListener('click', () => {
    const undo = undoAction;
    $('toast').classList.remove('show');
    undoAction = null;
    if (undo && !cook) undo();
    else if (undo) toast('Stop cooking first, then edit the menu.');
  });
  // Keeps "start at" honest when the page is left open past the start time.
  setInterval(() => { if (!cook && !document.hidden) { renderHeadline(plan ? plan.placed : []); } }, 30000);
}

wire();
if (!restoreCook()) {
  renderCards();
  replan();
}
