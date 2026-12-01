'use strict';

/* ==========================================================================
   Tallyknot: settle a group's debts in the fewest possible payments.
   Money is always integer cents. The optimal plan comes from a bitmask DP that
   maximises the number of zero-sum groups: n people in g groups need n - g payments.
   ========================================================================== */

const STORAGE_KEY = 'tallyknot.v1';
const EXACT_LIMIT = 20;          // max active people for the exact 2^n solver
const MAX_CENTS = 100000000;     // 1,000,000.00 per expense
const MAX_NAME = 24;
const MAX_SHARES = 99;
const GROUP_COLORS = ['#3B6FD9', '#E0A526', '#8C4FD1', '#2F9DA8', '#D14F8C', '#6E8B2F'];
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const SAMPLE_PEOPLE = ['Ana', 'Ben', 'Cleo', 'Dev', 'Eli', 'Fay', 'Gus', 'Hana'];
// [what, amount, payer index, participant indexes (null = everyone), shares (optional)]
const SAMPLE_EXPENSES = [
  ['Cabin, two nights', 600, 0, null],
  ['Big grocery run', 240, 2, null],
  ['Kayak hire', 320, 3, null],
  ['Dinner at the pier', 360, 6, null],
  ['Firewood and ice', 80, 1, null],
  ['Fuel, Fay\'s car', 90, 5, [0, 5, 7]],
  ['Fuel, Eli\'s van', 105, 4, [2, 4, 6]],
  ['Lighthouse tickets', 66, 7, [0, 5, 7]],
  ['Wine and cheese', 72, 2, [2, 4, 6], [1, 2, 1]],
  ['Late-night pizza', 34, 1, [1, 3]]
];

/* ---------- state ---------- */

let uid = 0;
const newId = (prefix) => `${prefix}${Date.now().toString(36)}${(uid++).toString(36)}`;

function sampleState() {
  const people = SAMPLE_PEOPLE.map((name, i) => ({id: `p${i}`, name}));
  const expenses = SAMPLE_EXPENSES.map(([what, amount, payer, who, weights], i) => {
    const members = who || people.map((_, j) => j);
    const shares = Object.fromEntries(members.map((m, k) => [people[m].id, weights ? weights[k] : 1]));
    return {id: `e${i}`, what, cents: amount * 100, payer: people[payer].id, split: weights ? 'shares' : 'equal', shares};
  }).map((e) => ({...e, shares: Object.fromEntries(Object.entries(e.shares).filter(([, s]) => s > 0))}));
  return {trip: 'Cabin weekend', currency: '€', people, expenses, paid: {}, view: 'after'};
}

function blankState() {
  return {trip: 'New trip', currency: '€', people: [{id: newId('p'), name: 'You'}], expenses: [], paid: {}, view: 'after'};
}

function isValidState(s) {
  return s && Array.isArray(s.people) && Array.isArray(s.expenses) && typeof s.currency === 'string'
    && s.people.every((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
    && s.expenses.every((e) => e && Number.isInteger(e.cents) && e.cents > 0 && typeof e.payer === 'string' && e.shares && typeof e.shares === 'object');
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return sampleState();
    const parsed = JSON.parse(raw);
    return isValidState(parsed) ? {paid: {}, view: 'after', trip: 'Trip', ...parsed} : sampleState();
  } catch (err) {
    console.warn('Tallyknot: could not read saved data, loading the sample.', err);
    return sampleState();
  }
}

let state = loadState();

function setState(patch) {
  state = {...state, ...patch};
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Tallyknot: could not save.', err);
  }
  renderAll();
}

/* ---------- money ---------- */

function parseCents(text) {
  const clean = String(text).replace(/[\s,]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return NaN;
  const [whole, frac = ''] = clean.split('.');
  return Number(whole) * 100 + Number((frac + '00').slice(0, 2));
}

function fmt(cents, signed = false) {
  const abs = Math.abs(cents);
  const body = `${Math.floor(abs / 100).toLocaleString('en-US')}.${String(abs % 100).padStart(2, '0')}`;
  const sign = cents < 0 ? '−' : (signed && cents > 0 ? '+' : '');
  return `${sign}${state.currency}${body}`;
}

/* ---------- core algorithms ---------- */

/** Split an expense into integer cents per person; remainders go to the largest fractions, then list order. */
function shareCents(expense) {
  const entries = Object.entries(expense.shares).filter(([, s]) => s > 0);
  const total = entries.reduce((a, [, s]) => a + s, 0);
  if (!total) return {};
  const raw = entries.map(([id, s], i) => {
    const exact = expense.cents * s;
    return {id, i, base: Math.floor(exact / total), frac: exact % total};
  });
  let left = expense.cents - raw.reduce((a, r) => a + r.base, 0);
  const order = [...raw].sort((a, b) => b.frac - a.frac || a.i - b.i);
  const extra = new Set();
  for (const r of order) {
    if (left <= 0) break;
    extra.add(r.id);
    left -= 1;
  }
  return Object.fromEntries(raw.map((r) => [r.id, r.base + (extra.has(r.id) ? 1 : 0)]));
}

/** Net balance per person: paid minus owed. Positive = is owed money. */
function balances(people, expenses) {
  const bal = Object.fromEntries(people.map((p) => [p.id, 0]));
  for (const e of expenses) {
    if (!(e.payer in bal)) continue;
    bal[e.payer] += e.cents;
    for (const [id, c] of Object.entries(shareCents(e))) if (id in bal) bal[id] -= c;
  }
  return bal;
}

/** "Everyone pays back whoever paid", netted per pair. */
function naiveEdges(people, expenses) {
  const owe = new Map();
  const key = (a, b) => `${a}|${b}`;
  for (const e of expenses) {
    for (const [id, c] of Object.entries(shareCents(e))) {
      if (id === e.payer) continue;
      owe.set(key(id, e.payer), (owe.get(key(id, e.payer)) || 0) + c);
    }
  }
  const edges = [];
  const ids = people.map((p) => p.id);
  ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => {
    const net = (owe.get(key(a, b)) || 0) - (owe.get(key(b, a)) || 0);
    if (net > 0) edges.push({from: a, to: b, cents: net});
    if (net < 0) edges.push({from: b, to: a, cents: -net});
  }));
  return edges;
}

/** Largest debtor pays largest creditor until everyone is square. */
function greedySettle(entries) {
  const items = entries.map(([id, c]) => ({id, c}));
  const out = [];
  for (;;) {
    const cred = items.reduce((m, x) => (x.c > (m ? m.c : 0) ? x : m), null);
    const debt = items.reduce((m, x) => (x.c < (m ? m.c : 0) ? x : m), null);
    if (!cred || !debt) return out;
    const amt = Math.min(cred.c, -debt.c);
    out.push({from: debt.id, to: cred.id, cents: amt});
    cred.c -= amt;
    debt.c += amt;
  }
}

/** Exact minimum transfers via max zero-sum partition (bitmask DP). */
function optimalSettle(entries) {
  const n = entries.length;
  if (n === 0) return {transfers: [], groups: [], exact: true};
  if (n > EXACT_LIMIT) return {transfers: greedySettle(entries), groups: [entries.map(([id]) => id)], exact: false};
  const size = 1 << n;
  const sum = new Float64Array(size);
  const dp = new Int8Array(size);
  for (let mask = 1; mask < size; mask++) {
    const low = mask & -mask;
    sum[mask] = sum[mask ^ low] + entries[31 - Math.clz32(low)][1];
    let best = 0;
    for (let rest = mask; rest; rest &= rest - 1) {
      const v = dp[mask ^ (rest & -rest)];
      if (v > best) best = v;
    }
    dp[mask] = best + (sum[mask] === 0 ? 1 : 0);
  }
  const zeroMasks = [];
  let mask = size - 1;
  while (mask) {
    const hit = sum[mask] === 0 ? 1 : 0;
    if (hit) zeroMasks.push(mask);
    let next = 0;
    for (let rest = mask; rest; rest &= rest - 1) {
      const cand = mask ^ (rest & -rest);
      if (dp[cand] + hit === dp[mask]) { next = cand; break; }
    }
    mask = next;
  }
  const groups = zeroMasks.map((m, k) => m & ~(zeroMasks[k + 1] || 0))
    .map((g) => entries.filter((_, i) => g & (1 << i)));
  const transfers = groups.flatMap((g) => greedySettle(g));
  return {transfers, groups: groups.map((g) => g.map(([id]) => id)), exact: true};
}

/** Everything derived from the state, computed once per render. */
function analyse(s) {
  const bal = balances(s.people, s.expenses);
  const active = Object.entries(bal).filter(([, c]) => c !== 0);
  const naive = naiveEdges(s.people, s.expenses);
  const greedy = greedySettle(active);
  const best = optimalSettle(active);
  const spent = s.expenses.reduce((a, e) => a + e.cents, 0);
  const moved = best.transfers.reduce((a, t) => a + t.cents, 0);
  const groupOf = {};
  best.groups.forEach((g, gi) => g.forEach((id) => { groupOf[id] = gi; }));
  return {bal, active, naive, greedy, best, spent, moved, groupOf};
}

/* ---------- DOM helpers ---------- */

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const nameOf = (id) => (state.people.find((p) => p.id === id) || {name: '?'}).name;
const SVG_NS = 'http://www.w3.org/2000/svg';
let toastTimer = 0;

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function tick(el, value) {
  const from = Number(el.dataset.v || 0);
  el.dataset.v = value;
  if (REDUCED_MOTION || from === value) { el.textContent = value; return; }
  const start = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - start) / 500);
    el.textContent = Math.round(from + (value - from) * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---------- render: scoreboard ---------- */

function renderScore(a) {
  tick($('#s-naive'), a.naive.length);
  tick($('#s-greedy'), a.greedy.length);
  tick($('#s-best'), a.best.transfers.length);
  $('#s-spent').textContent = fmt(a.spent);
  $('#s-moved').textContent = `${fmt(a.moved)} changes hands`;
  const saved = a.naive.length - a.best.transfers.length;
  $('#s-saved').textContent = saved > 0 ? `${saved} fewer than paying back every receipt` : 'Nothing to simplify yet';
  $('#s-greedy-note').textContent = a.greedy.length > a.best.transfers.length
    ? `${a.greedy.length - a.best.transfers.length} more than optimal` : 'matches optimal here';
}

/* ---------- render: graph ---------- */

function graphSize() {
  const w = Math.round(Math.min(960, Math.max(300, $('#graph-wrap').clientWidth || 600)));
  return {w, h: Math.round(w < 480 ? w * 1.2 : Math.min(440, Math.max(380, w * 0.55)))};
}

/** Order people by group; inside a group the biggest balance sits in the middle so its arrows fan out. */
function circleOrder(a) {
  const byGroup = new Map();
  for (const p of state.people) {
    const g = a.groupOf[p.id] ?? 99;
    byGroup.set(g, [...(byGroup.get(g) || []), p]);
  }
  return [...byGroup.keys()].sort((x, y) => x - y).flatMap((g) => {
    const members = [...byGroup.get(g)].sort((p, q) => Math.abs(a.bal[q.id]) - Math.abs(a.bal[p.id]));
    return members.reduce((row, p, i) => (i % 2 ? [p, ...row] : [...row, p]), []);
  });
}

function layout(a, w, h) {
  const order = circleOrder(a);
  const maxAbs = Math.max(1, ...Object.values(a.bal).map(Math.abs));
  const n = order.length;
  const rx = w / 2 - (w < 480 ? 74 : 130);
  const ry = h / 2 - (w < 480 ? 56 : 62);
  return Object.fromEntries(order.map((p, i) => {
    const ang = -Math.PI / 2 + (i / Math.max(1, n)) * Math.PI * 2;
    const r = (w < 480 ? 12 : 15) + Math.sqrt(Math.abs(a.bal[p.id]) / maxAbs) * (w < 480 ? 9 : 19);
    return [p.id, {x: w / 2 + rx * Math.cos(ang), y: h / 2 - 6 + ry * Math.sin(ang), r, ang}];
  }));
}

function edgePath(p, q, bend) {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  const sx = p.x + ux * (p.r + 3);
  const sy = p.y + uy * (p.r + 3);
  const ex = q.x - ux * (q.r + 9);
  const ey = q.y - uy * (q.r + 9);
  const cx = (sx + ex) / 2 - uy * d * bend;
  const cy = (sy + ey) / 2 + ux * d * bend;
  return {d: `M${sx.toFixed(1)},${sy.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`,
    mx: (sx + 2 * cx + ex) / 4, my: (sy + 2 * cy + ey) / 4, len: d * 1.15};
}

let lastGraphSig = '';

function renderGraph(a) {
  const svg = $('#graph');
  const {w, h} = graphSize();
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const pos = layout(a, w, h);
  const after = state.view === 'after';
  const edges = after ? a.best.transfers : a.naive;
  const edgeLayer = svg.querySelector('.edges');
  const labelLayer = svg.querySelector('.labels');
  const nodeLayer = svg.querySelector('.nodes');
  const stagger = after ? 110 : 18;
  const sig = `${state.view}:${edges.map((e) => payKey(e)).join(',')}`;
  svg.classList.toggle('no-anim', sig === lastGraphSig);
  lastGraphSig = sig;
  edgeLayer.innerHTML = edges.map((e, i) => {
    const g = edgePath(pos[e.from], pos[e.to], after ? 0.12 : 0.08);
    const paid = after && state.paid[payKey(e)];
    return `<path class="edge ${after ? 'edge-best' : 'edge-naive'}${paid ? ' is-paid' : ''}" d="${g.d}"
      style="--len:${g.len.toFixed(0)};animation-delay:${i * stagger}ms" marker-end="url(#${after ? 'arrow-best' : 'arrow-naive'})"/>`;
  }).join('');
  labelLayer.innerHTML = after ? edges.map((e, i) => {
    const g = edgePath(pos[e.from], pos[e.to], 0.12);
    const text = w < 480 ? fmt(e.cents).replace(/\.00$/, '') : fmt(e.cents);
    const tw = text.length * 7.4 + 12;
    return `<g class="edge-label" style="animation-delay:${i * stagger + 380}ms" transform="translate(${g.mx.toFixed(1)},${g.my.toFixed(1)})">
      <rect x="${-tw / 2}" y="-11" width="${tw}" height="22" rx="11"/><text y="4.5">${esc(text)}</text></g>`;
  }).join('') : '';
  const seen = new Set();
  for (const p of state.people) {
    seen.add(p.id);
    let node = nodeLayer.querySelector(`[data-id="${CSS.escape(p.id)}"]`);
    if (!node) {
      node = document.createElementNS(SVG_NS, 'g');
      node.setAttribute('class', 'node');
      node.dataset.id = p.id;
      nodeLayer.appendChild(node);
    }
    const q = pos[p.id];
    const b = a.bal[p.id];
    const gi = a.groupOf[p.id];
    const ring = after && gi !== undefined && a.best.exact ? GROUP_COLORS[gi % GROUP_COLORS.length] : 'transparent';
    const side = Math.abs(Math.cos(q.ang)) > 0.55 ? Math.sign(Math.cos(q.ang)) : 0;
    const below = Math.sin(q.ang) > -0.3;
    const tx = side * (q.r + 10);
    const anchor = side > 0 ? 'start' : side < 0 ? 'end' : 'middle';
    const nmY = side ? -2 : (below ? q.r + 20 : -q.r - 22);
    const amY = side ? 14 : (below ? q.r + 35 : -q.r - 8);
    node.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px)`;
    node.innerHTML = `<circle class="ring" r="${(q.r + 6).toFixed(1)}" style="stroke:${ring}"/>
      <circle class="dot ${b > 0 ? 'pos' : b < 0 ? 'neg' : 'zero'}" r="${q.r.toFixed(1)}"/>
      <text class="initial" y="5">${esc(p.name.slice(0, 2))}</text>
      <text class="nm" x="${tx.toFixed(1)}" y="${nmY.toFixed(1)}" style="text-anchor:${anchor}">${esc(p.name)}</text>
      <text class="amt ${b > 0 ? 'pos' : b < 0 ? 'neg' : ''}" x="${tx.toFixed(1)}" y="${amY.toFixed(1)}" style="text-anchor:${anchor}">${esc(w < 480 ? fmt(b, true).replace(/\.00$/, '') : fmt(b, true))}</text>`;
  }
  nodeLayer.querySelectorAll('.node').forEach((el) => { if (!seen.has(el.dataset.id)) el.remove(); });
  $('#graph-empty').hidden = a.active.length > 0;
  $('#graph-caption').textContent = after
    ? `${a.best.transfers.length} payment${a.best.transfers.length === 1 ? '' : 's'} settle everything. Rings mark groups whose debts cancel out.`
    : `${a.naive.length} payment${a.naive.length === 1 ? '' : 's'} if everyone pays back each payer, netted per pair.`;
  document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === state.view)));
}

/* ---------- render: plan, balances, proof ---------- */

const payKey = (t) => `${t.from}>${t.to}>${t.cents}`;

function renderPlan(a) {
  const list = $('#plan');
  const ts = a.best.transfers;
  const done = ts.filter((t) => state.paid[payKey(t)]).length;
  $('#plan-progress').textContent = ts.length ? `${done} of ${ts.length} paid` : '';
  list.innerHTML = ts.length ? ts.map((t, i) => {
    const k = payKey(t);
    const color = a.best.exact ? GROUP_COLORS[(a.groupOf[t.from] || 0) % GROUP_COLORS.length] : '#5D6577';
    return `<li class="${state.paid[k] ? 'is-paid' : ''}" style="--g:${color}">
      <input type="checkbox" id="pay-${i}" data-pay="${esc(k)}" ${state.paid[k] ? 'checked' : ''}>
      <label for="pay-${i}"><span class="who">${esc(nameOf(t.from))}</span><span class="arrow" aria-hidden="true">→</span><span class="sr">pays</span><span class="who">${esc(nameOf(t.to))}</span></label>
      <span class="money">${esc(fmt(t.cents))}</span></li>`;
  }).join('') : '<li class="empty">All square. Nobody owes anything.</li>';
  $('#plan-status').textContent = ts.length ? `Plan updated: ${ts.length} payments.` : 'Everyone is square.';
}

function renderBalances(a) {
  const max = Math.max(1, ...Object.values(a.bal).map(Math.abs));
  $('#bars').innerHTML = [...state.people].sort((p, q) => a.bal[q.id] - a.bal[p.id]).map((p) => {
    const b = a.bal[p.id];
    const pct = (Math.abs(b) / max) * 50;
    return `<li><span class="bn">${esc(p.name)}</span><span class="track"><span class="bar ${b >= 0 ? 'pos' : 'neg'}"
      style="width:${pct.toFixed(1)}%;${b >= 0 ? 'left:50%' : `left:${(50 - pct).toFixed(1)}%`}"></span></span>
      <span class="bv ${b > 0 ? 'pos' : b < 0 ? 'neg' : ''}">${esc(fmt(b, true))}</span></li>`;
  }).join('');
}

function renderProof(a) {
  const n = a.active.length;
  const g = a.best.groups.length;
  const t = a.best.transfers.length;
  $('#why-title').textContent = `Why ${t}?`;
  if (!n) {
    $('#why-body').innerHTML = '<p>Add an expense and the proof appears here.</p>';
    return;
  }
  if (!a.best.exact) {
    $('#why-body').innerHTML = `<p>${n} people have a non-zero balance, which is more than the exact solver's limit of ${EXACT_LIMIT}
      (it checks 2<sup>n</sup> subsets). This plan uses the greedy method: at most n − 1 = ${n - 1} payments.</p>`;
    return;
  }
  const groups = a.best.groups.map((grp, gi) => `<li style="--g:${GROUP_COLORS[gi % GROUP_COLORS.length]}">
    <span class="chips">${grp.map((id) => `<span class="chip ${a.bal[id] > 0 ? 'pos' : 'neg'}">${esc(nameOf(id))} ${esc(fmt(a.bal[id], true))}</span>`).join('')}</span>
    <span class="sum">= ${esc(fmt(0))}</span></li>`).join('');
  $('#why-body').innerHTML = `<p>${n} people have a non-zero balance. Tallyknot found <strong>${g} group${g === 1 ? '' : 's'}</strong> whose balances cancel out exactly:</p>
    <ol class="groups">${groups}</ol>
    <p class="formula"><span>${n} people</span> − <span>${g} groups</span> = <strong>${t} payments</strong></p>
    <p class="fine">A group of k people always settles in k − 1 payments. Every payment can complete at most one group, so no plan can use fewer than n − g.
    The bitmask search checked all ${(2 ** n).toLocaleString('en-US')} subsets to find the most groups.${a.greedy.length > t ? ` The usual greedy method needs ${a.greedy.length} here.` : ''}</p>`;
}

/* ---------- render: people, form, expenses ---------- */

let draft = {editing: null, who: null, split: 'equal', shares: {}};

function renderPeople() {
  const used = new Set(state.expenses.flatMap((e) => [e.payer, ...Object.keys(e.shares)]));
  $('#people').innerHTML = state.people.map((p) => `<li>
    <input class="pname" aria-label="Name of ${esc(p.name)}" data-rename="${esc(p.id)}" value="${esc(p.name)}" maxlength="${MAX_NAME}">
    <button type="button" class="icon" data-remove="${esc(p.id)}" aria-label="Remove ${esc(p.name)}"
      ${used.has(p.id) ? 'aria-disabled="true" title="Used in an expense"' : ''}>×</button></li>`).join('');
  $('#people-count').textContent = `${state.people.length}`;
}

function renderForm() {
  const ids = state.people.map((p) => p.id);
  const who = (draft.who || ids).filter((id) => ids.includes(id));
  const payer = $('#f-payer');
  const keep = payer.value;
  payer.innerHTML = state.people.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  if (ids.includes(keep)) payer.value = keep;
  $('#f-who').innerHTML = state.people.map((p) => `<button type="button" class="chip-btn" data-who="${esc(p.id)}"
    aria-pressed="${who.includes(p.id)}">${esc(p.name)}</button>`).join('');
  document.querySelectorAll('input[name="split"]').forEach((r) => { r.checked = r.value === draft.split; });
  const box = $('#f-shares');
  box.hidden = draft.split !== 'shares';
  box.innerHTML = draft.split === 'shares' ? who.map((id) => `<label>${esc(nameOf(id))}
    <input type="number" min="0" max="${MAX_SHARES}" step="1" inputmode="numeric" data-share="${esc(id)}" value="${draft.shares[id] ?? 1}"></label>`).join('') : '';
  $('#f-submit').textContent = draft.editing ? 'Save changes' : 'Add expense';
  $('#f-cancel').hidden = !draft.editing;
  $('#form-title').textContent = draft.editing ? 'Edit expense' : 'Add expense';
}

function renderExpenses(a) {
  $('#exp-count').textContent = `${state.expenses.length}`;
  $('#exp-total').textContent = fmt(a.spent);
  $('#expenses').innerHTML = state.expenses.length ? [...state.expenses].reverse().map((e) => {
    const n = Object.keys(e.shares).length;
    return `<li><div class="ex-main"><span class="ex-what">${esc(e.what)}</span>
      <span class="ex-meta">${esc(nameOf(e.payer))} paid · ${n} ${n === 1 ? 'person' : 'people'}${e.split === 'shares' ? ' · by shares' : ''}</span></div>
      <span class="money">${esc(fmt(e.cents))}</span>
      <button type="button" class="icon edit" data-edit="${esc(e.id)}" aria-label="Edit ${esc(e.what)}">✎</button>
      <button type="button" class="icon" data-del="${esc(e.id)}" aria-label="Delete ${esc(e.what)}">×</button></li>`;
  }).join('') : '<li class="empty">No expenses yet. Add the first one above.</li>';
}

function renderAll() {
  const a = analyse(state);
  $('#trip').value = state.trip;
  $('#currency').value = state.currency;
  document.title = `Tallyknot · ${state.trip}`;
  renderScore(a);
  renderGraph(a);
  renderPlan(a);
  renderBalances(a);
  renderProof(a);
  renderPeople();
  renderForm();
  renderExpenses(a);
}

/* ---------- actions ---------- */

function showError(msg) {
  const el = $('#f-error');
  el.textContent = msg;
  el.hidden = !msg;
}

function readDraftExpense() {
  const what = $('#f-what').value.trim().slice(0, 40);
  const cents = parseCents($('#f-amount').value);
  const payer = $('#f-payer').value;
  const ids = state.people.map((p) => p.id);
  const who = (draft.who || ids).filter((id) => ids.includes(id));
  if (!what) return {error: 'Give the expense a short name, like "Taxi".'};
  if (!Number.isFinite(cents) || cents <= 0) return {error: 'Enter an amount above zero, like 36 or 36.50.'};
  if (cents > MAX_CENTS) return {error: 'That is over 1,000,000. Split it into smaller expenses.'};
  if (!who.length) return {error: 'Pick at least one person to split it between.'};
  const shares = Object.fromEntries(who.map((id) => [id, draft.split === 'shares' ? (draft.shares[id] ?? 1) : 1])
    .filter(([, sh]) => sh > 0));
  if (!Object.keys(shares).length) return {error: 'At least one person needs a share above zero.'};
  return {expense: {id: draft.editing || newId('e'), what, cents, payer, split: draft.split, shares}};
}

function resetDraft() {
  draft = {editing: null, who: null, split: 'equal', shares: {}};
  $('#f-what').value = '';
  $('#f-amount').value = '';
  showError('');
}

function submitExpense(ev) {
  ev.preventDefault();
  const {error, expense} = readDraftExpense();
  if (error) { showError(error); return; }
  const editing = draft.editing;
  const expenses = editing ? state.expenses.map((e) => (e.id === editing ? expense : e)) : [...state.expenses, expense];
  resetDraft();
  setState({expenses});
  toast(editing ? 'Expense updated' : `Added ${expense.what}`);
  $('#f-what').focus();
}

function editExpense(id) {
  const e = state.expenses.find((x) => x.id === id);
  if (!e) return;
  draft = {editing: id, who: Object.keys(e.shares), split: e.split, shares: {...e.shares}};
  $('#f-what').value = e.what;
  $('#f-amount').value = (e.cents / 100).toFixed(2);
  $('#f-payer').value = e.payer;
  showError('');
  renderForm();
  $('#f-payer').value = e.payer;
  $('#expense-form').scrollIntoView({behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'start'});
  $('#f-what').focus({preventScroll: true});
}

function addPerson(ev) {
  ev.preventDefault();
  const input = $('#new-person');
  const name = input.value.trim().slice(0, MAX_NAME);
  const hint = $('#people-hint');
  if (!name) { hint.textContent = 'Type a name first.'; return; }
  if (state.people.some((p) => p.name.toLowerCase() === name.toLowerCase())) { hint.textContent = `${name} is already in the group.`; return; }
  hint.textContent = '';
  input.value = '';
  const person = {id: newId('p'), name};
  if (draft.who) draft = {...draft, who: [...draft.who, person.id]};
  setState({people: [...state.people, person]});
  input.focus();
}

function removePerson(id) {
  const hint = $('#people-hint');
  const used = state.expenses.some((e) => e.payer === id || id in e.shares);
  if (used) { hint.textContent = `${nameOf(id)} is part of an expense. Edit or delete those expenses first.`; return; }
  if (state.people.length <= 1) { hint.textContent = 'A trip needs at least one person.'; return; }
  hint.textContent = '';
  setState({people: state.people.filter((p) => p.id !== id)});
}

function renamePerson(id, value) {
  const name = value.trim().slice(0, MAX_NAME);
  const hint = $('#people-hint');
  if (!name || state.people.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) {
    hint.textContent = name ? `${name} is already taken.` : 'Names cannot be blank.';
    renderPeople();
    return;
  }
  hint.textContent = '';
  setState({people: state.people.map((p) => (p.id === id ? {...p, name} : p))});
}

function planText(a) {
  const lines = a.best.transfers.map((t) => `${state.paid[payKey(t)] ? '✓' : '•'} ${nameOf(t.from)} → ${nameOf(t.to)}: ${fmt(t.cents)}`);
  return [`${state.trip}: settle up in ${a.best.transfers.length} payment${a.best.transfers.length === 1 ? '' : 's'}`,
    `Total spent ${fmt(a.spent)} across ${state.expenses.length} expenses.`, '', ...lines, '', 'Worked out with Tallyknot'].join('\n');
}

async function copyPlan() {
  const a = analyse(state);
  if (!a.best.transfers.length) { toast('Nothing to copy: everyone is square'); return; }
  const text = planText(a);
  try {
    await navigator.clipboard.writeText(text);
    toast('Plan copied. Paste it in your group chat');
  } catch (err) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    toast(ok ? 'Plan copied' : 'Copy failed. Select the plan and copy it by hand');
    if (!ok) console.warn('Tallyknot: clipboard unavailable', err);
  }
}

/* ---------- wiring ---------- */

function onClick(ev) {
  const t = ev.target.closest('button');
  if (!t) return;
  const d = t.dataset;
  if (d.view) setState({view: d.view});
  else if (d.who) {
    const ids = state.people.map((p) => p.id);
    const cur = draft.who || ids;
    draft = {...draft, who: cur.includes(d.who) ? cur.filter((x) => x !== d.who) : [...cur, d.who]};
    renderForm();
    $(`[data-who="${CSS.escape(d.who)}"]`).focus();
  } else if (d.del) {
    const e = state.expenses.find((x) => x.id === d.del);
    if (draft.editing === d.del) resetDraft();
    setState({expenses: state.expenses.filter((x) => x.id !== d.del)});
    if (e) toast(`Deleted ${e.what}`);
  } else if (d.edit) editExpense(d.edit);
  else if (d.remove) removePerson(d.remove);
}

function init() {
  document.addEventListener('click', onClick);
  $('#expense-form').addEventListener('submit', submitExpense);
  $('#person-form').addEventListener('submit', addPerson);
  $('#f-cancel').addEventListener('click', () => { resetDraft(); renderForm(); });
  $('#copy').addEventListener('click', copyPlan);
  $('#f-all').addEventListener('click', () => {
    const ids = state.people.map((p) => p.id);
    const all = (draft.who || ids).length === ids.length;
    draft = {...draft, who: all ? [] : null};
    renderForm();
  });
  document.querySelectorAll('input[name="split"]').forEach((r) => r.addEventListener('change', () => {
    draft = {...draft, split: r.value};
    renderForm();
  }));
  $('#f-shares').addEventListener('input', (ev) => {
    const id = ev.target.dataset.share;
    if (!id) return;
    const v = Math.max(0, Math.min(MAX_SHARES, Math.floor(Number(ev.target.value) || 0)));
    draft = {...draft, shares: {...draft.shares, [id]: v}};
  });
  $('#people').addEventListener('change', (ev) => {
    if (ev.target.dataset.rename) renamePerson(ev.target.dataset.rename, ev.target.value);
  });
  $('#plan').addEventListener('change', (ev) => {
    const k = ev.target.dataset.pay;
    if (!k) return;
    const paid = {...state.paid};
    if (ev.target.checked) paid[k] = true; else delete paid[k];
    setState({paid});
  });
  $('#trip').addEventListener('change', (ev) => setState({trip: ev.target.value.trim().slice(0, 40) || 'Trip'}));
  $('#currency').addEventListener('change', (ev) => setState({currency: ev.target.value.trim().slice(0, 3)}));
  $('#reset').addEventListener('click', () => {
    if (!window.confirm('Replace everything with the sample cabin weekend?')) return;
    resetDraft();
    setState(sampleState());
    toast('Sample trip restored');
  });
  $('#clear').addEventListener('click', () => {
    if (!window.confirm('Start a blank trip? Your current expenses will be removed.')) return;
    resetDraft();
    setState(blankState());
    toast('Blank trip ready. Add people first');
  });
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => renderGraph(analyse(state)), 120);
  });
  renderAll();
}

init();
