'use strict';

/* ---------- constants ---------- */
const STORAGE_KEY = 'hourseam.v1';
const SLOTS = 48;
const HALF_HOUR = 30 * 60000;
const DAY_MS = 86400000;
const MAX_TEAM = 12;
const ROTATION_WEEKS = 8;
const ROTATION_CANDIDATES = 6;
const DST_DAYS = 140;
const WORST_WEIGHT = 1.5;
const COST = {work: 0, stretch: 2, personal: 4, sleep: 10, weekend: 5};
const DAY_START = 7 * 60;
const DAY_END = 22 * 60;
const LABELS = {work: 'working', stretch: 'stretch', personal: 'personal', sleep: 'asleep', weekend: 'weekend'};
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const SAMPLE_TEAM = [
  {id: 's1', name: 'Maya', tz: 'America/Los_Angeles', workStart: 540, workEnd: 1050, weekends: false},
  {id: 's2', name: 'Sam', tz: 'America/New_York', workStart: 540, workEnd: 1020, weekends: false},
  {id: 's3', name: 'Leila', tz: 'Europe/London', workStart: 540, workEnd: 1050, weekends: false},
  {id: 's4', name: 'Arjun', tz: 'Asia/Kolkata', workStart: 600, workEnd: 1110, weekends: false},
  {id: 's5', name: 'Kai', tz: 'Australia/Sydney', workStart: 510, workEnd: 1020, weekends: false},
];
const FALLBACK_ZONES = [
  'UTC', 'America/Los_Angeles', 'America/Denver', 'America/Chicago', 'America/New_York', 'America/Sao_Paulo',
  'Europe/London', 'Europe/Berlin', 'Europe/Paris', 'Europe/Helsinki', 'Africa/Lagos', 'Africa/Nairobi',
  'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney', 'Pacific/Auckland',
];

/* ---------- time-zone maths ---------- */
const formatters = new Map();

function formatterFor(tz) {
  if (!formatters.has(tz)) {
    formatters.set(tz, new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    }));
  }
  return formatters.get(tz);
}

function isValidZone(tz) {
  try {
    formatterFor(tz);
    return true;
  } catch (err) {
    formatters.delete(tz);
    return false;
  }
}

/** Minutes the zone is ahead of UTC at a given instant. */
function offsetMinutes(tz, ms) {
  const parts = {};
  formatterFor(tz).formatToParts(new Date(ms)).forEach((p) => { parts[p.type] = p.value; });
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute, +parts.second);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
}

/** Wall-clock details of an instant in a zone. */
function localParts(tz, ms) {
  const shifted = new Date(ms + offsetMinutes(tz, ms) * 60000);
  const minutes = shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
  return {
    minutes,
    weekday: shifted.getUTCDay(),
    date: shifted.getUTCDate(),
    month: shifted.getUTCMonth(),
    hhmm: pad(Math.floor(minutes / 60)) + ':' + pad(minutes % 60),
  };
}

/** UTC instant of 00:00 on a calendar date in a zone (fixed-point iteration handles DST). */
function zonedMidnight(tz, dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const base = Date.UTC(y, m - 1, d);
  let guess = base - offsetMinutes(tz, base) * 60000;
  for (let i = 0; i < 3; i += 1) {
    const next = base - offsetMinutes(tz, guess) * 60000;
    if (next === guess) break;
    guess = next;
  }
  return guess;
}

function pad(n) { return String(n).padStart(2, '0'); }

function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate());
}

function prettyDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return WEEKDAYS[wd] + ' ' + d + ' ' + MONTHS[m - 1];
}

function todayIn(tz) {
  const p = localParts(tz, Date.now());
  const year = new Date(Date.now() + offsetMinutes(tz, Date.now()) * 60000).getUTCFullYear();
  return year + '-' + pad(p.month + 1) + '-' + pad(p.date);
}

function deviceZone() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return tz && isValidZone(tz) ? tz : 'UTC';
}

function cityOf(tz) { return tz.split('/').pop().replace(/_/g, ' '); }

function slotLabel(slot) {
  const m = (slot * 30) % 1440;
  return pad(Math.floor(m / 60)) + ':' + pad(m % 60);
}

function minutesToHHMM(m) { return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }

function hhmmToMinutes(str) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(str || '');
  if (!match) return NaN;
  const h = +match[1];
  const m = +match[2];
  return h < 24 && m < 60 ? h * 60 + m : NaN;
}

/* ---------- cost model ---------- */
function classify(person, ms) {
  const p = localParts(person.tz, ms);
  const m = p.minutes;
  let kind;
  if (m >= person.workStart && m < person.workEnd) kind = 'work';
  else if ((m >= person.workStart - 60 && m < person.workStart) || (m >= person.workEnd && m < person.workEnd + 60)) kind = 'stretch';
  else if (m >= DAY_START && m < DAY_END) kind = 'personal';
  else kind = 'sleep';
  const weekend = !person.weekends && (p.weekday === 0 || p.weekday === 6);
  const cost = COST[kind] + (weekend ? COST.weekend : 0);
  return {kind, weekend, cost, label: weekend && kind !== 'sleep' ? 'weekend' : kind};
}

/** Per-person half-hour grid for one day (plus overflow for long meetings). */
function dayGrid(team, viewTz, dateStr) {
  const mid = zonedMidnight(viewTz, dateStr);
  const span = SLOTS + 3;
  return {
    mid,
    cells: team.map((person) => Array.from({length: span}, (_, i) => classify(person, mid + i * HALF_HOUR))),
  };
}

function slotCount(duration) { return Math.ceil(duration / 30); }

function scoreSlot(grid, start, duration) {
  const n = slotCount(duration);
  const per = grid.cells.map((cells) => {
    const covered = cells.slice(start, start + n);
    return covered.reduce((worst, c) => (c.cost > worst.cost ? c : worst), covered[0]);
  });
  const costs = per.map((c) => c.cost);
  const total = costs.reduce((a, b) => a + b, 0);
  const worst = costs.length ? Math.max(...costs) : 0;
  return {start, per, total, worst, score: total + WORST_WEIGHT * worst, worstIndex: costs.indexOf(worst)};
}

function rankSlots(grid, duration) {
  return Array.from({length: SLOTS}, (_, s) => scoreSlot(grid, s, duration))
    .sort((a, b) => a.score - b.score || a.worst - b.worst || a.start - b.start);
}

function topDistinct(ranked, count, gap) {
  return ranked.reduce((picked, slot) => {
    if (picked.length >= count) return picked;
    return picked.some((p) => Math.abs(p.start - slot.start) < gap) ? picked : [...picked, slot];
  }, []);
}

/** Greedy min-max rotation over the same weekday for several weeks. */
function planRotation(team, viewTz, dateStr, duration) {
  const weeks = Array.from({length: ROTATION_WEEKS}, (_, k) => addDays(dateStr, 7 * k));
  const grids = weeks.map((d) => dayGrid(team, viewTz, d));
  const fixedStart = rankSlots(grids[0], duration)[0].start;
  const fixed = grids.reduce((sums, g) => {
    const s = scoreSlot(g, fixedStart, duration);
    return sums.map((v, i) => v + s.per[i].cost);
  }, team.map(() => 0));

  const result = grids.reduce((acc, g, k) => {
    const options = topDistinct(rankSlots(g, duration), ROTATION_CANDIDATES, 2);
    const choice = options.map((opt) => {
      const next = acc.totals.map((v, i) => v + opt.per[i].cost);
      return {opt, next, peak: Math.max(...next), spread: Math.max(...next) - Math.min(...next)};
    }).sort((a, b) => a.peak - b.peak || a.opt.score - b.opt.score || a.spread - b.spread)[0];
    return {
      totals: choice.next,
      plan: [...acc.plan, {date: weeks[k], slot: choice.opt}],
    };
  }, {totals: team.map(() => 0), plan: []});

  return {fixedStart, fixed, rotation: result.totals, plan: result.plan};
}

/** Offset changes for every zone in the next DST_DAYS days. */
function scanDst(team, viewTz, dateStr, startSlot) {
  const zones = [...new Set([viewTz, ...team.map((p) => p.tz)])];
  const startNoon = Date.UTC(...dateParts(dateStr)) + DAY_MS / 2;
  const changes = new Map();
  zones.forEach((tz) => {
    let prev = offsetMinutes(tz, startNoon);
    for (let k = 1; k <= DST_DAYS; k += 1) {
      const off = offsetMinutes(tz, startNoon + k * DAY_MS);
      if (off !== prev) {
        const day = addDays(dateStr, k);
        const list = changes.get(day) || [];
        changes.set(day, [...list, {tz, delta: off - prev}]);
        prev = off;
      }
    }
  });
  return [...changes.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([day, zoneChanges]) => {
    const before = zonedMidnight(viewTz, addDays(day, -2)) + startSlot * HALF_HOUR;
    const after = zonedMidnight(viewTz, addDays(day, 1)) + startSlot * HALF_HOUR;
    const moved = team.map((person) => ({
      person, was: localParts(person.tz, before).hhmm, now: localParts(person.tz, after).hhmm,
    })).filter((x) => x.was !== x.now);
    return {day, zoneChanges, moved};
  });
}

function dateParts(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return [y, m - 1, d];
}

/* ---------- state ---------- */
function defaultState() {
  const team = SAMPLE_TEAM.map((p) => ({...p}));
  const viewTz = team[0].tz;
  const date = todayIn(viewTz);
  const best = rankSlots(dayGrid(team, viewTz, date), 60)[0];
  return {team, date, duration: 60, viewTz, startSlot: best ? best.start : 18};
}

function sanitizePerson(p) {
  if (!p || typeof p !== 'object') return null;
  const name = String(p.name || '').trim().slice(0, 24);
  const ok = name && typeof p.tz === 'string' && isValidZone(p.tz)
    && Number.isInteger(p.workStart) && Number.isInteger(p.workEnd)
    && p.workStart >= 0 && p.workEnd <= 1440 && p.workEnd > p.workStart;
  return ok ? {id: String(p.id || uid()), name, tz: p.tz, workStart: p.workStart, workEnd: p.workEnd, weekends: !!p.weekends} : null;
}

function loadState() {
  const fallback = defaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const saved = JSON.parse(raw);
    const team = Array.isArray(saved.team) ? saved.team.map(sanitizePerson).filter(Boolean).slice(0, MAX_TEAM) : fallback.team;
    const duration = [30, 45, 60, 90].includes(saved.duration) ? saved.duration : 60;
    const viewTz = typeof saved.viewTz === 'string' && isValidZone(saved.viewTz) ? saved.viewTz : fallback.viewTz;
    const today = todayIn(viewTz);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(saved.date || '') && saved.date >= today ? saved.date : today;
    const startSlot = Number.isInteger(saved.startSlot) && saved.startSlot >= 0 && saved.startSlot < SLOTS ? saved.startSlot : fallback.startSlot;
    return {team, date, duration, viewTz, startSlot};
  } catch (err) {
    console.warn('Hourseam: saved data was unreadable, using the sample team.', err);
    return fallback;
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Hourseam: could not save to localStorage.', err);
  }
}

function uid() { return 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }

let state = loadState();
let cache = null;

function setState(patch, opts = {}) {
  state = {...state, ...patch};
  saveState();
  if (opts.selectionOnly) renderSelection();
  else renderAll();
}

/* ---------- DOM helpers ---------- */
const $ = (id) => document.getElementById(id);

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'text') node.textContent = v;
    else if (k === 'class') node.className = v;
    else node.setAttribute(k, v);
  });
  children.forEach((c) => node.append(c));
  return node;
}

let toastTimer = 0;
function toast(msg, isError) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.toggle('err', !!isError);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

/* ---------- rendering ---------- */
function compute() {
  const grid = dayGrid(state.team, state.viewTz, state.date);
  const ranked = state.team.length ? rankSlots(grid, state.duration) : [];
  return {
    grid,
    best: topDistinct(ranked, 3, 2),
    rotation: state.team.length ? planRotation(state.team, state.viewTz, state.date, state.duration) : null,
  };
}

function renderAll() {
  cache = compute();
  renderControls();
  renderTimeline();
  renderSuggestions();
  renderRotation();
  renderDst();
  renderTeam();
  renderSelection();
}

function renderControls() {
  $('date').value = state.date;
  $('duration').value = String(state.duration);
  const zones = [...new Set([...state.team.map((p) => p.tz), state.viewTz, deviceZone()])];
  const select = $('viewTz');
  select.replaceChildren(...zones.map((tz) => {
    const owners = state.team.filter((p) => p.tz === tz).map((p) => p.name);
    const label = cityOf(tz) + (owners.length ? ' (' + owners.join(', ') + ')' : tz === deviceZone() ? ' (this device)' : '');
    return el('option', {value: tz, text: label});
  }));
  select.value = state.viewTz;
  $('tl-sub').textContent = prettyDate(state.date) + ' in ' + cityOf(state.viewTz) + '. Click, drag or use arrow keys to pick a start time.';
}

function renderTimeline() {
  const has = state.team.length > 0;
  $('emptyTeam').hidden = has;
  $('rows').hidden = !has;
  $('axis').hidden = !has;
  $('axis').replaceChildren(el('span'), ...[0, 3, 6, 9, 12, 15, 18, 21].map((h) => el('span', {text: pad(h)})));
  const now = Date.now();
  const rows = state.team.map((person, idx) => {
    const cells = cache.grid.cells[idx].slice(0, SLOTS);
    const band = el('div', {class: 'band'}, cells.map((c) => el('i', {class: c.kind + (c.weekend ? ' wk' : ''), title: LABELS[c.label]})));
    for (let s = 0; s < SLOTS; s += 6) {
      const local = localParts(person.tz, cache.grid.mid + s * HALF_HOUR);
      const hour = el('span', {class: 'hour' + (cells[s].kind === 'sleep' ? ' dark' : ''), text: local.hhmm.slice(0, 2)});
      hour.style.left = 'calc(' + (100 * s / SLOTS) + '% + 4px)';
      band.append(hour);
    }
    band.append(el('span', {class: 'sel'}), el('span', {class: 'now'}));
    const who = el('div', {class: 'who'}, [
      el('b', {text: person.name}),
      el('small', {}, [el('span', {text: cityOf(person.tz)}), el('time', {class: 'clock', 'data-tz': person.tz, text: localParts(person.tz, now).hhmm})]),
    ]);
    return el('div', {class: 'row'}, [who, band]);
  });
  $('rows').replaceChildren(...rows);
  updateNow();
}

function updateNow() {
  if (!cache) return;
  const offset = (Date.now() - cache.grid.mid) / 60000;
  $('rows').style.setProperty('--now', offset >= 0 && offset < 1440 ? offset.toFixed(1) : '-100');
  document.querySelectorAll('.clock').forEach((c) => { c.textContent = localParts(c.dataset.tz, Date.now()).hhmm; });
}

function renderSelection() {
  const rows = $('rows');
  const n = slotCount(state.duration);
  rows.style.setProperty('--s', state.startSlot);
  rows.style.setProperty('--d', Math.min(n, SLOTS - state.startSlot));
  const label = slotLabel(state.startSlot);
  rows.setAttribute('aria-valuenow', state.startSlot);
  rows.setAttribute('aria-valuetext', label + ' in ' + cityOf(state.viewTz));
  $('startRange').value = state.startSlot;
  $('startLabel').textContent = label + ' to ' + slotLabel(state.startSlot + n) + ' ' + cityOf(state.viewTz);
  const s = state.team.length ? scoreSlot(cache.grid, state.startSlot, state.duration) : null;
  $('selSummary').textContent = s ? '· cost ' + fmt(s.score) : '';
  const items = state.team.map((person, i) => {
    const start = cache.grid.mid + state.startSlot * HALF_HOUR;
    const lp = localParts(person.tz, start);
    const end = localParts(person.tz, start + state.duration * 60000);
    const c = s.per[i];
    return el('li', {}, [
      el('span', {class: 'nm', text: person.name + ' · ' + cityOf(person.tz)}),
      el('span', {class: 'tm', text: WEEKDAYS[lp.weekday] + ' ' + lp.hhmm + '–' + end.hhmm}),
      el('span', {class: 'badge ' + c.label, text: LABELS[c.label] + (c.cost ? ' · ' + c.cost : '')}),
    ]);
  });
  $('selList').replaceChildren(...items);
  document.querySelectorAll('.slot').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.start === state.startSlot)));
}

function fmt(n) { return Number.isInteger(n) ? String(n) : n.toFixed(1); }

function renderSuggestions() {
  const list = $('slots');
  if (!state.team.length) {
    list.replaceChildren(el('li', {class: 'sub', text: 'Add at least one person to see suggestions.'}));
    return;
  }
  list.replaceChildren(...cache.best.map((slot, i) => {
    const worst = state.team[slot.worstIndex];
    const btn = el('button', {type: 'button', class: 'slot', 'data-start': slot.start, 'aria-pressed': 'false'}, [
      el('span', {class: 'rank', text: String(i + 1)}),
      el('span', {class: 'time', text: slotLabel(slot.start) + '–' + slotLabel(slot.start + slotCount(state.duration))}),
      el('span', {class: 'score'}, [el('b', {text: fmt(slot.score)}), 'cost']),
      el('span', {class: 'info'}, [
        el('span', {class: 'dots', 'aria-hidden': 'true'}, slot.per.map((c) => el('i', {class: c.label}))),
        el('span', {text: slot.worst === 0 ? 'Inside everyone\'s working hours' : 'Hardest for ' + worst.name + ' (' + LABELS[slot.per[slot.worstIndex].label] + ')'}),
      ]),
    ]);
    btn.addEventListener('click', () => setState({startSlot: slot.start}, {selectionOnly: true}));
    return el('li', {}, [btn]);
  }));
}

function renderRotation() {
  const body = $('rotTable').querySelector('tbody');
  const rot = cache.rotation;
  if (!rot) {
    body.replaceChildren();
    $('rotBars').replaceChildren(el('p', {class: 'sub', text: 'Add people to plan a rotation.'}));
    $('rotVerdict').textContent = '';
    return;
  }
  $('rotSub').textContent = 'Every ' + WEEKDAYS[new Date(Date.UTC(...dateParts(state.date))).getUTCDay()] + ' for 8 weeks, times in ' + cityOf(state.viewTz) + '.';
  body.replaceChildren(...rot.plan.map((w, k) => {
    const worst = w.slot.worst === 0 ? 'nobody' : state.team[w.slot.worstIndex].name;
    return el('tr', {}, [
      el('td', {text: String(k + 1)}),
      el('td', {text: prettyDate(w.date)}),
      el('td', {class: 'mono', text: slotLabel(w.slot.start)}),
      el('td', {text: worst}),
    ]);
  }));
  const max = Math.max(1, ...rot.fixed, ...rot.rotation);
  const bar = (cls, v) => {
    const b = el('b');
    b.style.width = (100 * v / max) + '%';
    return el('div', {class: 'bar ' + cls, title: v + ' cost points'}, [b]);
  };
  $('rotBars').replaceChildren(
    el('div', {class: 'bar-key'}, [
      el('span', {}, [el('i', {class: 'c-fixed', style: 'background:var(--danger)'}), 'Fixed ' + slotLabel(rot.fixedStart) + ' every week']),
      el('span', {}, [el('i', {style: 'background:var(--work)'}), 'Rotation']),
    ]),
    ...state.team.map((p, i) => el('div', {class: 'bar-row', 'aria-label': p.name + ': fixed ' + rot.fixed[i] + ', rotation ' + rot.rotation[i]}, [
      el('span', {class: 'nm', text: p.name}),
      el('div', {class: 'bar-pair'}, [bar('fixed', rot.fixed[i]), bar('rotate', rot.rotation[i])]),
    ])),
  );
  $('rotVerdict').textContent = verdict(rot);
}

function verdict(rot) {
  const total = (arr) => arr.reduce((a, b) => a + b, 0);
  const fixedMax = Math.max(...rot.fixed);
  const rotMax = Math.max(...rot.rotation);
  if (fixedMax === 0) return 'The best slot sits inside everyone\'s working hours: no rotation needed.';
  const who = state.team[rot.fixed.indexOf(fixedMax)].name;
  const share = (v, arr) => Math.round(100 * v / Math.max(1, total(arr)));
  if (rotMax >= fixedMax) {
    return 'One fixed slot is already the fairest option here: ' + who + ' carries ' + share(fixedMax, rot.fixed) + '% of the cost.';
  }
  return 'With one fixed slot ' + who + ' carries ' + share(fixedMax, rot.fixed) + '% of all the pain. Rotating cuts the heaviest load from '
    + fixedMax + ' to ' + rotMax + ' points over 8 weeks.';
}

function renderDst() {
  const list = $('dstList');
  if (!state.team.length) {
    list.replaceChildren(el('li', {class: 'calm', text: 'Add people to watch their clock changes.'}));
    return;
  }
  const changes = scanDst(state.team, state.viewTz, state.date, state.startSlot);
  if (!changes.length) {
    list.replaceChildren(el('li', {class: 'calm', text: 'No clock changes in the next 20 weeks. The meeting stays put for everyone.'}));
    return;
  }
  list.replaceChildren(...changes.slice(0, 6).map((c) => {
    const zones = c.zoneChanges.map((z) => cityOf(z.tz) + ' ' + (z.delta > 0 ? '+' : '−') + Math.abs(z.delta / 60) + 'h').join(', ');
    const shift = c.moved.length
      ? el('p', {class: 'shift'}, c.moved.flatMap((m, i) => [
        (i ? ' · ' : '') + m.person.name + ' ', el('b', {text: m.was + ' → ' + m.now}),
      ]))
      : el('p', {class: 'shift', text: 'Everyone shifts together: local times stay the same.'});
    return el('li', {class: c.moved.length ? '' : 'calm'}, [
      el('p', {}, [el('span', {class: 'when', text: prettyDate(c.day)}), ' · clocks change in ' + zones]),
      shift,
    ]);
  }));
}

function renderTeam() {
  $('teamList').replaceChildren(...state.team.map((p) => {
    const remove = el('button', {type: 'button', class: 'icon-btn', 'aria-label': 'Remove ' + p.name, text: '×'});
    remove.addEventListener('click', () => {
      setState({team: state.team.filter((x) => x.id !== p.id)});
      toast(p.name + ' removed');
    });
    return el('li', {}, [
      el('div', {class: 'meta'}, [
        el('b', {text: p.name}),
        el('small', {text: p.tz + ' · ' + minutesToHHMM(p.workStart) + '–' + minutesToHHMM(p.workEnd) + (p.weekends ? ' · weekends' : '')}),
      ]),
      remove,
    ]);
  }));
}

/* ---------- invite ---------- */
function inviteText() {
  const start = cache.grid.mid + state.startSlot * HALF_HOUR;
  const end = start + state.duration * 60000;
  const lines = state.team.map((p) => {
    const a = localParts(p.tz, start);
    const b = localParts(p.tz, end);
    return '• ' + p.name + ' (' + cityOf(p.tz) + '): ' + WEEKDAYS[a.weekday] + ' ' + a.date + ' ' + MONTHS[a.month] + ', ' + a.hhmm + '–' + b.hhmm;
  });
  return ['Team call · ' + state.duration + ' min', ...lines, '', 'Planned with Hourseam'].join('\n');
}

async function copyInvite() {
  if (!state.team.length) {
    toast('Add someone to the team first', true);
    return;
  }
  const text = inviteText();
  try {
    await navigator.clipboard.writeText(text);
    toast('Invite copied for ' + state.team.length + ' people');
  } catch (err) {
    const area = el('textarea', {'aria-hidden': 'true'});
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand && document.execCommand('copy');
    area.remove();
    toast(ok ? 'Invite copied' : 'Copy blocked by the browser', !ok);
  }
}

/* ---------- interaction ---------- */
function slotFromPointer(evt) {
  const band = $('rows').querySelector('.band');
  if (!band) return null;
  const rect = band.getBoundingClientRect();
  const x = Math.min(Math.max(evt.clientX - rect.left, 0), rect.width - 1);
  return Math.floor(x / rect.width * SLOTS);
}

function bindTimeline() {
  const rows = $('rows');
  let dragging = false;
  const move = (evt) => {
    const s = slotFromPointer(evt);
    if (s !== null && s !== state.startSlot) setState({startSlot: s}, {selectionOnly: true});
  };
  rows.addEventListener('pointerdown', (evt) => {
    dragging = true;
    rows.setPointerCapture(evt.pointerId);
    move(evt);
  });
  rows.addEventListener('pointermove', (evt) => { if (dragging) move(evt); });
  const stop = () => {
    if (!dragging) return;
    dragging = false;
    renderDst();
  };
  rows.addEventListener('pointerup', stop);
  rows.addEventListener('pointercancel', stop);
  rows.addEventListener('keydown', (evt) => {
    const steps = {ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -4, PageUp: 4};
    let next = state.startSlot;
    if (evt.key in steps) next += steps[evt.key];
    else if (evt.key === 'Home') next = 0;
    else if (evt.key === 'End') next = SLOTS - 1;
    else return;
    evt.preventDefault();
    setState({startSlot: Math.min(Math.max(next, 0), SLOTS - 1)}, {selectionOnly: true});
    renderDst();
  });
}

function bindControls() {
  $('date').addEventListener('change', (e) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) setState({date: e.target.value});
    else e.target.value = state.date;
  });
  $('duration').addEventListener('change', (e) => setState({duration: +e.target.value}));
  $('viewTz').addEventListener('change', (e) => setState({viewTz: e.target.value}));
  $('startRange').addEventListener('input', (e) => setState({startSlot: +e.target.value}, {selectionOnly: true}));
  $('startRange').addEventListener('change', renderDst);
  $('copyInvite').addEventListener('click', copyInvite);
  $('controls').addEventListener('submit', (e) => e.preventDefault());
  const sample = () => {
    setState(defaultState());
    toast('Sample team loaded');
  };
  $('resetSample').addEventListener('click', sample);
  $('emptySample').addEventListener('click', sample);
  $('addForm').addEventListener('submit', addPerson);
}

function addPerson(evt) {
  evt.preventDefault();
  const err = $('addError');
  const name = $('addName').value.trim().slice(0, 24);
  const tz = $('addTz').value.trim();
  const workStart = hhmmToMinutes($('addStart').value);
  const workEnd = hhmmToMinutes($('addEnd').value);
  let problem = '';
  if (!name) problem = 'Give the person a name.';
  else if (state.team.length >= MAX_TEAM) problem = 'A team can have up to ' + MAX_TEAM + ' people.';
  else if (!tz || !isValidZone(tz)) problem = 'Pick a time zone from the list, like Europe/Berlin.';
  else if (Number.isNaN(workStart) || Number.isNaN(workEnd)) problem = 'Enter working hours as HH:MM.';
  else if (workEnd <= workStart) problem = 'Work must end after it starts (same day).';
  err.textContent = problem;
  if (problem) return;
  const person = {id: uid(), name, tz, workStart, workEnd, weekends: $('addWeekends').checked};
  setState({team: [...state.team, person]});
  evt.target.reset();
  $('addStart').value = '09:00';
  $('addEnd').value = '17:30';
  toast(name + ' added in ' + cityOf(tz));
}

function fillZones() {
  const zones = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : FALLBACK_ZONES;
  $('tzList').replaceChildren(...zones.map((z) => el('option', {value: z})));
}

function init() {
  fillZones();
  bindControls();
  bindTimeline();
  renderAll();
  setInterval(updateNow, 30000);
}

init();
