'use strict';

/* ---------- constants ---------- */

const STORE_KEY = 'gramfold:v1';
const MAX_LINES = 400;
const ML = { tsp: 4.92892, tbsp: 14.7868, cup: 236.588, floz: 29.5735, ml: 1, l: 1000 };
const G = { g: 1, kg: 1000, oz: 28.3495, lb: 453.592, stick: 113.4 };
const EGG_G = 50;
const CUP_FRACS = [0, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4];
const NICE_FRACS = [0, 1 / 8, 1 / 4, 1 / 3, 3 / 8, 1 / 2, 5 / 8, 2 / 3, 3 / 4, 7 / 8, 1];
const GLYPH = { '1/8': '⅛', '1/4': '¼', '1/3': '⅓', '3/8': '⅜', '1/2': '½', '5/8': '⅝', '2/3': '⅔', '3/4': '¾', '7/8': '⅞' };
const UNICODE_FRAC = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };

const UNIT_ALIASES = {
  tsp: ['tsp', 'tsps', 'teaspoon', 'teaspoons'],
  tbsp: ['tbsp', 'tbsps', 'tbs', 'tbl', 'tablespoon', 'tablespoons'],
  cup: ['cup', 'cups'],
  floz: ['floz'],
  ml: ['ml', 'mls', 'milliliter', 'milliliters', 'millilitre', 'millilitres'],
  l: ['l', 'liter', 'liters', 'litre', 'litres'],
  g: ['g', 'gr', 'gram', 'grams', 'gramme', 'grammes'],
  kg: ['kg', 'kgs', 'kilogram', 'kilograms'],
  oz: ['oz', 'ounce', 'ounces'],
  lb: ['lb', 'lbs', 'pound', 'pounds'],
  stick: ['stick', 'sticks'],
  pinch: ['pinch', 'pinches'],
  dash: ['dash', 'dashes'],
  clove: ['clove', 'cloves'],
  can: ['can', 'cans', 'tin', 'tins'],
  slice: ['slice', 'slices'],
  handful: ['handful', 'handfuls']
};
const UNIT_LOOKUP = Object.fromEntries(
  Object.entries(UNIT_ALIASES).flatMap(([unit, list]) => list.map((a) => [a, unit]))
);
const PLURAL = { cup: 'cups', stick: 'sticks', pinch: 'pinches', dash: 'dashes', clove: 'cloves', can: 'cans', slice: 'slices', handful: 'handfuls' };
const UNIT_LABEL = { floz: 'fl oz' };

/* grams per US cup, spooned and levelled; longest keyword wins */
const DENSITY = [
  ['bread flour', 127], ['whole wheat flour', 113], ['cake flour', 114], ['almond flour', 96], ['flour', 120],
  ['brown sugar', 213], ['powdered sugar', 120], ['icing sugar', 120], ['confectioners', 120], ['caster sugar', 200], ['sugar', 200],
  ['peanut butter', 258], ['buttermilk', 242], ['butter', 227], ['cream cheese', 232], ['sour cream', 242], ['heavy cream', 238],
  ['yogurt', 245], ['yoghurt', 245], ['cream', 238], ['milk', 242], ['water', 237], ['oil', 218],
  ['honey', 340], ['maple syrup', 315], ['golden syrup', 340], ['molasses', 337], ['cocoa', 85], ['oats', 90], ['rice', 185],
  ['kosher salt', 135], ['flaky salt', 110], ['salt', 288], ['baking soda', 230], ['bicarbonate', 230], ['baking powder', 192],
  ['yeast', 150], ['cornstarch', 128], ['cornflour', 128], ['vanilla', 208], ['chocolate chips', 170], ['chocolate', 170],
  ['walnuts', 114], ['pecans', 114], ['almonds', 143], ['nuts', 120], ['raisins', 150], ['parmesan', 100], ['cheese', 113],
  ['coconut', 85], ['cinnamon', 125], ['lemon juice', 242], ['juice', 242], ['stock', 240], ['broth', 240],
  ['pumpkin', 245], ['breadcrumbs', 110], ['coffee', 237]
];
const LEAVENERS = ['baking soda', 'bicarbonate', 'baking powder', 'yeast', 'salt'];

const PANS = [
  { id: 'r6', label: '6" round', shape: 'round', w: 6, h: 6 },
  { id: 'r8', label: '8" round', shape: 'round', w: 8, h: 8 },
  { id: 'r9', label: '9" round', shape: 'round', w: 9, h: 9 },
  { id: 'r10', label: '10" round', shape: 'round', w: 10, h: 10 },
  { id: 'sq8', label: '8×8" square', shape: 'rect', w: 8, h: 8 },
  { id: 'sq9', label: '9×9" square', shape: 'rect', w: 9, h: 9 },
  { id: 'loaf8', label: '8½×4½" loaf', shape: 'rect', w: 8.5, h: 4.5 },
  { id: 'loaf9', label: '9×5" loaf', shape: 'rect', w: 9, h: 5 },
  { id: 'r11x7', label: '11×7" baking dish', shape: 'rect', w: 11, h: 7 },
  { id: 'r13x9', label: '9×13" tray', shape: 'rect', w: 13, h: 9 },
  { id: 'jr', label: '10×15" jelly roll', shape: 'rect', w: 15, h: 10 },
  { id: 'half', label: '13×18" half sheet', shape: 'rect', w: 18, h: 13 }
];

const SAMPLES = [
  {
    title: 'Fudgy brownies', servings: 16, pan: 'sq8',
    text: '1/2 cup butter, melted\n1 cup sugar\n2 large eggs\n1 tsp vanilla extract\n1/3 cup cocoa powder\n1/2 cup all-purpose flour\n1/4 tsp salt\n1/4 tsp baking powder\nTopping:\n1/2 cup chocolate chips\nflaky salt, to finish'
  },
  {
    title: 'Brown-butter banana bread', servings: 10, pan: 'loaf9',
    text: '3 ripe bananas, mashed\n⅓ cup butter, browned\n1 tsp baking soda\npinch of salt\n¾ cup brown sugar\n1 large egg, beaten\n1 tsp vanilla extract\n1½ cups all-purpose flour\n½ cup walnuts, chopped'
  },
  {
    title: 'Weeknight pancakes', servings: 4, pan: 'r9',
    text: '200 g flour\n2 tbsp sugar\n2 tsp baking powder\n½ tsp salt\n300 ml milk\n1 egg\n2 tbsp butter, melted\nTo serve:\n1-2 tbsp maple syrup per stack'
  }
];

/* ---------- parsing ---------- */

const NUM = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d*\.\d+|\d+)`;
const QTY_RE = new RegExp(String.raw`^(${NUM})(?:\s*(?:-|–|to)\s*(${NUM}))?\s*(.*)$`, 'i');

function toNumber(str) {
  const s = str.trim();
  const mixed = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = s.match(/^(\d+)\/(\d+)$/);
  if (frac) return Number(frac[2]) === 0 ? NaN : Number(frac[1]) / Number(frac[2]);
  return Number(s);
}

function normaliseFractions(line) {
  return line
    .replace(/(\d)\s*([½⅓⅔¼¾⅛⅜⅝⅞])/g, (_, d, f) => `${d} ${UNICODE_FRAC[f]}`)
    .replace(/[½⅓⅔¼¾⅛⅜⅝⅞]/g, (f) => UNICODE_FRAC[f]);
}

function readUnit(rest) {
  const fl = rest.match(/^fl\.?\s*oz\.?\b\s*/i) || rest.match(/^fluid\s+ounces?\b\s*/i);
  if (fl) return { unit: 'floz', rest: rest.slice(fl[0].length) };
  const word = rest.match(/^([a-zA-Z]+)\.?(?=\s|$|,)\s*/);
  if (word && UNIT_LOOKUP[word[1].toLowerCase()]) {
    return { unit: UNIT_LOOKUP[word[1].toLowerCase()], rest: rest.slice(word[0].length) };
  }
  return { unit: '', rest };
}

function unitKind(unit) {
  if (ML[unit]) return 'vol';
  if (G[unit]) return 'wt';
  return 'count';
}

function parseLine(raw) {
  const line = raw.replace(/^\s*[-•*]\s*/, '').trim();
  if (!line) return null;
  if (/:$/.test(line)) return { raw: line, header: true, name: line.slice(0, -1) };
  const m = normaliseFractions(line).match(QTY_RE);
  const qty = m ? toNumber(m[1]) : NaN;
  if (!m || !isFinite(qty) || qty <= 0) return { raw: line, text: true, name: line };
  const qtyMax = m[2] ? toNumber(m[2]) : null;
  const { unit, rest } = readUnit(m[3]);
  const name = rest.replace(/^of\s+/i, '').trim() || line;
  return { raw: line, qty, qtyMax: isFinite(qtyMax) && qtyMax > qty ? qtyMax : null, unit, kind: unitKind(unit), name };
}

function parseRecipe(text) {
  const lines = text.split(/\r?\n/);
  const items = lines.slice(0, MAX_LINES).map(parseLine).filter(Boolean);
  return { items, truncated: lines.length > MAX_LINES };
}

/* ---------- ingredient knowledge ---------- */

function densityOf(name) {
  const n = name.toLowerCase();
  const hit = DENSITY.filter(([k]) => n.includes(k)).sort((a, b) => b[0].length - a[0].length)[0];
  return hit ? hit[1] / ML.cup : null; /* grams per ml */
}

function isEgg(item) {
  return item.kind === 'count' && !item.unit && /\beggs?\b/i.test(item.name) && !/eggplant/i.test(item.name);
}

function isLeavener(name) {
  const n = name.toLowerCase();
  return LEAVENERS.some((k) => n.includes(k));
}

function toBase(item, qty) {
  if (item.kind === 'vol') return qty * ML[item.unit];
  if (item.kind === 'wt') return qty * G[item.unit];
  return qty;
}

/* base amount converted to grams if possible (vol via density, eggs by weight) */
function toGrams(item, base) {
  if (item.kind === 'wt') return base;
  if (item.kind === 'vol') {
    const d = densityOf(item.name);
    return d ? base * d : null;
  }
  return isEgg(item) ? base * EGG_G : null;
}

/* ---------- number formatting ---------- */

function nearestFrac(x) {
  return NICE_FRACS.reduce((best, f) => (Math.abs(f - x) < Math.abs(best - x) ? f : best), 0);
}

function fracText(f) {
  const map = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2', 0.375: '3/8', 0.625: '5/8', 0.75: '3/4', 0.875: '7/8' };
  if (Math.abs(f - 1 / 3) < 1e-6) return GLYPH['1/3'];
  if (Math.abs(f - 2 / 3) < 1e-6) return GLYPH['2/3'];
  return GLYPH[map[f]] || '';
}

function friendly(n, noThirds) {
  if (n >= 20) return String(Math.round(n));
  let whole = Math.floor(n);
  let f = noThirds ? Math.round((n - whole) * 8) / 8 : nearestFrac(n - whole);
  if (f === 1) { whole += 1; f = 0; }
  if (whole === 0 && f === 0) return GLYPH['1/8'];
  return `${whole || ''}${f ? fracText(f) : ''}` || '0';
}

function roundMetric(v) {
  if (v < 10) return Math.round(v * 2) / 2;
  if (v < 100) return Math.round(v);
  if (v < 1000) return Math.round(v / 5) * 5;
  return Math.round(v / 10) * 10;
}

function metricText(v, small, big) {
  if (v >= 2000) return `${(Math.round(v / 50) / 20).toLocaleString()} ${big}`;
  return `${roundMetric(v).toLocaleString()} ${small}`;
}

function unitText(n, unit) {
  if (!unit) return '';
  const plural = n > 1 && PLURAL[unit] ? PLURAL[unit] : unit;
  return ` ${UNIT_LABEL[unit] || plural}`;
}

/* ---------- US kitchen measure fitter ---------- */

function joinParts(parts) {
  return parts.filter(Boolean).join(' + ');
}

function spoonCandidates() {
  const out = [];
  for (let tb = 0; tb <= 4; tb += 1) {
    for (let q = 0; q < 12; q += 1) {
      const tsp = q / 4;
      const val = tb * ML.tbsp + tsp * ML.tsp;
      if (val === 0) continue;
      const parts = [tb ? `${tb} tbsp` : '', tsp ? `${friendly(tsp)} tsp` : ''];
      out.push({ val, text: joinParts(parts), parts: (tb ? 1 : 0) + (tsp ? 1 : 0) });
    }
  }
  return out;
}

function cupCandidates(ml) {
  const out = [];
  const base = Math.floor(ml / ML.cup);
  for (let c = Math.max(0, base - 1); c <= base + 1; c += 1) {
    CUP_FRACS.forEach((f) => {
      for (let h = 0; h <= 6; h += 1) {
        const cups = c + f;
        const val = cups * ML.cup + (h / 2) * ML.tbsp;
        if (cups === 0) continue;
        const word = cups > 1 ? 'cups' : 'cup';
        const parts = [`${friendly(cups)} ${word}`, h ? `${friendly(h / 2)} tbsp` : ''];
        out.push({ val, text: joinParts(parts), parts: h ? 2 : 1 });
      }
    });
  }
  return out;
}

function fitUS(ml) {
  if (ml < ML.tsp * 0.09) return 'a pinch';
  if (ml < ML.tsp * 0.9) return `${friendly(Math.max(0.125, ml / ML.tsp), true)} tsp`;
  if (ml > ML.cup * 16) return `${friendly(Math.round((ml / ML.cup) * 4) / 4)} cups`;
  const pool = ml < ML.cup / 4 + ML.tbsp ? spoonCandidates() : [];
  const all = pool.concat(ml >= ML.cup / 4 - ML.tbsp ? cupCandidates(ml) : []);
  const score = (c) => Math.abs(c.val - ml) / ml + (c.parts - 1) * 0.03 + (/½ tbsp/.test(c.text) ? 0.006 : 0);
  return all.reduce((best, c) => (score(c) < score(best) ? c : best)).text;
}

function fitWeightUS(g) {
  const oz = g / G.oz;
  if (oz < 16) return `${friendly(Math.round(oz * 4) / 4)} oz`;
  const lb = Math.floor(oz / 16);
  const rest = Math.round(oz - lb * 16);
  return rest ? `${lb} lb ${rest} oz` : `${lb} lb`;
}

/* ---------- per-line formatting ---------- */

function gramsText(g) {
  return g < 10 ? `${(Math.round(g * 2) / 2).toLocaleString()} g` : metricText(g, 'g', 'kg');
}

function originalText(item, qty) {
  if (item.unit === 'ml' || item.unit === 'l') return metricText(qty * ML[item.unit], 'ml', 'l');
  if (item.unit === 'g' || item.unit === 'kg') return metricText(qty * G[item.unit], 'g', 'kg');
  return `${friendly(qty, item.unit === 'tsp' || item.unit === 'tbsp')}${unitText(qty, item.unit)}`;
}

function rangeText(item, f) {
  const lo = item.qty * f;
  const hi = item.qtyMax * f;
  if (['ml', 'l', 'g', 'kg'].includes(item.unit)) return `${roundMetric(lo)}–${roundMetric(hi)} ${item.unit}`;
  return `${friendly(lo)}–${friendly(hi)}${unitText(hi, item.unit)}`;
}

function usText(item, base) {
  const d = densityOf(item.name);
  if (item.kind === 'vol') return fitUS(base);
  if (item.kind === 'wt') return d ? fitUS(base / d) : fitWeightUS(base);
  return `${friendly(base)}${unitText(base, item.unit)}`;
}

function metricPrimary(item, base) {
  const d = densityOf(item.name);
  if (item.kind === 'wt') return gramsText(base);
  if (item.kind === 'vol') {
    if (base < ML.tbsp) return fitUS(base);
    return d ? gramsText(base * d) : metricText(base, 'ml', 'l');
  }
  return `${friendly(base)}${unitText(base, item.unit)}`;
}

function altText(item, base, out) {
  const g = toGrams(item, base);
  const d = densityOf(item.name);
  if (isEgg(item)) return g ? `≈ ${gramsText(g)}` : '';
  if (out === 'us') return g ? gramsText(g) : '';
  if (out === 'metric') {
    if (item.kind === 'vol' && base < ML.tbsp) return g ? gramsText(g) : `${roundMetric(base)} ml`;
    if (item.kind === 'vol' || (item.kind === 'wt' && d)) return fitUS(item.kind === 'vol' ? base : base / d);
    return item.kind === 'wt' ? fitWeightUS(base) : '';
  }
  if (item.kind === 'vol') return g ? gramsText(g) : (['ml', 'l'].includes(item.unit) ? fitUS(base) : `${roundMetric(base)} ml`);
  if (item.kind === 'wt') return ['g', 'kg'].includes(item.unit) ? (d ? fitUS(base / d) : fitWeightUS(base)) : gramsText(base);
  return '';
}

function noteFor(item, base, f) {
  if (isEgg(item)) {
    const frac = base - Math.floor(base);
    if (frac > 0.15 && frac < 0.85) {
      const whole = Math.floor(base);
      return `Use ${whole ? `${whole} whole + ` : ''}${Math.round(frac * EGG_G)} g of a whisked egg`;
    }
    return '';
  }
  if (isLeavener(item.name) && item.kind === 'vol' && base < ML.tsp / 8) return 'Too small to measure: a tiny pinch';
  if (/baking (soda|powder)/i.test(item.name) && f >= 3) return 'Big batches often need about 15% less leavening';
  return '';
}

function displayName(item, f) {
  if (!isEgg(item)) return item.name;
  const n = Math.round(item.qty * f * 2) / 2;
  return item.name.replace(/\beggs?\b/i, n > 1 ? 'eggs' : 'egg');
}

function formatItem(item, f, out) {
  const base = toBase(item, item.qty) * f;
  const shownBase = isEgg(item) ? Math.round(base * 2) / 2 : base;
  let primary;
  if (item.qtyMax) primary = rangeText(item, f);
  else if (out === 'us') primary = usText(item, shownBase);
  else if (out === 'metric') primary = metricPrimary(item, shownBase);
  else primary = originalText(item, isEgg(item) ? shownBase : item.qty * f);
  return { primary, alt: item.qtyMax ? '' : altText(item, base, out), note: noteFor(item, base, f) };
}

/* ---------- scale factor ---------- */

function panById(id) {
  return PANS.find((p) => p.id === id) || PANS[0];
}

function panArea(p) {
  return p.shape === 'round' ? Math.PI * (p.w / 2) ** 2 : p.w * p.h;
}

function haveUnitsFor(item) {
  if (!item) return ['g'];
  if (item.kind === 'count') return isEgg(item) ? ['each', 'g'] : ['each'];
  const list = ['g', 'kg', 'oz', 'lb', 'cup', 'tbsp', 'tsp', 'ml'];
  return /butter/i.test(item.name) ? list.concat('stick') : list;
}

function haveToGrams(item, amount, unit) {
  if (G[unit]) return amount * G[unit];
  if (ML[unit]) { const d = densityOf(item.name); return d ? amount * ML[unit] * d : null; }
  return isEgg(item) ? amount * EGG_G : null;
}

function haveFactor(state, items) {
  const item = items[state.haveIndex];
  if (!item || !item.qty) return { f: 1, why: 'Add an ingredient with an amount first.', warn: true };
  const need = toBase(item, item.qty);
  const amt = Number(state.haveAmount);
  if (!(amt > 0)) return { f: 1, why: 'Type how much you have.', warn: true };
  const unit = state.haveUnit;
  const sameKind = (unit === 'each' && item.kind === 'count') || (unitKind(unit) === item.kind && unit !== 'each');
  let f = sameKind ? toBase({ ...item, unit, kind: item.kind }, amt) / need : null;
  if (!sameKind) {
    const haveG = haveToGrams(item, amt, unit);
    const needG = toGrams(item, need);
    f = haveG && needG ? haveG / needG : null;
  }
  if (!f) return { f: 1, why: `Can't compare ${unit} with this ingredient's unit. Pick a matching unit.`, warn: true };
  const needText = originalText(item, item.qty);
  return { f, why: `${amt} ${unit === 'each' ? '' : unit} ÷ ${needText} ${item.name.split(',')[0]} needed`.replace(/\s+/g, ' '), bars: [`needs ${needText}`, `have ${amt} ${unit === 'each' ? '' : unit}`] };
}

function computeFactor(state, items) {
  if (state.mode === 'pan') {
    const a = panArea(panById(state.panFrom));
    const b = panArea(panById(state.panTo));
    return { f: b / a, why: `${Math.round(b)} in² ÷ ${Math.round(a)} in² of pan. Same batter depth, so the bake time stays close.` };
  }
  if (state.mode === 'have') return haveFactor(state, items);
  const from = Math.max(1, Number(state.servingsFrom) || 1);
  const to = Math.max(0.5, Number(state.servingsTo) || from);
  return { f: to / from, why: `Serves ${from} → serves ${to}`, bars: [`serves ${from}`, `serves ${to}`] };
}

function factorLabel(f) {
  return `×${Number(f.toFixed(f < 10 ? 2 : 1))}`;
}

/* ---------- state and storage ---------- */

const DEFAULT_STATE = {
  title: SAMPLES[0].title, text: SAMPLES[0].text, servingsFrom: 16, servingsTo: 16,
  panFrom: 'sq8', panTo: 'r13x9', mode: 'pan', output: 'us',
  haveIndex: 0, haveAmount: 150, haveUnit: 'g', checked: [], current: 's:0', sampleIdx: 0
};

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const data = raw ? JSON.parse(raw) : null;
    if (!data || typeof data !== 'object') return { state: { ...DEFAULT_STATE }, library: [] };
    const library = Array.isArray(data.library) ? data.library.filter((r) => r && typeof r.text === 'string') : [];
    return { state: { ...DEFAULT_STATE, ...(data.state || {}) }, library };
  } catch (err) {
    console.warn('Gramfold: could not read saved data', err);
    return { state: { ...DEFAULT_STATE }, library: [] };
  }
}

let { state, library } = loadStore();
let prevQty = null;

function persist() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ state, library }));
  } catch (err) {
    console.warn('Gramfold: could not save', err);
  }
}

function setState(patch) {
  state = { ...state, ...patch };
  persist();
  render();
}

/* ---------- DOM helpers ---------- */

const $ = (id) => document.getElementById(id);

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function setOptions(select, options, value) {
  const html = options.map(([v, label]) => `<option value="${esc(v)}">${esc(label)}</option>`).join('');
  if (select.dataset.html !== html) { select.innerHTML = html; select.dataset.html = html; }
  select.value = value;
}

let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

/* ---------- drawing ---------- */

function panShape(p, x, y, s, cls) {
  const w = p.w * s;
  const h = p.h * s;
  if (p.shape === 'round') return `<circle class="shape ${cls}" cx="${x + w / 2}" cy="${y}" r="${w / 2}"/>`;
  return `<rect class="shape ${cls}" x="${x}" y="${y - h / 2}" width="${w}" height="${h}" rx="${Math.max(3, s * 0.6)}"/>`;
}

function drawPans() {
  const a = panById(state.panFrom);
  const b = panById(state.panTo);
  const s = Math.min(272 / (a.w + b.w), 112 / Math.max(a.h, b.h));
  const xa = 12;
  const xb = xa + a.w * s + 24;
  const cy = 62;
  return `<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#E8C77A" stroke-width="2"/></pattern></defs>
    ${panShape(a, xa, cy, s, 'from')}${panShape(b, xb, cy, s, 'to')}
    <text x="${xa + (a.w * s) / 2}" y="140" text-anchor="middle">${esc(a.label)} · ${Math.round(panArea(a))} in²</text>
    <text x="${xb + (b.w * s) / 2}" y="140" text-anchor="middle">${esc(b.label)} · ${Math.round(panArea(b))} in²</text>`;
}

function drawBars(f, labels) {
  const max = Math.max(1, f);
  const wa = Math.max(4, (230 / max) * 1);
  const wb = Math.max(4, (230 / max) * f);
  const [la, lb] = labels || ['original', 'scaled'];
  return `<text x="0" y="22">Original</text><rect x="80" y="8" width="${wa}" height="26" rx="6" fill="#E8DDCC"/>
    <text x="84" y="52">${esc(la)}</text>
    <text x="0" y="90">Scaled</text><rect class="shape" x="80" y="76" width="${wb}" height="26" rx="6" fill="#C2410C"/>
    <text x="84" y="120">${esc(lb)}</text>`;
}

/* ---------- render ---------- */

function renderItem(item, i, f, haveIdx) {
  if (item.header) return `<li class="head">${esc(item.name)}</li>`;
  const done = state.checked.includes(i) ? ' done' : '';
  const box = `<input type="checkbox" data-i="${i}" ${done ? 'checked' : ''} aria-label="Measured: ${esc(item.raw)}">`;
  if (item.text) return `<li><label class="item${done}">${box}<span class="txt">${esc(item.raw)}</span><span class="alt"></span></label></li>`;
  const r = formatItem(item, f, state.output);
  const wasText = item.qtyMax ? rangeText(item, 1) : originalText(item, item.qty);
  const was = Math.abs(f - 1) > 1e-6 ? `<span class="orig">was ${esc(wasText)}</span>` : '';
  const note = r.note ? `<span class="note">⚠ ${esc(r.note)}</span>` : '';
  const src = i === haveIdx ? ' class="have-src"' : '';
  return `<li${src}><label class="item${done}">${box}<span class="txt"><span class="qty" data-q="${i}">${esc(r.primary)}</span> <span class="name">${esc(displayName(item, f))}</span>${was}${note}</span><span class="alt">${esc(r.alt)}</span></label></li>`;
}

function renderControls(items) {
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)));
  document.querySelectorAll('[data-out]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.out === state.output)));
  ['servings', 'pan', 'have'].forEach((m) => { $(`mode-${m}`).hidden = m !== state.mode; });
  const ratio = (Number(state.servingsTo) || 0) / Math.max(1, Number(state.servingsFrom) || 1);
  document.querySelectorAll('[data-mult]').forEach((b) => b.setAttribute('aria-pressed', String(Math.abs(Number(b.dataset.mult) - ratio) < 1e-6)));
  const qtyLines = items.map((it, i) => [it, i]).filter(([it]) => it.qty);
  setOptions($('have-line'), qtyLines.map(([it, i]) => [String(i), it.raw]), String(state.haveIndex));
  const units = haveUnitsFor(items[state.haveIndex]);
  setOptions($('have-unit'), units.map((u) => [u, u === 'each' ? 'each' : UNIT_LABEL[u] || u]), state.haveUnit);
  const userRecipe = state.current.startsWith('u:');
  $('del').disabled = !userRecipe;
  const samples = SAMPLES.map((s, i) => [`s:${i}`, `Sample · ${s.title}`]);
  const mine = library.map((r) => [`u:${r.id}`, r.title]);
  setOptions($('library'), samples.concat(mine), state.current);
  $('library').setAttribute('aria-label', `Recipe box, ${library.length} saved`);
}

function fixHaveSelection(items) {
  const valid = items[state.haveIndex] && items[state.haveIndex].qty;
  const idx = valid ? state.haveIndex : items.findIndex((it) => it.qty);
  const units = haveUnitsFor(items[idx]);
  const unit = units.includes(state.haveUnit) ? state.haveUnit : units[0];
  if (idx !== state.haveIndex || unit !== state.haveUnit) state = { ...state, haveIndex: Math.max(0, idx), haveUnit: unit };
}

function renderList(items, f) {
  const list = $('result');
  if (!items.length) {
    list.innerHTML = '<li class="empty">Paste a recipe into the Recipe panel, or pick a sample from the recipe box.</li>';
    return;
  }
  const haveIdx = state.mode === 'have' ? state.haveIndex : -1;
  list.innerHTML = items.map((it, i) => renderItem(it, i, f, haveIdx)).join('');
  const now = {};
  list.querySelectorAll('.qty').forEach((el) => {
    now[el.dataset.q] = el.textContent;
    if (prevQty && prevQty[el.dataset.q] !== undefined && prevQty[el.dataset.q] !== el.textContent) el.classList.add('flash');
  });
  prevQty = now;
}

function render() {
  const { items, truncated } = parseRecipe(state.text);
  fixHaveSelection(items);
  const fac = computeFactor(state, items);
  renderControls(items);
  $('factor-num').textContent = factorLabel(fac.f);
  $('factor-why').textContent = fac.why;
  $('factor-why').classList.toggle('warn', Boolean(fac.warn));
  $('pans').innerHTML = state.mode === 'pan' ? drawPans() : drawBars(fac.f, fac.bars);
  $('pans').setAttribute('aria-label', state.mode === 'pan' ? 'Both pans drawn to the same scale' : 'Original and scaled batch sizes');
  renderList(items, fac.f);
  const counted = items.filter((it) => it.qty).length;
  const notes = items.filter((it) => it.qty && formatItem(it, fac.f, state.output).note).length;
  $('stat').textContent = `${counted} of ${items.filter((it) => !it.header).length} lines scaled` +
    (notes ? ` · ${notes} note${notes > 1 ? 's' : ''}` : '') + (truncated ? ` · only the first ${MAX_LINES} lines are read` : '');
  return fac;
}

/* ---------- actions ---------- */

function syncInputs() {
  $('title').value = state.title;
  $('text').value = state.text;
  $('sv-from').value = state.servingsFrom;
  $('sv-to').value = state.servingsTo;
  $('have-amt').value = state.haveAmount;
  $('pan-from').value = state.panFrom;
  $('pan-to').value = state.panTo;
}

function loadRecipe(rec, key, extra) {
  const { items } = parseRecipe(rec.text);
  const idx = Math.max(0, items.findIndex((it) => it.qty));
  const first = items[idx];
  const units = haveUnitsFor(first);
  const unit = first && units.includes(first.unit || 'each') ? first.unit || 'each' : units[0];
  state = {
    ...state, title: rec.title, text: rec.text, servingsFrom: rec.servings || 4, servingsTo: rec.servings || 4,
    panFrom: rec.pan || state.panFrom, checked: [], current: key, haveIndex: idx,
    haveAmount: first && unit === (first.unit || 'each') ? Number(first.qty.toFixed(2)) : 100, haveUnit: unit, ...(extra || {})
  };
  prevQty = null;
  syncInputs();
  persist();
  render();
}

function scaledText() {
  const { items } = parseRecipe(state.text);
  const fac = computeFactor(state, items);
  const how = state.mode === 'pan' ? `, for a ${panById(state.panTo).label}` : state.mode === 'servings' ? `, serves ${state.servingsTo}` : '';
  const lines = items.map((it) => {
    if (it.header) return `\n${it.name}:`;
    if (it.text) return `- ${it.raw}`;
    const r = formatItem(it, fac.f, state.output);
    return `- ${r.primary} ${displayName(it, fac.f)}${r.alt ? ` (${r.alt})` : ''}${r.note ? ` [${r.note}]` : ''}`;
  });
  return `${state.title || 'Recipe'} (${factorLabel(fac.f)}${how})\n${lines.join('\n')}\n`;
}

async function copyScaled() {
  const text = scaledText();
  try {
    await navigator.clipboard.writeText(text);
    toast('Scaled recipe copied');
  } catch (err) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand && document.execCommand('copy');
    ta.remove();
    toast(ok ? 'Scaled recipe copied' : 'Copy blocked by the browser: select the list instead');
  }
}

function saveRecipe() {
  const title = state.title.trim() || 'Untitled recipe';
  const rec = { title, text: state.text, servings: Number(state.servingsFrom) || 4, pan: state.panFrom };
  if (state.current.startsWith('u:')) {
    const id = state.current.slice(2);
    library = library.map((r) => (r.id === id ? { ...r, ...rec } : r));
  } else {
    const id = Date.now().toString(36);
    library = library.concat({ id, ...rec });
    state = { ...state, current: `u:${id}` };
  }
  state = { ...state, title };
  $('title').value = title;
  persist();
  render();
  toast(`Saved “${title}” to your recipe box`);
}

function deleteRecipe() {
  const id = state.current.slice(2);
  const gone = library.find((r) => r.id === id);
  library = library.filter((r) => r.id !== id);
  $('confirm').hidden = true;
  loadRecipe(SAMPLES[0], 's:0', { sampleIdx: 0 });
  toast(gone ? `Deleted “${gone.title}”` : 'Deleted');
}

/* ---------- wiring ---------- */

function onLibraryChange(value) {
  if (value.startsWith('s:')) {
    const i = Number(value.slice(2));
    loadRecipe(SAMPLES[i], value, { sampleIdx: i });
    return;
  }
  const rec = library.find((r) => `u:${r.id}` === value);
  if (rec) loadRecipe(rec, value);
}

function wire() {
  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setState({ mode: b.dataset.mode })));
  document.querySelectorAll('[data-out]').forEach((b) => b.addEventListener('click', () => setState({ output: b.dataset.out })));
  document.querySelectorAll('[data-mult]').forEach((b) => b.addEventListener('click', () => {
    const to = Math.max(0.5, (Number(state.servingsFrom) || 1) * Number(b.dataset.mult));
    $('sv-to').value = to;
    setState({ servingsTo: to });
  }));
  $('sv-from').addEventListener('input', (e) => setState({ servingsFrom: Math.min(500, Math.max(1, Number(e.target.value) || 1)) }));
  $('sv-to').addEventListener('input', (e) => setState({ servingsTo: Math.min(500, Math.max(0.5, Number(e.target.value) || 1)) }));
  $('pan-from').addEventListener('change', (e) => setState({ panFrom: e.target.value }));
  $('pan-to').addEventListener('change', (e) => setState({ panTo: e.target.value }));
  $('have-line').addEventListener('change', (e) => setState({ haveIndex: Number(e.target.value) }));
  $('have-unit').addEventListener('change', (e) => setState({ haveUnit: e.target.value }));
  $('have-amt').addEventListener('input', (e) => setState({ haveAmount: Math.max(0, Number(e.target.value) || 0) }));
  $('title').addEventListener('input', (e) => setState({ title: e.target.value }));
  $('text').addEventListener('input', (e) => setState({ text: e.target.value }));
  $('result').addEventListener('change', (e) => {
    const i = Number(e.target.dataset.i);
    if (!Number.isInteger(i)) return;
    setState({ checked: e.target.checked ? state.checked.concat(i) : state.checked.filter((x) => x !== i) });
  });
  $('library').addEventListener('change', (e) => onLibraryChange(e.target.value));
  $('copy').addEventListener('click', copyScaled);
  $('clear-ticks').addEventListener('click', () => setState({ checked: [] }));
  $('save').addEventListener('click', saveRecipe);
  $('del').addEventListener('click', () => { $('confirm').hidden = false; $('del-yes').focus(); });
  $('del-no').addEventListener('click', () => { $('confirm').hidden = true; $('del').focus(); });
  $('del-yes').addEventListener('click', deleteRecipe);
  $('sample').addEventListener('click', () => {
    const i = (state.sampleIdx + 1) % SAMPLES.length;
    loadRecipe(SAMPLES[i], `s:${i}`, { sampleIdx: i });
  });
}

function init() {
  const panOpts = PANS.map((p) => [p.id, p.label]);
  setOptions($('pan-from'), panOpts, state.panFrom);
  setOptions($('pan-to'), panOpts, state.panTo);
  syncInputs();
  wire();
  render();
}

init();
