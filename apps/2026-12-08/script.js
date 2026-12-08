'use strict';

/* ---------- Constants ---------- */
const STORE_KEY = 'ledgerwick.v1';
const MAX_IMPORT = 5000;
const MAX_RENDER = 400;
const ALPHA = 0.5;          // Laplace smoothing
const WORD_WEIGHT = 2;      // whole words count more than trigrams
const SIGN_WEIGHT = 3;      // money in vs out is strong evidence
const TEMP_DIV = 8;         // softens naive Bayes over-confidence
const MIN_TEMP = 2;         // amount-only evidence should never look certain
const UNSURE_BELOW = 0.6;
const ASK_COUNT = 3;
const TOP_TOKENS = 8;

const CATS = [
  {id: 'Groceries', color: '#3C8D5A'},
  {id: 'Dining', color: '#C8601A'},
  {id: 'Transport', color: '#2F6DB5'},
  {id: 'Shopping', color: '#8E4FB5'},
  {id: 'Bills', color: '#5B6B7A'},
  {id: 'Subscriptions', color: '#C23B6E'},
  {id: 'Health', color: '#15868B'},
  {id: 'Travel', color: '#9C7414'},
  {id: 'Income', color: '#2E7D32'}
];
const CAT_COLOR = Object.fromEntries(CATS.map((c) => [c.id, c.color]));
const CAT_IDS = CATS.map((c) => c.id);

const STOP = new Set(['card', 'pos', 'vis', 'visa', 'debit', 'purchase', 'contactless', 'gb', 'gbr', 'uk', 'ltd',
  'plc', 'com', 'www', 'co', 'the', 'and', 'ref', 'on', 'at', 'inc', 'llc', 'us', 'usa', 'via', 'of']);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* Sample month: [day, description, amount, label or ''] */
const SAMPLE = [
  [1, 'ACME STUDIO LTD FP', 2400, 'Income'],
  [1, 'COUNCIL TAX LB HACKNEY DD', -151, ''],
  [1, 'SPOTIFY P2A91F', -11.99, 'Subscriptions'],
  [2, 'TESCO STORES 2231 LONDON', -42.10, 'Groceries'],
  [2, 'PRET A MANGER 1182', -7.45, ''],
  [2, 'TFL TRAVEL CH', -8.10, 'Transport'],
  [3, 'OCTOPUS ENERGY DD', -96, 'Bills'],
  [3, 'UBER *TRIP HELP.UBER.COM', -11.40, 'Transport'],
  [3, 'SQ *BLUE FERN CAFE', -4.10, 'Dining'],
  [4, 'AMZN MKTP US*2K4L1', -24.99, 'Shopping'],
  [4, 'NETFLIX.COM', -10.99, ''],
  [4, 'BOOTS 1123 HIGH ST', -8.49, 'Health'],
  [5, 'EASYJET 000ABC12', -84.20, 'Travel'],
  [5, 'TESCO EXPRESS 3321', -6.75, 'Groceries'],
  [5, 'TFL TRAVEL CHARGE', -6.80, 'Transport'],
  [6, 'THAMES WATER DD', -38.12, 'Bills'],
  [6, 'AMZN MKTP UK*8F9QQ', -36.00, 'Shopping'],
  [6, 'BOOTS THE CHEMIST 0441', -15.20, 'Health'],
  [7, 'EASYJET AIRLINE', -42.60, ''],
  [7, 'ACME STUDIO LTD PAYMENT', 1850, 'Income'],
  [7, 'STARBUCKS 1182', -4.35, 'Dining'],
  [8, 'LIDL GB HACKNEY', -27.30, ''],
  [8, 'UBER *EATS PENDING', -19.40, ''],
  [9, 'TFL TRAVEL CH', -7.60, ''],
  [9, 'SQ *HALF MOON BAKERY', -14.20, ''],
  [10, 'BT GROUP PLC DD', -42.00, ''],
  [10, 'AMAZON.CO.UK*1A2B3', -12.49, ''],
  [11, 'SAINSBURYS S/MKT CAMDEN', -36.45, 'Groceries'],
  [11, 'APPLE.COM/BILL', -2.99, ''],
  [12, 'SHELL 5744 KENTISH TOWN', -58.30, ''],
  [12, 'PRET A MANGER KINGS X', -6.20, ''],
  [13, 'DELIVEROO.COM', -23.80, ''],
  [13, 'ADOBE *CREATIVE CLD', -56.98, ''],
  [14, 'TESCO STORES 4410', -18.92, ''],
  [14, 'FASTER PAYMENT FROM J OKAFOR', 45, ''],
  [15, 'PUREGYM LTD', -24.99, ''],
  [15, 'UBER *TRIP', -17.85, ''],
  [16, 'BOOKING.COM HOTEL', -212.40, ''],
  [16, 'STARBUCK COFFEE CO', -5.10, ''],
  [17, 'ARGOS LTD 4421', -19.99, ''],
  [17, 'VIRGIN MEDIA DD', -55.00, ''],
  [18, 'TESCO STORES 4410', -31.04, ''],
  [18, 'PRET A MANGER 1182', -6.85, ''],
  [19, 'SUPERDRUG 902', -6.30, ''],
  [19, 'TFL TRAVEL CHARGE', -5.60, ''],
  [20, 'AIRBNB * HMXY2K', -186.00, ''],
  [20, 'TESCO STORES 2231 LONDON', -38.66, ''],
  [21, 'UBER *TRIP 9QP', -13.30, ''],
  [21, 'SQ *BLUE FERN CAFE', -3.90, ''],
  [22, 'UNIQLO REGENT ST', -44.90, ''],
  [22, 'HMRC REFUND', 312.40, ''],
  [23, 'TRAINLINE.COM', -34.70, ''],
  [23, 'YOUTUBEPREMIUM GOOGLE', -12.99, ''],
  [24, 'SAINSBURY\'S LOCAL 0812', -9.60, ''],
  [24, 'LLOYDS PHARMACY', -9.15, ''],
  [25, 'PREMIER INN 4410', -79.00, ''],
  [25, 'SQ *HALF MOON BAKERY', -9.80, ''],
  [26, 'AMZN MKTP UK*3QW7Z', -27.50, ''],
  [26, 'TFL TRAVEL CH', -6.20, ''],
  [27, 'SAINSBURYS S/MKT CAMDEN', -54.20, ''],
  [27, 'NORTHWIND MEDIA INVOICE 0042', 950, ''],
  [27, 'DISNEY PLUS', -7.99, ''],
  [28, 'SCREWFIX DIRECT', -16.48, ''],
  [28, 'PRET A MANGER 0090', -5.95, ''],
  [28, 'CO-OP GROUP 180223', -12.85, ''],
  [29, 'SMILE DENTAL CARE', -65.00, ''],
  [29, 'AMZN MKTP US*7Z1RT', -18.20, ''],
  [29, 'UBER *TRIP 3XK', -9.95, ''],
  [30, 'SQ *BLUE FERN CAFE', -4.30, ''],
  [30, 'BOOTS 1123 HIGH ST', -4.75, ''],
  [30, 'INTEREST PAID', 4.12, ''],
  [30, 'TESCO STORES 4410', -22.48, '']
];

/* ---------- State ---------- */
let state = loadState() || sampleState();
let view = {filter: 'all', query: '', selectedId: null};
let model = null;
let preds = new Map();
let flashIds = new Set();

function sampleState() {
  const rows = SAMPLE.map(([day, desc, amount, label], i) => ({
    id: i + 1,
    date: `2026-11-${String(day).padStart(2, '0')}`,
    desc,
    amount,
    label: label || null
  })).reverse();
  return {rows, threshold: 80, currency: '£'};
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.rows)) return null;
    const rows = data.rows.filter((r) => r && typeof r.desc === 'string' && Number.isFinite(r.amount))
      .map((r) => ({id: r.id, date: String(r.date || ''), desc: r.desc, amount: r.amount,
        label: CAT_IDS.includes(r.label) ? r.label : null}));
    return {rows, threshold: clampInt(data.threshold, 50, 99, 80), currency: String(data.currency || '').slice(0, 3)};
  } catch (err) {
    console.warn('Ledgerwick: could not read saved data', err);
    return null;
  }
}

function saveState() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Ledgerwick: could not save', err);
  }
}

function clampInt(v, lo, hi, fallback) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
}

/* ---------- Features ---------- */
const featureCache = new Map();

function words(desc) {
  return desc.toLowerCase().replace(/[^a-z\s]+/g, ' ').split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP.has(w));
}

function amountBucket(amount) {
  const a = Math.abs(amount);
  if (a < 10) return 'under 10';
  if (a < 30) return '10–30';
  if (a < 100) return '30–100';
  if (a < 500) return '100–500';
  return '500+';
}

/* Returns {feats: Map(feature -> weight), groups: [{label, feats: [feature]}], total} */
function featuresOf(row) {
  const key = `${row.desc}|${row.amount}`;
  if (featureCache.has(key)) return featureCache.get(key);
  const feats = new Map();
  const groups = [];
  const add = (f, w) => feats.set(f, (feats.get(f) || 0) + w);
  const seen = new Set();
  for (const w of words(row.desc)) {
    if (seen.has(w)) continue;
    seen.add(w);
    const list = [`w:${w}`];
    add(`w:${w}`, WORD_WEIGHT);
    if (w.length >= 3) {
      const padded = `^${w}$`;
      for (let i = 0; i + 3 <= padded.length; i++) {
        const tri = `t:${padded.slice(i, i + 3)}`;
        add(tri, 1);
        list.push(tri);
      }
    }
    groups.push({label: w, feats: list});
  }
  const sign = row.amount >= 0 ? 's:in' : 's:out';
  add(sign, SIGN_WEIGHT);
  groups.push({label: row.amount >= 0 ? 'money in' : 'money out', feats: [sign], meta: true});
  const bucket = `a:${amountBucket(row.amount)}`;
  add(bucket, 1);
  groups.push({label: `amount ${amountBucket(row.amount)}`, feats: [bucket], meta: true});
  let total = 0;
  feats.forEach((w) => { total += w; });
  const out = {feats, groups, total};
  featureCache.set(key, out);
  return out;
}

/* ---------- Naive Bayes ---------- */
function train(rows) {
  const counts = new Map();
  const totals = new Map();
  const docs = new Map();
  const global = new Map();
  let nDocs = 0;
  for (const row of rows) {
    if (!row.label) continue;
    const {feats, total} = featuresOf(row);
    if (!counts.has(row.label)) {
      counts.set(row.label, new Map());
      totals.set(row.label, 0);
      docs.set(row.label, 0);
    }
    const c = counts.get(row.label);
    feats.forEach((w, f) => {
      c.set(f, (c.get(f) || 0) + w);
      global.set(f, (global.get(f) || 0) + w);
    });
    totals.set(row.label, totals.get(row.label) + total);
    docs.set(row.label, docs.get(row.label) + 1);
    nDocs++;
  }
  return {counts, totals, docs, global, vocabSize: Math.max(1, global.size), nDocs};
}

function isReady(m) {
  return Boolean(m) && m.docs.size >= 2;
}

/* log P(f | cat), optionally with one training row removed (for leave-one-out) */
function logLik(m, cat, f, ex) {
  let count = m.counts.get(cat).get(f) || 0;
  let total = m.totals.get(cat);
  if (ex && ex.cat === cat) {
    count -= ex.feats.get(f) || 0;
    total -= ex.total;
  }
  return Math.log((count + ALPHA) / (total + ALPHA * m.vocabSize));
}

/* A feature nobody has labelled yet carries no evidence; skipping it avoids favouring small categories */
function known(m, f, ex) {
  const g = m.global.get(f) || 0;
  return g - (ex ? ex.feats.get(f) || 0 : 0) > 0;
}

function usedWeight(m, fx, ex) {
  let w = 0;
  fx.feats.forEach((v, f) => { if (known(m, f, ex)) w += v; });
  return w;
}

function classify(m, row, ex) {
  const fx = featuresOf(row);
  const cats = [];
  m.docs.forEach((d, cat) => {
    const docs = ex && ex.cat === cat ? d - 1 : d;
    if (docs > 0) cats.push({cat, docs});
  });
  const nDocs = ex ? m.nDocs - 1 : m.nDocs;
  const temp = Math.max(MIN_TEMP, usedWeight(m, fx, ex) / TEMP_DIV);
  const scores = cats.map(({cat, docs}) => {
    let s = Math.log((docs + 1) / (nDocs + cats.length));
    fx.feats.forEach((w, f) => { if (known(m, f, ex)) s += w * logLik(m, cat, f, ex); });
    return {cat, s: s / temp};
  });
  const max = Math.max(...scores.map((x) => x.s));
  const exps = scores.map((x) => Math.exp(x.s - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  const probs = scores.map((x, i) => ({cat: x.cat, p: exps[i] / sum})).sort((a, b) => b.p - a.p);
  return {probs, cat: probs[0].cat, p: probs[0].p, margin: probs[0].p - (probs[1] ? probs[1].p : 0)};
}

function leaveOneOut(m, rows) {
  let tested = 0;
  let correct = 0;
  for (const row of rows) {
    if (!row.label || m.docs.get(row.label) < 2) continue;
    const fx = featuresOf(row);
    const res = classify(m, row, {cat: row.label, feats: fx.feats, total: fx.total});
    tested++;
    if (res.cat === row.label) correct++;
  }
  return {tested, correct};
}

/* How much each word pushed the row towards `a` rather than `b` (in tempered log units) */
function explain(m, row, a, b) {
  const fx = featuresOf(row);
  const temp = Math.max(MIN_TEMP, usedWeight(m, fx) / TEMP_DIV);
  return fx.groups.filter((g) => g.feats.some((f) => known(m, f))).map((g) => {
    let push = 0;
    for (const f of g.feats) {
      if (!known(m, f)) continue;
      const w = fx.feats.get(f) / countIn(fx.groups, f);
      push += w * (logLik(m, a, f) - logLik(m, b, f));
    }
    return {label: g.label, meta: Boolean(g.meta), push: push / temp};
  }).sort((x, y) => Math.abs(y.push) - Math.abs(x.push)).slice(0, TOP_TOKENS);
}

function countIn(groups, f) {
  let n = 0;
  for (const g of groups) if (g.feats.includes(f)) n++;
  return n || 1;
}

/* ---------- Derived data ---------- */
function recompute() {
  const before = new Map([...preds].map(([id, r]) => [id, r.cat]));
  model = train(state.rows);
  preds = new Map();
  if (isReady(model)) {
    for (const row of state.rows) preds.set(row.id, classify(model, row));
  }
  flashIds = new Set();
  if (before.size) {
    preds.forEach((r, id) => {
      const row = rowById(id);
      if (row && !row.label && before.get(id) !== r.cat) flashIds.add(id);
    });
  }
}

function rowById(id) {
  return state.rows.find((r) => r.id === id) || null;
}

function categoryOf(row) {
  if (row.label) return {cat: row.label, mine: true};
  const p = preds.get(row.id);
  return p ? {cat: p.cat, mine: false, p: p.p} : {cat: null, mine: false};
}

/* Density-weighted uncertainty sampling: unsure rows that look like many other open rows come first */
function askRows() {
  const open = state.rows.filter((r) => !r.label);
  if (!isReady(model)) return open.slice(0, ASK_COUNT);
  const wordCount = new Map();
  const rowWords = new Map(open.map((r) => [r.id, [...new Set(words(r.desc))]]));
  rowWords.forEach((ws) => ws.forEach((w) => wordCount.set(w, (wordCount.get(w) || 0) + 1)));
  const seen = new Set();
  return open.map((r) => {
    const sim = Math.max(0, ...rowWords.get(r.id).map((w) => wordCount.get(w) - 1));
    const unsure = 1 - preds.get(r.id).margin;
    return {r, sim, score: unsure * (1 + Math.log2(1 + sim))};
  }).sort((a, b) => b.score - a.score).filter((x) => {
    const key = rowWords.get(x.r.id)[0] || x.r.desc;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, ASK_COUNT).map((x) => ({...x.r, sim: x.sim}));
}

/* First screen: a confident guess on a description the user never typed, so the Why panel has a story */
function showcaseRow() {
  if (!isReady(model)) return null;
  const typed = new Set(state.rows.filter((r) => r.label).map((r) => words(r.desc)[0]));
  const best = state.rows.filter((r) => !r.label && r.amount < 0 && preds.get(r.id).p >= 0.8 && !typed.has(words(r.desc)[0]))
    .map((r) => ({r, n: featuresOf(r).groups.filter((g) => !g.meta && g.feats.some((f) => known(model, f))).length}))
    .sort((a, b) => b.n - a.n || preds.get(b.r.id).p - preds.get(a.r.id).p)[0];
  return best ? best.r.id : null;
}

function confidentRows() {
  const thr = state.threshold / 100;
  return state.rows.filter((r) => !r.label && preds.has(r.id) && preds.get(r.id).p >= thr);
}

/* ---------- Formatting ---------- */
function money(n, withSign) {
  const abs = Math.abs(n).toLocaleString('en-GB', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const sign = withSign ? (n < 0 ? '−' : '+') : '';
  return `${sign}${state.currency}${abs}`;
}

function shortDate(raw) {
  const d = parseDate(raw);
  if (!d) return String(raw).slice(0, 10);
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]}`;
}

function parseDate(raw) {
  const s = String(raw || '').trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return safeDate(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) {
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const a = Number(m[1]);
    const b = Number(m[2]);
    return b > 12 ? safeDate(year, a, b) : safeDate(year, b, a);
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t);
}

function safeDate(y, mo, d) {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return new Date(y, mo - 1, d);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;'}[c]));
}

const pct = (p) => `${Math.round(p * 100)}%`;
const $ = (id) => document.getElementById(id);

/* ---------- Rendering ---------- */
function render() {
  renderStats();
  renderAsk();
  renderRows();
  renderWhy();
  renderBars();
  renderAccept();
}

function renderStats() {
  const total = state.rows.length;
  const labelled = state.rows.filter((r) => r.label).length;
  $('statLabelled').textContent = labelled;
  $('statLabelledSub').textContent = `of ${total} row${total === 1 ? '' : 's'}`;
  const loo = isReady(model) ? leaveOneOut(model, state.rows) : {tested: 0, correct: 0};
  $('statAcc').textContent = loo.tested ? pct(loo.correct / loo.tested) : '–';
  $('statAcc').parentElement.querySelector('.s').textContent = loo.tested
    ? `${loo.correct} of ${loo.tested} held-out labels right`
    : 'needs two labels in a category';
  $('statConf').textContent = confidentRows().length;
  $('statConfSub').textContent = `predictions at ${state.threshold}% or more`;
  const out = state.rows.filter((r) => r.amount < 0);
  const spent = out.reduce((a, r) => a + r.amount, 0);
  const cats = new Set(out.map((r) => categoryOf(r).cat).filter(Boolean));
  $('statSpent').textContent = money(spent, false);
  $('statSpentSub').textContent = `${out.length} payments in ${cats.size} categor${cats.size === 1 ? 'y' : 'ies'}`;
}

function catOptions(selected, extraFirst) {
  const opts = CATS.map((c) => `<option value="${c.id}"${c.id === selected ? ' selected' : ''}>${c.id}</option>`);
  return (extraFirst || '') + opts.join('');
}

function renderAsk() {
  const list = $('askList');
  const rows = askRows();
  if (!state.rows.length) {
    list.innerHTML = '<li class="empty">Nothing to ask yet. Import a CSV or load the sample month.</li>';
    return;
  }
  if (!rows.length) {
    list.innerHTML = '<li class="empty">Every row is labelled. Nice work: export your CSV whenever you are ready.</li>';
    return;
  }
  const ready = isReady(model);
  list.innerHTML = rows.map((r) => {
    const p = preds.get(r.id);
    const top = ready ? p.probs.slice(0, 2) : [];
    const buttons = top.map((x) => `<button type="button" class="choice" data-id="${r.id}" data-cat="${x.cat}"
      style="--c:${CAT_COLOR[x.cat]}">${x.cat}<small>${pct(x.p)}</small></button>`).join('');
    const alike = r.sim ? ` · ${r.sim} similar row${r.sim === 1 ? '' : 's'}` : '';
    const why = ready ? `torn between ${top.map((x) => x.cat).join(' and ')}${alike}` : 'label rows in two categories to start predicting';
    return `<li class="ask-item">
      <div style="min-width:0"><div class="ask-desc" title="${esc(r.desc)}">${esc(r.desc)}</div>
      <div class="ask-meta">${esc(shortDate(r.date))} · ${why}</div></div>
      <span class="ask-amt">${money(r.amount, true)}</span>
      <div class="ask-choices">${buttons}
        <select data-id="${r.id}" class="ask-select" aria-label="Choose a category for ${esc(r.desc)}">
          ${catOptions(null, `<option value="">${ready ? 'Something else…' : 'Choose category…'}</option>`)}
        </select>
      </div></li>`;
  }).join('');
}

function visibleRows() {
  const q = view.query.trim().toLowerCase();
  const thr = UNSURE_BELOW;
  return state.rows.filter((r) => {
    if (q && !r.desc.toLowerCase().includes(q)) return false;
    const p = preds.get(r.id);
    if (view.filter === 'labelled') return Boolean(r.label);
    if (view.filter === 'predicted') return !r.label;
    if (view.filter === 'unsure') return !r.label && (!p || p.p < thr);
    return true;
  });
}

function renderRows() {
  const list = $('rows');
  const note = $('rowsNote');
  if (!state.rows.length) {
    list.innerHTML = `<li class="empty" style="padding:18px 6px">No transactions yet.
      <button type="button" class="btn" data-act="sample">Load sample month</button>
      <button type="button" class="btn primary" data-act="import">Import CSV</button></li>`;
    note.textContent = '';
    return;
  }
  const rows = visibleRows();
  const shown = rows.slice(0, MAX_RENDER);
  list.innerHTML = shown.map(rowHtml).join('') || '<li class="empty" style="padding:14px 6px">No rows match this filter.</li>';
  const ready = isReady(model);
  const parts = [];
  if (rows.length > shown.length) parts.push(`Showing ${shown.length} of ${rows.length} rows; search to narrow down.`);
  else parts.push(`${rows.length} row${rows.length === 1 ? '' : 's'} shown.`);
  if (!ready) parts.push('Label rows from at least two categories and predictions will appear.');
  note.textContent = parts.join(' ');
}

function rowHtml(r) {
  const c = categoryOf(r);
  const color = c.cat ? CAT_COLOR[c.cat] : '#8A8174';
  const sel = view.selectedId === r.id ? ' sel' : '';
  const flash = flashIds.has(r.id) ? ' flash' : '';
  let chipClass = 'chip none';
  let first = '<option value="" selected>Choose…</option>';
  if (c.mine) {
    chipClass = 'chip';
    first = '<option value="__clear">Clear my label</option>';
  } else if (c.cat) {
    chipClass = 'chip pred';
    first = `<option value="" selected>${c.cat}?</option>`;
  }
  const conf = c.mine
    ? '<span class="conf mine"><span>✓ yours</span></span>'
    : c.cat
      ? `<span class="conf${c.p < UNSURE_BELOW ? ' low' : ''}" style="--c:${color}"><span class="track"><span class="fill" style="width:${pct(c.p)}"></span></span><span>${pct(c.p)}</span></span>`
      : '<span class="conf"><span>–</span></span>';
  return `<li class="row${sel}${flash}" data-id="${r.id}">
    <span class="d">${esc(shortDate(r.date))}</span>
    <button type="button" class="desc" data-id="${r.id}" title="${esc(r.desc)}" aria-pressed="${view.selectedId === r.id}">${esc(r.desc)}</button>
    <span class="num amt${r.amount >= 0 ? ' in' : ''}">${money(r.amount, true)}</span>
    <span class="cat"><select class="${chipClass}" data-id="${r.id}" style="--c:${color}" aria-label="Category for ${esc(r.desc)}">
      ${catOptions(c.mine ? c.cat : null, first)}</select></span>
    ${conf}
  </li>`;
}

function renderWhy() {
  const body = $('whyBody');
  const row = rowById(view.selectedId);
  if (!state.rows.length || !row) {
    body.innerHTML = '<p class="hint">Select a transaction to see how the model scored it.</p>';
    return;
  }
  const head = `<p class="why-desc">${esc(row.desc)}${row.label ? '<span class="mine-badge">labelled by you</span>' : ''}</p>
    <p class="why-sub">${esc(shortDate(row.date))} · ${money(row.amount, true)}</p>`;
  if (!isReady(model)) {
    body.innerHTML = `${head}<p class="hint">Label at least one row in two different categories and the model will explain its guesses here.</p>`;
    return;
  }
  const p = preds.get(row.id);
  const top = p.probs.slice(0, 4);
  const a = p.probs[0].cat;
  const b = p.probs[1] ? p.probs[1].cat : a;
  const probs = top.map((x) => `<li class="prob" style="--c:${CAT_COLOR[x.cat]}"><b>${x.cat}</b>
    <span class="track"><span class="fill" style="width:${(x.p * 100).toFixed(1)}%"></span></span><span>${pct(x.p)}</span></li>`).join('');
  const toks = a === b ? [] : explain(model, row, a, b);
  const maxAbs = Math.max(0.01, ...toks.map((t) => Math.abs(t.push)));
  const tokHtml = toks.map((t) => {
    const w = (Math.abs(t.push) / maxAbs) * 50;
    const cls = t.push >= 0 ? 'pos' : 'neg';
    const label = t.meta ? `<em>${esc(t.label)}</em>` : `<code>${esc(t.label)}</code>`;
    return `<li class="tok" style="--c:${CAT_COLOR[a]};--c2:${CAT_COLOR[b]}">${label}
      <span class="axis"><span class="bar ${cls}" style="width:${w.toFixed(1)}%"></span></span>
      <span>${t.push >= 0 ? '+' : '−'}${Math.abs(t.push).toFixed(1)}</span></li>`;
  }).join('');
  const unseen = featuresOf(row).groups.filter((g) => !g.meta && !g.feats.some((f) => known(model, f))).map((g) => g.label);
  const unseenNote = unseen.length
    ? `<p class="hint" style="margin:10px 0 0">New to the model: ${unseen.map((w) => `<code>${esc(w)}</code>`).join(' ')}. No labelled row contains ${unseen.length === 1 ? 'it' : 'them'} yet, so ${unseen.length === 1 ? 'it casts' : 'they cast'} no vote.</p>`
    : '';
  const verdict = row.label && row.label !== a
    ? `<p class="hint" style="margin:0 0 10px">You chose <b>${row.label}</b>; the model still leans ${a}. More examples will fix that.</p>`
    : '';
  body.innerHTML = `${head}${verdict}<ul class="probs">${probs}</ul>
    ${toks.length ? `<p class="tok-head">Evidence: which words pushed it to <b style="color:${CAT_COLOR[a]}">${a}</b> rather than <b style="color:${CAT_COLOR[b]}">${b}</b></p>
    <ul class="toks">${tokHtml}</ul>
    <div class="why-legend"><span>← ${b}</span><span>${a} →</span></div>` : ''}${unseenNote}`;
}

function renderBars() {
  const totals = new Map();
  for (const r of state.rows) {
    if (r.amount >= 0) continue;
    const c = categoryOf(r);
    const key = c.cat || 'Unsorted';
    const t = totals.get(key) || {mine: 0, pred: 0};
    const amt = Math.abs(r.amount);
    totals.set(key, c.mine ? {mine: t.mine + amt, pred: t.pred} : {mine: t.mine, pred: t.pred + amt});
  }
  const list = [...totals].map(([cat, t]) => ({cat, ...t, sum: t.mine + t.pred})).sort((x, y) => y.sum - x.sum);
  const max = Math.max(1, ...list.map((x) => x.sum));
  $('bars').innerHTML = list.length ? list.map((x) => {
    const color = CAT_COLOR[x.cat] || '#8A8174';
    return `<li style="--c:${color}"><b>${esc(x.cat)}</b>
      <span class="track" role="img" aria-label="${esc(x.cat)}: ${money(x.mine)} labelled, ${money(x.pred)} predicted">
        <span class="solid" style="width:${(x.mine / max * 100).toFixed(2)}%"></span>
        <span class="hatch" style="width:${(x.pred / max * 100).toFixed(2)}%"></span></span>
      <span>${money(x.sum)}</span></li>`;
  }).join('') : '<li class="empty">No money out yet.</li>';
}

function renderAccept() {
  const n = confidentRows().length;
  $('thresholdOut').textContent = `${state.threshold}%`;
  $('threshold').value = state.threshold;
  const btn = $('acceptBtn');
  btn.textContent = `Accept ${n} confident`;
  btn.disabled = n === 0;
}

/* ---------- Actions ---------- */
function commit(opts) {
  const keepFocus = captureFocus();
  saveState();
  recompute();
  if (!rowById(view.selectedId)) view.selectedId = defaultSelection();
  if (opts && opts.selectNext) view.selectedId = defaultSelection();
  render();
  restoreFocus(keepFocus);
}

function defaultSelection() {
  const ask = askRows();
  if (ask.length) return ask[0].id;
  return state.rows.length ? state.rows[0].id : null;
}

function setLabel(id, value, fromAsk) {
  const label = CAT_IDS.includes(value) ? value : null;
  if (value === '' && !fromAsk) return;
  state = {...state, rows: state.rows.map((r) => (r.id === id ? {...r, label} : r))};
  if (!fromAsk) view.selectedId = id;
  commit({selectNext: fromAsk});
}

function acceptConfident() {
  const ids = new Set(confidentRows().map((r) => r.id));
  if (!ids.size) return;
  state = {...state, rows: state.rows.map((r) => (ids.has(r.id) ? {...r, label: preds.get(r.id).cat} : r))};
  commit({selectNext: true});
  $('rowsNote').textContent = `Accepted ${ids.size} prediction${ids.size === 1 ? '' : 's'} as labels.`;
}

function select(id) {
  view.selectedId = id;
  document.querySelectorAll('.rows .row').forEach((li) => {
    const on = Number(li.dataset.id) === id;
    li.classList.toggle('sel', on);
    const b = li.querySelector('.desc');
    if (b) b.setAttribute('aria-pressed', String(on));
  });
  renderWhy();
}

function captureFocus() {
  const el = document.activeElement;
  if (!el || !el.dataset || !el.dataset.id) return null;
  return {cls: el.classList.contains('desc') ? 'desc' : el.tagName === 'SELECT' && el.classList.contains('chip') ? 'chip' : null, id: el.dataset.id};
}

function restoreFocus(f) {
  if (!f || !f.cls) return;
  const el = document.querySelector(`.rows .${f.cls}[data-id="${f.id}"]`);
  if (el) el.focus({preventScroll: true});
}

function resetSample() {
  if (!window.confirm('Replace everything with the sample month? Your labels will be lost.')) return;
  state = sampleState();
  view = {...view, filter: 'all', query: ''};
  $('search').value = '';
  setFilter('all');
  preds = new Map();
  commit({selectNext: true});
}

function setFilter(f) {
  view.filter = f;
  document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.filter === f)));
}

/* ---------- CSV ---------- */
function detectDelimiter(text) {
  const line = text.split(/\r?\n/).find((l) => l.trim()) || '';
  const counts = [',', ';', '\t'].map((d) => ({d, n: line.split(d).length}));
  return counts.sort((a, b) => b.n - a.n)[0].d;
}

function parseCSV(text) {
  const d = detectDelimiter(text);
  const out = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === d) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); out.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  return out.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c));
}

function parseAmount(raw) {
  let s = String(raw || '').trim();
  if (!s) return NaN;
  const neg = /^\(.*\)$/.test(s) || /\bDR$/i.test(s) || /^-/.test(s) || /-$/.test(s);
  s = s.replace(/[^\d.,]/g, '');
  if (/,\d{1,2}$/.test(s) && !/\.\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = parseFloat(s);
  if (!Number.isFinite(n)) return NaN;
  return neg ? -Math.abs(n) : n;
}

const isDateLike = (s) => /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}/.test(s) || (/[a-z]{3}/i.test(s) && !Number.isNaN(Date.parse(s)) && /\d/.test(s));
const isNumLike = (s) => /^[-+(]?\s*[£$€]?\s*[\d.,]+\)?\s*(CR|DR)?$/i.test(s) && /\d/.test(s);

function findColumns(table) {
  const header = table[0].map((h) => h.toLowerCase());
  const hasHeader = header.some((h) => /[a-z]/.test(h)) && !header.some((h) => isDateLike(h) || isNumLike(h));
  const pick = (re) => header.findIndex((h) => re.test(h));
  if (hasHeader) {
    const cols = {
      date: pick(/date|posted|time/),
      desc: [/desc/, /details|narrative|memo/, /payee|merchant|counterparty/, /name|reference|transaction/]
        .map(pick).find((i) => i >= 0),
      amount: pick(/^amount|amount|value|amt|sum/),
      debit: pick(/debit|paid out|money out|withdraw|outflow/),
      credit: pick(/credit|paid in|money in|deposit|inflow/)
    };
    if (cols.desc === undefined) cols.desc = -1;
    return {...cols, start: 1};
  }
  return {...inferColumns(table), start: 0};
}

function inferColumns(table) {
  const sample = table.slice(0, 30);
  const width = Math.max(...sample.map((r) => r.length));
  const stats = Array.from({length: width}, (_, c) => {
    const vals = sample.map((r) => r[c] || '');
    return {
      c,
      date: vals.filter(isDateLike).length,
      num: vals.filter(isNumLike).length,
      len: vals.reduce((a, v) => a + (/[a-z]/i.test(v) ? v.length : 0), 0)
    };
  });
  const byDate = [...stats].sort((a, b) => b.date - a.date)[0];
  const date = byDate && byDate.date ? byDate.c : -1;
  const nums = stats.filter((s) => s.c !== date && s.num > sample.length / 2);
  const amount = nums.length ? nums[nums.length > 1 ? nums.length - 2 : 0].c : -1;
  const text = stats.filter((s) => s.c !== date && s.c !== amount).sort((a, b) => b.len - a.len)[0];
  return {date, desc: text ? text.c : -1, amount, debit: -1, credit: -1};
}

function rowsFromCSV(text, startId) {
  const table = parseCSV(text);
  if (!table.length) throw new Error('That CSV is empty.');
  const cols = findColumns(table);
  if (cols.desc < 0) throw new Error('Could not find a description column. Add a header such as "Description".');
  if (cols.amount < 0 && cols.debit < 0 && cols.credit < 0) throw new Error('Could not find an amount column. Add a header such as "Amount".');
  const rows = [];
  let skipped = 0;
  let currency = '';
  for (const r of table.slice(cols.start)) {
    const desc = (r[cols.desc] || '').replace(/\s+/g, ' ').trim().slice(0, 140);
    let amount = cols.amount >= 0 ? parseAmount(r[cols.amount]) : NaN;
    if (Number.isNaN(amount) && (cols.debit >= 0 || cols.credit >= 0)) {
      const debit = Math.abs(parseAmount(r[cols.debit]) || 0);
      const credit = Math.abs(parseAmount(r[cols.credit]) || 0);
      amount = debit || credit ? credit - debit : NaN;
    }
    if (!desc || !Number.isFinite(amount)) { skipped++; continue; }
    const sym = (r[cols.amount] || r[cols.debit] || r[cols.credit] || '').match(/[£$€]/);
    if (sym && !currency) currency = sym[0];
    if (rows.length >= MAX_IMPORT) { skipped++; continue; }
    rows.push({id: startId + rows.length, date: cols.date >= 0 ? (r[cols.date] || '') : '', desc, amount: Math.round(amount * 100) / 100, label: null});
  }
  return {rows, skipped, currency};
}

function exportCSV() {
  const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const lines = [['Date', 'Description', 'Amount', 'Category', 'Source', 'Confidence'].join(',')];
  for (const r of state.rows) {
    const c = categoryOf(r);
    const source = c.mine ? 'you' : c.cat ? 'model' : '';
    const conf = c.mine ? '' : c.cat ? (c.p * 100).toFixed(0) + '%' : '';
    lines.push([q(r.date), q(r.desc), r.amount.toFixed(2), q(c.cat || ''), source, conf].join(','));
  }
  const blob = new Blob([lines.join('\n') + '\n'], {type: 'text/csv'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'ledgerwick-categorised.csv';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
}

/* ---------- Import dialog ---------- */
function openImport() {
  $('importMsg').textContent = '';
  $('importFile').value = '';
  const dlg = $('importDialog');
  if (typeof dlg.showModal === 'function') dlg.showModal();
  else dlg.setAttribute('open', '');
  $('importText').focus();
}

function closeImport() {
  const dlg = $('importDialog');
  if (typeof dlg.close === 'function') dlg.close();
  else dlg.removeAttribute('open');
}

function doImport(ev) {
  ev.preventDefault();
  const text = $('importText').value;
  const msg = $('importMsg');
  if (!text.trim()) { msg.textContent = 'Paste some CSV text or choose a file first.'; return; }
  const keep = $('importKeep').checked;
  const startId = keep ? Math.max(0, ...state.rows.map((r) => r.id)) + 1 : 1;
  try {
    const res = rowsFromCSV(text, startId);
    if (!res.rows.length) { msg.textContent = `No usable rows found (${res.skipped} skipped). Check the description and amount columns.`; return; }
    const base = keep ? state.rows : [];
    state = {...state, rows: [...base, ...res.rows].slice(0, MAX_IMPORT), currency: res.currency || (keep ? state.currency : '')};
    closeImport();
    setFilter('all');
    commit({selectNext: true});
    $('rowsNote').textContent = `Imported ${res.rows.length} row${res.rows.length === 1 ? '' : 's'}${res.skipped ? `, skipped ${res.skipped} without a description or amount` : ''}.`;
  } catch (err) {
    console.warn('Ledgerwick import failed', err);
    msg.textContent = err.message || 'Could not read that CSV.';
  }
}

async function readFile() {
  const file = $('importFile').files[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { $('importMsg').textContent = 'That file is over 5 MB. Export a shorter date range.'; return; }
  try {
    $('importText').value = await file.text();
    $('importMsg').textContent = '';
  } catch (err) {
    console.warn('Ledgerwick could not read file', err);
    $('importMsg').textContent = 'Could not read that file.';
  }
}

/* ---------- Events ---------- */
function bind() {
  $('rows').addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]');
    if (act) { act.dataset.act === 'sample' ? loadSampleNow() : openImport(); return; }
    if (e.target.closest('select')) return;
    const li = e.target.closest('.row');
    if (li) select(Number(li.dataset.id));
  });
  $('rows').addEventListener('change', (e) => {
    const s = e.target.closest('select.chip');
    if (s) setLabel(Number(s.dataset.id), s.value, false);
  });
  $('askList').addEventListener('click', (e) => {
    const b = e.target.closest('.choice');
    if (b) setLabel(Number(b.dataset.id), b.dataset.cat, true);
  });
  $('askList').addEventListener('change', (e) => {
    const s = e.target.closest('.ask-select');
    if (s && s.value) setLabel(Number(s.dataset.id), s.value, true);
  });
  document.querySelector('.tabs').addEventListener('click', (e) => {
    const t = e.target.closest('.tab');
    if (!t) return;
    setFilter(t.dataset.filter);
    renderRows();
  });
  $('search').addEventListener('input', (e) => { view.query = e.target.value; renderRows(); });
  $('threshold').addEventListener('input', (e) => {
    state = {...state, threshold: clampInt(e.target.value, 50, 99, 80)};
    renderAccept();
    renderStats();
    saveState();
  });
  $('acceptBtn').addEventListener('click', acceptConfident);
  $('exportBtn').addEventListener('click', exportCSV);
  $('importBtn').addEventListener('click', openImport);
  $('resetBtn').addEventListener('click', resetSample);
  $('importCancel').addEventListener('click', closeImport);
  $('importForm').addEventListener('submit', doImport);
  $('importFile').addEventListener('change', readFile);
}

function loadSampleNow() {
  state = sampleState();
  commit({selectNext: true});
}

function init() {
  bind();
  recompute();
  flashIds = new Set();
  view.selectedId = showcaseRow() || defaultSelection();
  render();
}

init();
