'use strict';

/* ---------- constants ---------- */
const STORE_KEY = 'wreathdraw.v1';
const MIN_PEOPLE = 3;
const MAX_PEOPLE = 40;
const EXACT_ANY_MAX = 20;
const EXACT_LOOP_MAX = 16;
const LOOP_SAMPLES = 600;
const SEARCH_SAMPLES = 300;
const STEP_BUDGET = 60000;
const NAME_MAX = 30;
const HOUSE_MAX = 24;
const LABEL_MAX = 11;
const VIEW = 600;
const CENTRE = VIEW / 2;
const RING_R = 190;
const DISC_R = 100;
const ARROW_STAGGER_MS = 70;
const HOUSE_COLOURS = ['#E7BC5E', '#8CC5A0', '#7FB6E0', '#C792D8', '#F0907A', '#6FD3C4'];
const SINGLE_COLOUR = '#D8CFBF';
const SVG_NS = 'http://www.w3.org/2000/svg';

const sampleState = () => ({
  people: [
    {id: 'p0', name: 'Maya', house: 'Rivera'},
    {id: 'p1', name: 'Theo', house: 'Rivera'},
    {id: 'p2', name: 'Lin', house: 'Chen'},
    {id: 'p3', name: 'Jun', house: 'Chen'},
    {id: 'p4', name: 'Mei', house: 'Chen'},
    {id: 'p5', name: 'Ada', house: 'Okafor'},
    {id: 'p6', name: 'Femi', house: 'Okafor'},
    {id: 'p7', name: 'Priya', house: ''},
    {id: 'p8', name: 'Sam', house: ''},
    {id: 'p9', name: 'Noor', house: ''}
  ],
  blocked: [['p8', 'p9']],
  last: {p0: 'p2', p1: 'p5', p2: 'p7', p3: 'p0', p4: 'p8', p5: 'p3', p6: 'p9', p7: 'p1', p8: 'p4', p9: 'p6'},
  avoidLast: true,
  mode: 'any',
  hidden: false,
  event: 'Rivera, Chen & friends gift swap',
  budget: '$30 cap',
  date: 'Sat 20 Dec',
  draw: null,
  nextId: 10
});

/* ---------- small helpers ---------- */
const $ = (id) => document.getElementById(id);
const norm = (s) => String(s || '').trim().toLowerCase();
const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function rand() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 4294967296;
}

function shuffled(list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const SUPERSCRIPT = {'0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹'};
function formatCount(x) {
  if (x < 1e12) return Math.round(x).toLocaleString('en-US');
  const exp = Math.floor(Math.log10(x));
  const mant = (x / Math.pow(10, exp)).toFixed(1);
  return `${mant} × 10${String(exp).split('').map((d) => SUPERSCRIPT[d]).join('')}`;
}

function listNames(names) {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function el(tag, attrs, parent) {
  const node = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs || {}).forEach(([k, v]) => node.setAttribute(k, v));
  if (parent) parent.appendChild(node);
  return node;
}

/* ---------- persistence ---------- */
function isValidState(s) {
  return s && Array.isArray(s.people) && s.people.length <= MAX_PEOPLE &&
    s.people.every((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.house === 'string') &&
    Array.isArray(s.blocked) && s.blocked.every((b) => Array.isArray(b) && b.length === 2) &&
    s.last && typeof s.last === 'object' && (s.mode === 'any' || s.mode === 'loop');
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isValidState(parsed) ? {...sampleState(), ...parsed} : null;
  } catch (err) {
    console.warn('Wreathdraw: could not read saved state', err);
    return null;
  }
}

function saveState() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Wreathdraw: could not save state', err);
  }
}

/* ---------- rules -> allowed matrix ---------- */
function validatePeople(people) {
  const badIds = new Set();
  const seen = new Map();
  people.forEach((p) => {
    const key = norm(p.name);
    if (!key) badIds.add(p.id);
    else if (seen.has(key)) { badIds.add(p.id); badIds.add(seen.get(key)); } else seen.set(key, p.id);
  });
  const named = people.filter((p) => norm(p.name)).length;
  let msg = '';
  if (people.length < MIN_PEOPLE) msg = `Add at least ${MIN_PEOPLE} people to draw names.`;
  else if (people.some((p) => !norm(p.name))) msg = 'Every person needs a name.';
  else if (badIds.size) msg = 'Two people share a name. Add an initial so the links are clear.';
  return {ok: !msg && named >= MIN_PEOPLE, msg, badIds};
}

function allowedMatrix(s) {
  const n = s.people.length;
  const idx = new Map(s.people.map((p, i) => [p.id, i]));
  const blocked = new Set(s.blocked.map(([a, b]) => pairKey(a, b)));
  const allowed = new Uint8Array(n * n);
  s.people.forEach((g, i) => {
    s.people.forEach((r, j) => {
      if (i === j) return;
      if (norm(g.house) && norm(g.house) === norm(r.house)) return;
      if (blocked.has(pairKey(g.id, r.id))) return;
      if (s.avoidLast && s.last[g.id] === r.id) return;
      allowed[i * n + j] = 1;
    });
  });
  return {allowed, n, idx};
}

/* ---------- Hall's theorem diagnosis (Kuhn matching) ---------- */
function diagnose(allowed, n) {
  const matchR = new Int32Array(n).fill(-1);
  const seen = new Uint8Array(n);
  const tryGiver = (u) => {
    for (let v = 0; v < n; v++) {
      if (!allowed[u * n + v] || seen[v]) continue;
      seen[v] = 1;
      if (matchR[v] < 0 || tryGiver(matchR[v])) { matchR[v] = u; return true; }
    }
    return false;
  };
  for (let u = 0; u < n; u++) {
    seen.fill(0);
    if (!tryGiver(u)) {
      const receivers = [];
      const givers = [u];
      for (let v = 0; v < n; v++) if (seen[v]) { receivers.push(v); givers.push(matchR[v]); }
      return {ok: false, givers, receivers};
    }
  }
  return {ok: true};
}

/* ---------- any pairing: bitmask DP ---------- */
function popcounts(n) {
  const pc = new Uint8Array(1 << n);
  for (let m = 1; m < pc.length; m++) pc[m] = pc[m >> 1] + (m & 1);
  return pc;
}

function completionCounts(allowed, n, pc) {
  const full = (1 << n) - 1;
  const g = new Float64Array(full + 1);
  g[full] = 1;
  for (let mask = full - 1; mask >= 0; mask--) {
    const row = pc[mask] * n;
    let sum = 0;
    for (let j = 0; j < n; j++) {
      const bit = 1 << j;
      if (!(mask & bit) && allowed[row + j]) sum += g[mask | bit];
    }
    g[mask] = sum;
  }
  return g;
}

function exactProbabilities(allowed, n, pc, g) {
  const f = new Float64Array(1 << n);
  const P = new Float64Array(n * n);
  f[0] = 1;
  for (let mask = 0; mask < f.length; mask++) {
    const fm = f[mask];
    if (!fm || pc[mask] >= n) continue;
    const row = pc[mask] * n;
    for (let j = 0; j < n; j++) {
      const bit = 1 << j;
      if (mask & bit || !allowed[row + j]) continue;
      f[mask | bit] += fm;
      P[row + j] += fm * g[mask | bit];
    }
  }
  return P.map((x) => x / g[0]);
}

function weightedPick(options) {
  const total = options.reduce((s, o) => s + o.w, 0);
  let r = rand() * total;
  for (const o of options) { r -= o.w; if (r < 0) return o.v; }
  return options[options.length - 1].v;
}

function sampleAny(allowed, n, g) {
  const out = new Array(n);
  let mask = 0;
  for (let k = 0; k < n; k++) {
    const options = [];
    for (let j = 0; j < n; j++) {
      const bit = 1 << j;
      if (!(mask & bit) && allowed[k * n + j] && g[mask | bit] > 0) options.push({v: j, w: g[mask | bit]});
    }
    out[k] = weightedPick(options);
    mask |= 1 << out[k];
  }
  return out;
}

/* ---------- one big loop: Hamiltonian path DP ---------- */
function loopTables(allowed, n) {
  const size = 1 << n;
  const dp = new Float64Array(size * n);
  dp[1 * n + 0] = 1;
  for (let mask = 1; mask < size; mask += 2) {
    for (let v = 0; v < n; v++) {
      const ways = dp[mask * n + v];
      if (!ways) continue;
      for (let w = 1; w < n; w++) {
        if (mask & (1 << w) || !allowed[v * n + w]) continue;
        dp[(mask | (1 << w)) * n + w] += ways;
      }
    }
  }
  const full = size - 1;
  let count = 0;
  for (let v = 1; v < n; v++) count += dp[full * n + v] * allowed[v * n];
  return {dp, count};
}

function sampleLoop(allowed, n, dp) {
  const out = new Array(n);
  let mask = (1 << n) - 1;
  const lastOpts = [];
  for (let v = 1; v < n; v++) if (allowed[v * n]) lastOpts.push({v, w: dp[mask * n + v]});
  let cur = weightedPick(lastOpts.filter((o) => o.w > 0));
  out[cur] = 0;
  while (cur !== 0) {
    const prevMask = mask ^ (1 << cur);
    const opts = [];
    for (let u = 0; u < n; u++) {
      if (prevMask & (1 << u) && allowed[u * n + cur] && dp[prevMask * n + u] > 0) opts.push({v: u, w: dp[prevMask * n + u]});
    }
    const prev = weightedPick(opts);
    out[prev] = cur;
    mask = prevMask;
    cur = prev;
  }
  return out;
}

/* ---------- big groups: randomised backtracking ---------- */
function searchAny(allowed, n) {
  const options = Array.from({length: n}, (_, i) => shuffled([...Array(n).keys()].filter((j) => allowed[i * n + j])));
  const order = [...Array(n).keys()].sort((a, b) => options[a].length - options[b].length || rand() - 0.5);
  const used = new Uint8Array(n);
  const out = new Array(n);
  let steps = 0;
  const go = (k) => {
    if (k === n) return true;
    if (++steps > STEP_BUDGET) return false;
    const giver = order[k];
    for (const r of options[giver]) {
      if (used[r]) continue;
      used[r] = 1; out[giver] = r;
      if (go(k + 1)) return true;
      used[r] = 0;
    }
    return false;
  };
  return go(0) ? out : null;
}

function searchLoop(allowed, n) {
  const visited = new Uint8Array(n);
  const out = new Array(n);
  let steps = 0;
  const onward = (v) => { let c = 0; for (let w = 0; w < n; w++) if (!visited[w] && allowed[v * n + w]) c++; return c; };
  const go = (cur, depth) => {
    if (depth === n) return allowed[cur * n] === 1 ? ((out[cur] = 0), true) : false;
    if (++steps > STEP_BUDGET) return false;
    const next = shuffled([...Array(n).keys()].filter((w) => !visited[w] && allowed[cur * n + w]))
      .map((w) => ({w, c: onward(w)})).sort((a, b) => a.c - b.c);
    for (const {w} of next) {
      visited[w] = 1; out[cur] = w;
      if (go(w, depth + 1)) return true;
      visited[w] = 0;
    }
    return false;
  };
  visited[0] = 1;
  return go(0, 1) ? out : null;
}

function tally(samples, n) {
  const P = new Float64Array(n * n);
  samples.forEach((s) => s.forEach((r, i) => { P[i * n + r] += 1; }));
  return P.map((x) => x / samples.length);
}

/* ---------- analysis ---------- */
function analyse(s) {
  const {allowed, n} = allowedMatrix(s);
  const base = {n, allowed, mode: s.mode};
  if (n < 2) return {...base, feasible: false, reason: 'few'};
  const hall = diagnose(allowed, n);
  if (!hall.ok) return {...base, feasible: false, reason: 'hall', hall};
  if (s.mode === 'any' && n <= EXACT_ANY_MAX) {
    const pc = popcounts(n);
    const g = completionCounts(allowed, n, pc);
    return {...base, feasible: true, exact: true, count: g[0], probs: exactProbabilities(allowed, n, pc, g), sample: () => sampleAny(allowed, n, g)};
  }
  if (s.mode === 'loop' && n <= EXACT_LOOP_MAX) {
    const {dp, count} = loopTables(allowed, n);
    if (!count) return {...base, feasible: false, reason: 'loop'};
    const sample = () => sampleLoop(allowed, n, dp);
    return {...base, feasible: true, exact: true, count, probs: tally(Array.from({length: LOOP_SAMPLES}, sample), n), estimated: true, sample};
  }
  const search = s.mode === 'loop' ? () => searchLoop(allowed, n) : () => searchAny(allowed, n);
  const first = search();
  if (!first) return {...base, feasible: false, reason: s.mode === 'loop' ? 'loop-search' : 'search'};
  const samples = [first, ...Array.from({length: SEARCH_SAMPLES}, search).filter(Boolean)];
  return {...base, feasible: true, exact: false, count: null, probs: tally(samples, n), estimated: true, sample: search};
}

function isValidDraw(result, allowed, n, mode) {
  if (!result || result.length !== n) return false;
  const used = new Set(result);
  if (used.size !== n || result.some((r, i) => !allowed[i * n + r])) return false;
  if (mode !== 'loop') return true;
  let cur = 0;
  for (let k = 1; k < n; k++) { cur = result[cur]; if (cur === 0) return false; }
  return result[cur] === 0;
}

/* ---------- reveal links ---------- */
function toBase64Url(bytes) {
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function encodeReveal(payload) {
  const data = new TextEncoder().encode(JSON.stringify(payload));
  const key = new Uint8Array(4);
  crypto.getRandomValues(key);
  const out = new Uint8Array(4 + data.length);
  out.set(key);
  data.forEach((b, i) => { out[4 + i] = b ^ key[i % 4]; });
  return toBase64Url(out);
}

function decodeReveal(code) {
  try {
    const bytes = fromBase64Url(code);
    if (bytes.length < 6) return null;
    const plain = bytes.slice(4).map((b, i) => b ^ bytes[i % 4]);
    const p = JSON.parse(new TextDecoder().decode(plain));
    const strings = ['g', 'r', 'e', 'b', 'd'].every((k) => typeof p[k] === 'string');
    return strings && p.g && p.r ? p : null;
  } catch (err) {
    console.warn('Wreathdraw: reveal link could not be read', err);
    return null;
  }
}

function revealLink(giver, receiver) {
  const payload = {g: giver.name.trim(), r: receiver.name.trim(), e: state.event.trim(), b: state.budget.trim(), d: state.date.trim()};
  return `${location.href.split('#')[0]}#reveal=${encodeReveal(payload)}`;
}

/* ---------- app state ---------- */
const firstVisit = (() => { try { return !localStorage.getItem(STORE_KEY); } catch (err) { return true; } })();
let state = loadState() || sampleState();
let analysis = null;
let selectedId = null;
let animateNext = false;
let message = {text: '', tone: ''};
let inputTimer = 0;

function setState(patch, {rules = false} = {}) {
  state = {...state, ...patch, ...(rules ? {draw: null} : {})};
  if (rules) analysis = null;
  saveState();
}

function houseColours(people) {
  const map = new Map();
  people.forEach((p) => {
    const h = norm(p.house);
    if (h && !map.has(h)) map.set(h, HOUSE_COLOURS[map.size % HOUSE_COLOURS.length]);
  });
  return (p) => map.get(norm(p.house)) || SINGLE_COLOUR;
}

function nodePos(i, n, radius) {
  const a = (i / n) * Math.PI * 2 - Math.PI / 2;
  return {x: CENTRE + Math.cos(a) * radius, y: CENTRE + Math.sin(a) * radius, a};
}

function shortName(name) {
  const t = name.trim() || '?';
  return t.length > LABEL_MAX ? `${t.slice(0, LABEL_MAX - 1)}…` : t;
}

/* ---------- wreath rendering ---------- */
function drawArrow(svg, from, to, nodeR, order) {
  const cx = CENTRE + ((from.x + to.x) / 2 - CENTRE) * 0.45;
  const cy = CENTRE + ((from.y + to.y) / 2 - CENTRE) * 0.45;
  const trim = (p, q, d) => { const dx = q.x - p.x; const dy = q.y - p.y; const len = Math.hypot(dx, dy) || 1; return {x: p.x + (dx / len) * d, y: p.y + (dy / len) * d}; };
  const start = trim(from, {x: cx, y: cy}, nodeR + 4);
  const end = trim(to, {x: cx, y: cy}, nodeR + 7);
  const path = el('path', {d: `M${start.x},${start.y} Q${cx},${cy} ${end.x},${end.y}`, class: 'arrow'}, svg);
  const ang = Math.atan2(end.y - cy, end.x - cx);
  const tip = (r, da) => `${end.x - Math.cos(ang + da) * r},${end.y - Math.sin(ang + da) * r}`;
  const head = el('polygon', {points: `${end.x},${end.y} ${tip(11, 0.42)} ${tip(11, -0.42)}`, fill: '#E7BC5E'}, svg);
  if (!animateNext || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const len = path.getTotalLength();
  path.style.strokeDasharray = `${len}`;
  path.style.strokeDashoffset = `${len}`;
  path.style.transitionDelay = `${order * ARROW_STAGGER_MS}ms`;
  head.style.opacity = '0';
  head.style.transition = `opacity 0.2s ${order * ARROW_STAGGER_MS + 450}ms`;
  requestAnimationFrame(() => requestAnimationFrame(() => { path.style.strokeDashoffset = '0'; head.style.opacity = '1'; }));
}

function drawOrder(draw, ids) {
  const order = [];
  let cur = ids[0];
  const seen = new Set();
  while (cur && !seen.has(cur) && draw[cur]) { seen.add(cur); order.push(cur); cur = draw[cur]; }
  return [...order, ...ids.filter((id) => !seen.has(id))];
}

function renderNode(svg, p, pos, nodeR, colour, flags) {
  const g = el('g', {class: `node${flags.sel ? ' sel' : ''}${flags.bad ? ' bad' : ''}`, tabindex: '0', role: 'button',
    'aria-label': `${p.name || 'Unnamed'}${p.house ? `, household ${p.house}` : ''}. ${flags.sel ? 'Selected.' : 'Select to block a pair.'}`,
    'aria-pressed': flags.sel ? 'true' : 'false', 'data-id': p.id}, svg);
  el('circle', {class: 'halo', cx: pos.x, cy: pos.y, r: nodeR + 7}, g);
  el('circle', {class: 'dot', cx: pos.x, cy: pos.y, r: nodeR, fill: colour}, g);
  const initial = el('text', {class: 'initial', x: pos.x, y: pos.y}, g);
  initial.textContent = (p.name.trim()[0] || '?').toUpperCase();
  const lx = CENTRE + Math.cos(pos.a) * (RING_R + nodeR + 14);
  const ly = CENTRE + Math.sin(pos.a) * (RING_R + nodeR + 14);
  const cos = Math.cos(pos.a);
  const anchor = Math.abs(cos) < 0.3 ? 'middle' : cos > 0 ? 'start' : 'end';
  const dy = Math.abs(cos) < 0.3 ? (Math.sin(pos.a) > 0 ? 8 : -8) : 0;
  const label = el('text', {class: 'name', x: lx, y: ly + dy, 'text-anchor': anchor}, g);
  label.textContent = shortName(p.name);
  if (state.people.length > 24) label.style.fontSize = '12px';
}

function renderWreath() {
  const svg = $('wreath');
  svg.textContent = '';
  const people = state.people;
  const n = people.length;
  const nodeR = n <= 14 ? 22 : n <= 24 ? 16 : 11;
  const pos = people.map((_, i) => nodePos(i, n, RING_R));
  const at = new Map(people.map((p, i) => [p.id, pos[i]]));
  const colour = houseColours(people);
  el('circle', {class: 'ring-base', cx: CENTRE, cy: CENTRE, r: RING_R}, svg);
  el('circle', {class: 'ring-dash', cx: CENTRE, cy: CENTRE, r: RING_R + 20}, svg);
  state.blocked.forEach(([a, b]) => {
    if (at.has(a) && at.has(b)) el('line', {class: 'block-line', x1: at.get(a).x, y1: at.get(a).y, x2: at.get(b).x, y2: at.get(b).y}, svg);
  });
  if (state.draw && !state.hidden) {
    drawOrder(state.draw, people.map((p) => p.id)).forEach((id, k) => {
      if (at.has(id) && at.has(state.draw[id])) drawArrow(svg, at.get(id), at.get(state.draw[id]), nodeR, k);
    });
  }
  el('circle', {cx: CENTRE, cy: CENTRE, r: DISC_R, fill: '#0E211C', opacity: '0.82', stroke: '#2A4A41'}, svg);
  const bad = new Set(analysis && analysis.reason === 'hall' ? analysis.hall.givers.map((i) => people[i].id) : []);
  people.forEach((p, i) => {
    if (state.draw && state.hidden) {
      const e = nodePos(i, n, RING_R - nodeR - 26);
      el('rect', {class: 'envelope', x: e.x - 11, y: e.y - 8, width: 22, height: 16, rx: 3}, svg);
      el('path', {d: `M${e.x - 11},${e.y - 7} L${e.x},${e.y + 2} L${e.x + 11},${e.y - 7}`, fill: 'none', stroke: '#E7BC5E', 'stroke-width': 1.5}, svg);
    }
    renderNode(svg, p, pos[i], nodeR, colour(p), {sel: p.id === selectedId, bad: bad.has(p.id)});
  });
  animateNext = false;
}

/* ---------- centre, status, heatmap ---------- */
function renderCentre(valid) {
  const num = $('count-num');
  const label = $('count-label');
  num.classList.toggle('bad', !!analysis && !analysis.feasible && valid.ok);
  const noun = state.mode === 'loop' ? 'valid loops' : 'valid draws';
  if (!valid.ok) { num.textContent = '–'; label.textContent = 'add names to begin'; return; }
  if (!analysis.feasible) { num.textContent = analysis.reason.endsWith('search') ? '?' : '0'; label.textContent = noun; return; }
  if (analysis.exact) { num.textContent = formatCount(analysis.count); label.textContent = analysis.count === 1 ? noun.replace('s', '') : noun; return; }
  num.textContent = '✓'; label.textContent = 'draws exist · too many people to count exactly';
}

function diagnosisText() {
  const names = (list) => list.map((i) => state.people[i].name.trim());
  if (analysis.reason === 'hall') {
    const {givers, receivers} = analysis.hall;
    const tail = state.avoidLast ? ' Unblock a pair, split a household, or untick last year.' : ' Unblock a pair or split a household.';
    if (!receivers.length) return `${names(givers)[0]} has nobody left to buy for.${tail}`;
    return `${listNames(names(givers))} can only buy for ${listNames(names(receivers))}: ${givers.length} people, ${receivers.length} option${receivers.length === 1 ? '' : 's'}.${tail}`;
  }
  if (analysis.reason === 'loop') return 'Pairs exist, but no single loop fits these rules. Switch to Any pairing or remove a block.';
  if (analysis.reason === 'loop-search') return 'Could not find a single loop in time. Try Any pairing or loosen a rule.';
  if (analysis.reason === 'search') return 'Could not find a draw in time. Loosen a rule and try again.';
  return 'Add at least two people.';
}

function renderStatus(valid) {
  const s = $('status');
  let text = message.text;
  let tone = message.tone;
  if (!valid.ok) { text = valid.msg; tone = 'bad'; } else if (!analysis.feasible) { text = diagnosisText(); tone = 'bad'; } else if (selectedId) {
    const p = state.people.find((x) => x.id === selectedId);
    text = `${p ? p.name : 'Someone'} selected. Pick another person to block or unblock the pair. Esc cancels.`;
    tone = '';
  } else if (!text) {
    text = state.draw ? (state.hidden ? `Sealed: ${state.people.length} envelopes ready. Send the reveal links.` : 'Drawn. Follow the gold arrows.') : 'Rules set. Press Draw names.';
  }
  s.textContent = text;
  s.className = `status ${tone}`;
}

function heatColour(p, max) {
  const t = max ? Math.min(1, p / max) : 0;
  const mix = (a, b) => Math.round(a + (b - a) * t);
  return `rgb(${mix(27, 231)}, ${mix(58, 188)}, ${mix(51, 94)})`;
}

function renderHeat(valid) {
  const box = $('heat');
  box.textContent = '';
  const people = state.people;
  const n = people.length;
  if (!n) { $('heat-note').textContent = 'Add people to see the chances.'; return; }
  const table = document.createElement('table');
  table.className = 'heat';
  const cap = document.createElement('caption');
  cap.className = 'sr';
  cap.textContent = 'Chance in percent that each giver buys for each receiver';
  table.appendChild(cap);
  const head = table.createTHead().insertRow();
  head.appendChild(document.createElement('td'));
  people.forEach((p) => { const th = document.createElement('th'); th.scope = 'col'; const sp = document.createElement('span'); sp.textContent = shortName(p.name); th.appendChild(sp); head.appendChild(th); });
  const body = table.createTBody();
  const probs = valid.ok && analysis.feasible ? analysis.probs : null;
  const max = probs ? Math.max(...probs) : 0;
  people.forEach((g, i) => {
    const row = body.insertRow();
    const th = document.createElement('th'); th.scope = 'row'; th.textContent = shortName(g.name); row.appendChild(th);
    people.forEach((r, j) => {
      const td = row.insertCell();
      const ok = analysis.allowed[i * n + j];
      if (!ok) { td.className = 'no'; td.title = `${g.name} → ${r.name}: not allowed`; td.textContent = '×'; return; }
      const p = probs ? probs[i * n + j] : 0;
      td.style.background = probs ? heatColour(p, max) : '#1B3A33';
      td.textContent = probs ? String(Math.round(p * 100)) : '';
      td.title = `${g.name} → ${r.name}: ${probs ? (p * 100).toFixed(1) + '%' : 'allowed'}`;
      if (probs && p / max < 0.45) td.classList.add('low');
      if (state.draw && !state.hidden && state.draw[g.id] === r.id) td.classList.add('drawn');
    });
  });
  box.appendChild(table);
  const note = $('heat-note');
  if (!probs) { note.textContent = 'No valid draw yet, so only the allowed cells are shown.'; return; }
  let top = 0;
  probs.forEach((p, k) => { if (p > probs[top]) top = k; });
  const how = analysis.exact && !analysis.estimated ? 'Exact, from the counting tables.' : `Estimated from ${analysis.exact ? LOOP_SAMPLES : SEARCH_SAMPLES} sample draws.`;
  note.textContent = `${how} Most predictable pair: ${people[Math.floor(top / n)].name} → ${people[top % n].name} at ${Math.round(probs[top] * 100)}%. Outlined cells are the current draw.`;
}

/* ---------- group panel ---------- */
function renderRows(valid) {
  const list = $('rows');
  list.textContent = '';
  const colour = houseColours(state.people);
  state.people.forEach((p, i) => {
    const li = document.createElement('li');
    li.className = `row${valid.badIds.has(p.id) ? ' bad' : ''}`;
    li.dataset.id = p.id;
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.style.background = colour(p);
    const name = document.createElement('input');
    Object.assign(name, {type: 'text', value: p.name, maxLength: NAME_MAX, autocomplete: 'off'});
    name.dataset.field = 'name';
    name.setAttribute('aria-label', `Name of person ${i + 1}`);
    name.classList.toggle('invalid', valid.badIds.has(p.id));
    const house = document.createElement('input');
    Object.assign(house, {type: 'text', value: p.house, maxLength: HOUSE_MAX, autocomplete: 'off', placeholder: '—'});
    house.dataset.field = 'house';
    house.setAttribute('aria-label', `Household of ${p.name || `person ${i + 1}`}`);
    const del = document.createElement('button');
    Object.assign(del, {type: 'button', className: 'icon-btn', textContent: '×'});
    del.dataset.remove = p.id;
    del.setAttribute('aria-label', `Remove ${p.name || `person ${i + 1}`}`);
    li.append(chip, name, house, del);
    list.appendChild(li);
  });
  $('group-count').textContent = String(state.people.length);
}

function refreshRowMarks(valid) {
  const colour = houseColours(state.people);
  document.querySelectorAll('#rows .row').forEach((li) => {
    const p = state.people.find((x) => x.id === li.dataset.id);
    if (!p) return;
    li.classList.toggle('bad', valid.badIds.has(p.id));
    li.querySelector('.chip').style.background = colour(p);
    li.querySelector('[data-field="name"]').classList.toggle('invalid', valid.badIds.has(p.id));
  });
}

function renderPairs() {
  const byId = new Map(state.people.map((p) => [p.id, p]));
  const list = $('pairs');
  list.textContent = '';
  const pairs = state.blocked.filter(([a, b]) => byId.has(a) && byId.has(b));
  if (!pairs.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'None yet. Click two people on the wreath.';
    list.appendChild(li);
  }
  pairs.forEach(([a, b]) => {
    const li = document.createElement('li');
    const text = `${byId.get(a).name} & ${byId.get(b).name}`;
    li.append(text);
    const btn = document.createElement('button');
    Object.assign(btn, {type: 'button', textContent: '×'});
    btn.dataset.unblock = pairKey(a, b);
    btn.setAttribute('aria-label', `Unblock ${text}`);
    li.appendChild(btn);
    list.appendChild(li);
  });
  ['pick-a', 'pick-b'].forEach((id, k) => {
    const sel = $(id);
    const prev = sel.value;
    sel.textContent = '';
    state.people.forEach((p, i) => sel.add(new Option(p.name || `Person ${i + 1}`, p.id)));
    sel.value = state.people.some((p) => p.id === prev) ? prev : (state.people[k] || {}).id || '';
  });
}

/* ---------- draw panel and links ---------- */
function renderDrawPanel(valid) {
  document.querySelectorAll('input[name="mode"]').forEach((r) => { r.checked = r.value === state.mode; });
  $('mode-note').textContent = state.mode === 'loop'
    ? 'Gifts pass along one chain through everyone, perfect for opening presents in turn.'
    : 'Anyone may buy for anyone the rules allow. Two people can end up buying for each other.';
  const lastCount = Object.keys(state.last).filter((id) => state.people.some((p) => p.id === id)).length;
  $('avoid-last').checked = state.avoidLast && lastCount > 0;
  $('avoid-last').disabled = lastCount === 0;
  $('last-info').textContent = lastCount ? `(${lastCount} saved)` : '(none saved yet)';
  $('hidden').checked = state.hidden;
  ['event', 'budget', 'date'].forEach((k) => { if (document.activeElement !== $(k)) $(k).value = state[k]; });
  const canDraw = valid.ok && analysis.feasible;
  $('draw-btn').disabled = !canDraw;
  $('draw-btn').textContent = state.draw ? 'Draw again' : 'Draw names';
  $('save-last-btn').disabled = !state.draw;
  const fair = analysis && analysis.exact
    ? `Each of the ${formatCount(analysis.count)} ${state.mode === 'loop' ? 'loops' : 'draws'} is exactly equally likely.`
    : 'Large group: drawn by randomised search, most constrained person first.';
  $('draw-note').textContent = !valid.ok ? valid.msg : !analysis.feasible ? 'Fix the bottleneck shown under the wreath first.' : fair;
}

function renderLinks() {
  const list = $('links');
  list.textContent = '';
  const byId = new Map(state.people.map((p) => [p.id, p]));
  $('copy-all').disabled = !state.draw;
  if (!state.draw) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Draw names to get one private link per person.';
    list.appendChild(li);
    return;
  }
  state.people.forEach((p) => {
    const r = byId.get(state.draw[p.id]);
    if (!r) return;
    const li = document.createElement('li');
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = state.hidden ? p.name : `${p.name} → ${r.name}`;
    const btn = document.createElement('button');
    Object.assign(btn, {type: 'button', className: 'btn', textContent: 'Copy link'});
    btn.dataset.copy = p.id;
    btn.setAttribute('aria-label', `Copy ${p.name}'s reveal link`);
    li.append(who, btn);
    list.appendChild(li);
  });
}

/* ---------- render all ---------- */
function render({rows = true} = {}) {
  const valid = validatePeople(state.people);
  if (!analysis) analysis = analyse(state);
  if (rows) renderRows(valid); else refreshRowMarks(valid);
  renderWreath();
  renderCentre(valid);
  renderStatus(valid);
  renderPairs();
  renderDrawPanel(valid);
  renderHeat(valid);
  renderLinks();
}

function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ---------- actions ---------- */
function doDraw() {
  const valid = validatePeople(state.people);
  if (!valid.ok || !analysis || !analysis.feasible) return;
  const result = analysis.sample();
  if (!isValidDraw(result, analysis.allowed, analysis.n, state.mode)) {
    message = {text: 'That attempt broke a rule, so it was thrown away. Press Draw again.', tone: 'bad'};
    console.error('Wreathdraw: sampler returned an invalid draw', result);
    render({rows: false});
    return;
  }
  const draw = Object.fromEntries(result.map((r, i) => [state.people[i].id, state.people[r].id]));
  setState({draw});
  animateNext = true;
  const fair = analysis.exact ? ` One of ${formatCount(analysis.count)}, all equally likely.` : '';
  message = {text: state.hidden ? `Sealed: ${state.people.length} envelopes ready.${fair}` : `Drawn.${fair}`, tone: 'ok'};
  render({rows: false});
}

function toggleBlock(a, b) {
  if (!a || !b || a === b) { toast('Pick two different people.'); return; }
  const key = pairKey(a, b);
  const exists = state.blocked.some(([x, y]) => pairKey(x, y) === key);
  const blocked = exists ? state.blocked.filter(([x, y]) => pairKey(x, y) !== key) : [...state.blocked, [a, b]];
  const names = [a, b].map((id) => state.people.find((p) => p.id === id).name).join(' & ');
  setState({blocked}, {rules: true});
  message = {text: `${exists ? 'Unblocked' : 'Blocked'} ${names}. ${state.draw ? '' : 'Press Draw names for a fresh draw.'}`, tone: ''};
  render({rows: false});
}

function onNodeActivate(id) {
  if (!selectedId) selectedId = id;
  else if (selectedId === id) selectedId = null;
  else { const first = selectedId; selectedId = null; toggleBlock(first, id); return; }
  message = {text: '', tone: ''};
  render({rows: false});
  const node = document.querySelector(`.node[data-id="${id}"]`);
  if (node) node.focus();
}

function addPerson(e) {
  e.preventDefault();
  const name = $('new-name').value.trim().slice(0, NAME_MAX);
  const house = $('new-house').value.trim().slice(0, HOUSE_MAX);
  const err = $('add-error');
  if (!name) { err.textContent = 'Type a name first.'; $('new-name').focus(); return; }
  if (state.people.length >= MAX_PEOPLE) { err.textContent = `Wreathdraw handles up to ${MAX_PEOPLE} people.`; return; }
  if (state.people.some((p) => norm(p.name) === norm(name))) { err.textContent = `${name} is already in the group. Add an initial.`; return; }
  err.textContent = '';
  const person = {id: `p${state.nextId}`, name, house};
  setState({people: [...state.people, person], nextId: state.nextId + 1}, {rules: true});
  message = {text: `Added ${name}.`, tone: ''};
  $('new-name').value = '';
  render();
  $('new-name').focus();
}

function removePerson(id) {
  const person = state.people.find((p) => p.id === id);
  const last = Object.fromEntries(Object.entries(state.last).filter(([g, r]) => g !== id && r !== id));
  setState({
    people: state.people.filter((p) => p.id !== id),
    blocked: state.blocked.filter(([a, b]) => a !== id && b !== id),
    last
  }, {rules: true});
  if (selectedId === id) selectedId = null;
  message = {text: `Removed ${person ? person.name : 'person'}.`, tone: ''};
  render();
}

function editPerson(id, field, value) {
  const max = field === 'name' ? NAME_MAX : HOUSE_MAX;
  const people = state.people.map((p) => (p.id === id ? {...p, [field]: value.slice(0, max)} : p));
  setState({people}, {rules: field === 'house'});
  if (field === 'house') message = {text: '', tone: ''};
  clearTimeout(inputTimer);
  inputTimer = setTimeout(() => render({rows: false}), 180);
}

async function copyText(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch (err) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    toast(ok ? done : 'Copy failed. Your browser blocked the clipboard.');
    if (!ok) console.warn('Wreathdraw: clipboard unavailable', err);
  }
}

function copyLink(id) {
  const giver = state.people.find((p) => p.id === id);
  const receiver = state.people.find((p) => p.id === state.draw[id]);
  if (giver && receiver) copyText(revealLink(giver, receiver), `Copied ${giver.name}'s link. Send it only to them.`);
}

function copyAll() {
  if (!state.draw) return;
  const lines = state.people
    .map((p) => {
      const r = state.people.find((x) => x.id === state.draw[p.id]);
      return r ? `${p.name}: ${revealLink(p, r)}` : '';
    })
    .filter(Boolean);
  copyText(lines.join('\n'), `Copied ${lines.length} links.`);
}

function saveLast() {
  if (!state.draw) return;
  setState({last: {...state.draw}});
  analysis = null;
  message = {text: 'Saved as last year\'s draw. Next December, "Avoid last year\'s pairs" will steer clear of these.', tone: 'ok'};
  render({rows: false});
}

function resetDemo() {
  if (!confirm('Reset to the sample family? Your group, rules and draw will be replaced.')) return;
  state = sampleState();
  analysis = null;
  selectedId = null;
  message = {text: '', tone: ''};
  render();
  doDraw();
}

/* ---------- reveal screen ---------- */
function showReveal() {
  const m = location.hash.match(/^#reveal=([A-Za-z0-9_-]+)$/);
  const overlay = $('reveal');
  if (!m) { overlay.hidden = true; $('app').removeAttribute('aria-hidden'); return false; }
  const data = decodeReveal(m[1]);
  overlay.hidden = false;
  $('app').setAttribute('aria-hidden', 'true');
  $('gift-inner').hidden = true;
  $('unwrap').hidden = !data;
  $('reveal-event').textContent = data ? data.e || 'Gift swap' : 'Wreathdraw';
  $('reveal-hi').textContent = data ? `Hi ${data.g},` : 'This link looks damaged';
  if (!data) { $('reveal-details').textContent = ''; toast('Ask your organiser to copy the link again.'); return true; }
  $('recipient').textContent = data.r;
  $('reveal-details').textContent = [data.b && `Budget: ${data.b}`, data.d && `Swap day: ${data.d}`].filter(Boolean).join(' · ') || 'Keep it secret.';
  $('unwrap').focus();
  return true;
}

/* ---------- wiring ---------- */
function wire() {
  $('draw-btn').addEventListener('click', doDraw);
  $('save-last-btn').addEventListener('click', saveLast);
  $('reset-btn').addEventListener('click', resetDemo);
  $('copy-all').addEventListener('click', copyAll);
  $('add-form').addEventListener('submit', addPerson);
  $('block-btn').addEventListener('click', () => toggleBlock($('pick-a').value, $('pick-b').value));
  document.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener('change', () => {
    setState({mode: r.value}, {rules: true});
    message = {text: '', tone: ''};
    render({rows: false});
  }));
  $('avoid-last').addEventListener('change', (e) => { setState({avoidLast: e.target.checked}, {rules: true}); message = {text: '', tone: ''}; render({rows: false}); });
  $('hidden').addEventListener('change', (e) => { setState({hidden: e.target.checked}); message = {text: '', tone: ''}; render({rows: false}); });
  ['event', 'budget', 'date'].forEach((k) => $(k).addEventListener('input', (e) => setState({[k]: e.target.value})));
  $('rows').addEventListener('input', (e) => {
    const li = e.target.closest('.row');
    if (li && e.target.dataset.field) editPerson(li.dataset.id, e.target.dataset.field, e.target.value);
  });
  $('rows').addEventListener('click', (e) => { const id = e.target.dataset.remove; if (id) removePerson(id); });
  $('pairs').addEventListener('click', (e) => {
    const key = e.target.dataset.unblock;
    if (key) toggleBlock(...key.split('|'));
  });
  $('links').addEventListener('click', (e) => { const id = e.target.dataset.copy; if (id) copyLink(id); });
  const wreath = $('wreath');
  wreath.addEventListener('click', (e) => { const node = e.target.closest('.node'); if (node) onNodeActivate(node.dataset.id); });
  wreath.addEventListener('keydown', (e) => {
    const node = e.target.closest('.node');
    if (node && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onNodeActivate(node.dataset.id); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && selectedId) { selectedId = null; render({rows: false}); }
  });
  $('unwrap').addEventListener('click', () => { $('unwrap').hidden = true; $('gift-inner').hidden = false; $('rewrap').focus(); });
  $('rewrap').addEventListener('click', () => { $('gift-inner').hidden = true; $('unwrap').hidden = false; $('unwrap').focus(); });
  window.addEventListener('hashchange', showReveal);
}

function init() {
  wire();
  showReveal();
  const fresh = firstVisit && !state.draw;
  render();
  if (fresh && validatePeople(state.people).ok && analysis.feasible) doDraw();
}

init();
