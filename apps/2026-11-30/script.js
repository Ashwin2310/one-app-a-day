'use strict';

/* ---------- constants ---------- */
const STORE_KEY = 'ringtally.v1';
const DAY_MS = 86400000;
const RADAR_DAYS = 30;
const RADAR_MAX = 8;
const RING = {cx: 300, cy: 300, track: 228, width: 54, label: 170, step: 19, maxR: 292};
const FV_RATE = 0.05;
const FV_YEARS = 5;
const MAX_PRICE = 100000;
const CUT_COUNT = 3;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const CYCLES = {
  weekly: {label: 'weekly', short: '/wk', perMonth: 52 / 12},
  monthly: {label: 'monthly', short: '/mo', perMonth: 1},
  quarterly: {label: 'quarterly', short: '/qtr', perMonth: 1 / 3},
  yearly: {label: 'yearly', short: '/yr', perMonth: 1 / 12}
};
const CATEGORIES = {
  streaming: {label: 'Streaming', color: '#F472B6', rotate: true},
  music: {label: 'Music & audio', color: '#A78BFA', rotate: true},
  software: {label: 'Software', color: '#60A5FA', rotate: false, overlap: false},
  cloud: {label: 'Cloud storage', color: '#5EEAD4', rotate: false},
  fitness: {label: 'Fitness', color: '#FBBF24', rotate: false},
  news: {label: 'News & reading', color: '#FB923C', rotate: true},
  other: {label: 'Other', color: '#94A3B8', rotate: false, overlap: false}
};
/* scale makes "expensive per use" thresholds sensible in every currency */
const CURRENCIES = {
  GBP: {scale: 1}, USD: {scale: 1}, EUR: {scale: 1}, INR: {scale: 90}, JPY: {scale: 160}
};
const CUT_THRESHOLD = 1.5;
const SAMPLE = [
  ['Cinedrift', 10.99, 'monthly', 6, 'streaming', 12, null],
  ['Reelhouse', 7.99, 'monthly', 17, 'streaming', 3, null],
  ['Nightcast+', 5.99, 'monthly', 24, 'streaming', 1, null],
  ['Tunebox', 10.99, 'monthly', 11, 'music', 40, null],
  ['Pagefold Audio', 24.99, 'quarterly', 40, 'music', 2, null],
  ['Cloudvault 200GB', 2.49, 'monthly', 12, 'cloud', 30, null],
  ['Shieldnet VPN', 59.99, 'yearly', 101, 'software', 2, null],
  ['Sketchloft Pro', 119.88, 'yearly', 108, 'software', 6, null],
  ['Ironworks Gym', 34, 'monthly', 2, 'fitness', 3, null],
  ['The Daily Ledger', 1.99, 'weekly', 3, 'news', 8, null],
  ['Lumen Learn', 9.99, 'monthly', 4, 'other', 2, 4]
];

/* ---------- date helpers (local, date-only) ---------- */
const today = startOfDay(new Date());
function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
function daysBetween(a, b) { return Math.round((startOfDay(b) - startOfDay(a)) / DAY_MS); }
function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }
function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function parseIso(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}
function addMonthsClamped(d, months, anchor) {
  const total = d.getMonth() + months;
  const y = d.getFullYear() + Math.floor(total / 12);
  const m = ((total % 12) + 12) % 12;
  return new Date(y, m, Math.min(anchor, daysInMonth(y, m)));
}
function addCycle(d, cycle, anchor) {
  if (cycle === 'weekly') return addDays(d, 7);
  const months = {monthly: 1, quarterly: 3, yearly: 12}[cycle];
  return addMonthsClamped(d, months, anchor);
}
function fmtDate(d) { return `${d.getDate()} ${MONTHS[d.getMonth()]}`; }

/* ---------- money ---------- */
let state = loadState();
function money(v, compact) {
  const big = compact && Math.abs(v) >= 1000;
  const opts = {style: 'currency', currency: state.currency};
  if (big) Object.assign(opts, {maximumFractionDigits: 0, minimumFractionDigits: 0});
  try { return new Intl.NumberFormat(undefined, opts).format(v); }
  catch (e) { return `${v.toFixed(2)} ${state.currency}`; }
}
function scale() { return (CURRENCIES[state.currency] || CURRENCIES.GBP).scale; }

/* ---------- state ---------- */
function makeId() { return Date.now().toString(36) + Math.floor(performance.now() * 1000).toString(36).slice(-4) + Math.random().toString(36).slice(2, 6); }
function sampleSubs() {
  return SAMPLE.map(([name, price, cycle, inDays, category, uses, trialIn], i) => {
    const trialEnd = trialIn === null ? null : iso(addDays(today, trialIn));
    return {id: `s${i}`, name, price, cycle, next: trialEnd || iso(addDays(today, inDays)), category, uses, trialEnd, cancelled: false};
  });
}
function validSub(s) {
  return s && typeof s.name === 'string' && s.name.trim() && Number.isFinite(s.price) && s.price > 0 &&
    CYCLES[s.cycle] && CATEGORIES[s.category] && parseIso(s.next) && Number.isFinite(s.uses) && s.uses >= 0;
}
function loadState() {
  const fallback = {currency: 'GBP', subs: sampleSubs()};
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return fallback;
    const data = JSON.parse(raw);
    const subs = Array.isArray(data.subs) ? data.subs.filter(validSub) : [];
    const currency = CURRENCIES[data.currency] ? data.currency : 'GBP';
    return {currency, subs: subs.map((s) => ({...s, trialEnd: parseIso(s.trialEnd) ? s.trialEnd : null, cancelled: !!s.cancelled}))};
  } catch (e) {
    console.warn('Ringtally: could not read saved data, using sample.', e);
    return fallback;
  }
}
function saveState() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch (e) { showToast('Could not save: browser storage is full or blocked.'); }
}
function setState(next) { state = next; saveState(); render(); }

/* ---------- calculations ---------- */
function monthly(sub) { return sub.price * CYCLES[sub.cycle].perMonth; }
function isTrial(sub) { const t = parseIso(sub.trialEnd); return !!t && t >= today; }
function firstCharge(sub) {
  const anchorDate = parseIso(sub.next);
  const trial = isTrial(sub) ? parseIso(sub.trialEnd) : null;
  let d = trial && trial > anchorDate ? trial : anchorDate;
  const anchor = d.getDate();
  let guard = 0;
  while (d < today && guard++ < 2000) d = addCycle(d, sub.cycle, anchor);
  return d;
}
function chargesWithin(sub, days) {
  const end = addDays(today, days);
  const out = [];
  let d = firstCharge(sub);
  const anchor = d.getDate();
  while (d < end && out.length < 400) {
    out.push({sub, date: d, offset: daysBetween(today, d), amount: sub.price});
    d = addCycle(d, sub.cycle, anchor);
  }
  return out;
}
function yearLength() { return daysBetween(new Date(today.getFullYear(), today.getMonth(), 1), new Date(today.getFullYear() + 1, today.getMonth(), 1)); }
function perUse(sub) { return sub.uses > 0 ? monthly(sub) / sub.uses : Infinity; }
function valueScore(sub) { const u = Math.max(sub.uses, 0.25); return (monthly(sub) / u) * 0.7 + monthly(sub) * 0.3; }
function futureValue(perMonth) {
  const r = FV_RATE / 12;
  const n = FV_YEARS * 12;
  return perMonth * ((Math.pow(1 + r, n) - 1) / r);
}
function active() { return state.subs.filter((s) => !s.cancelled); }
function monthBuckets(charges) {
  const base = today.getMonth();
  const buckets = Array.from({length: 12}, (_, k) => ({month: (base + k) % 12, total: 0, count: 0}));
  charges.forEach((c) => {
    if (c.sub.cancelled) return;
    const b = buckets[(c.date.getMonth() - base + 12) % 12];
    b.total += c.amount;
    b.count += 1;
  });
  return buckets;
}
function overlaps() {
  const groups = {};
  active().forEach((s) => { groups[s.category] = [...(groups[s.category] || []), s]; });
  return Object.entries(groups)
    .filter(([cat, list]) => list.length > 1 && CATEGORIES[cat].overlap !== false)
    .map(([cat, list]) => {
      const sorted = [...list].sort((a, b) => b.uses - a.uses);
      const rest = sorted.slice(1);
      return {cat, keep: sorted[0], rest, save: rest.reduce((t, s) => t + monthly(s), 0) * 12};
    })
    .sort((a, b) => b.save - a.save);
}

/* ---------- DOM helpers ---------- */
const $ = (id) => document.getElementById(id);
const SVGNS = 'http://www.w3.org/2000/svg';
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
}
function svgEl(tag, attrs) {
  const el = document.createElementNS(SVGNS, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  return el;
}
function tween(el, value, fmt) {
  const from = Number(el.dataset.v || 0);
  el.dataset.v = value;
  if (reduceMotion || from === value) { el.textContent = fmt(value); return; }
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / 450);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = fmt(from + (value - from) * eased);
    if (p < 1 && Number(el.dataset.v) === value) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---------- view state (not persisted) ---------- */
const view = {activeMonth: null, charges: [], buckets: [], yl: 365};

/* ---------- ring ---------- */
function polar(angle, r) {
  const a = (angle - 90) * Math.PI / 180;
  return [RING.cx + r * Math.cos(a), RING.cy + r * Math.sin(a)];
}
function arcPath(a0, a1, r) {
  const [x0, y0] = polar(a0, r);
  const [x1, y1] = polar(a1, r);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}
function placeDots(charges) {
  const maxAmt = Math.max(...charges.map((c) => c.amount), 1);
  const placed = [];
  return charges.map((c) => {
    const r = 5 + 10 * Math.sqrt(c.amount / maxAmt);
    const angle = (c.offset / view.yl) * 360;
    let radius = RING.track;
    for (let layer = 0; layer < 6; layer++) {
      radius = Math.min(RING.track + layer * RING.step, RING.maxR - r);
      const [x, y] = polar(angle, radius);
      if (!placed.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r + 1.5)) break;
    }
    const [x, y] = polar(angle, radius);
    const dot = {...c, x, y, r};
    placed.push(dot);
    return dot;
  });
}
function renderRing() {
  const svg = $('ring');
  svg.textContent = '';
  const monthStart = (k) => new Date(today.getFullYear(), today.getMonth() + k, 1);
  const peak = peakIndex();
  view.buckets.forEach((b, k) => {
    const a0 = (daysBetween(today, monthStart(k)) / view.yl) * 360 + 0.9;
    const a1 = (daysBetween(today, monthStart(k + 1)) / view.yl) * 360 - 0.9;
    const seg = svgEl('path', {d: arcPath(a0, a1, RING.track), 'stroke-width': RING.width, class: `seg${k === peak ? ' peak' : ''}${k === view.activeMonth ? ' active' : ''}`,
      tabindex: 0, role: 'button', 'aria-pressed': String(k === view.activeMonth), 'data-k': k,
      'aria-label': `${MONTHS_LONG[b.month]}: ${money(b.total)} across ${b.count} charges`});
    svg.appendChild(seg);
    const [lx, ly] = polar((a0 + a1) / 2, RING.label);
    const label = svgEl('text', {x: lx, y: ly, class: `month-label${k === peak ? ' peak' : ''}`});
    label.textContent = MONTHS[b.month].toUpperCase();
    svg.appendChild(label);
  });
  const [tx0, ty0] = polar(0, RING.track - RING.width / 2 - 6);
  const [tx1, ty1] = polar(0, RING.track + RING.width / 2 + 6);
  svg.appendChild(svgEl('line', {x1: tx0, y1: ty0, x2: tx1, y2: ty1, class: 'today-tick'}));
  const dots = placeDots(view.charges);
  const firstLive = dots.findIndex((d) => !d.sub.cancelled);
  dots.forEach((d, i) => {
    const cat = CATEGORIES[d.sub.category];
    const c = svgEl('circle', {cx: d.x.toFixed(2), cy: d.y.toFixed(2), r: d.r.toFixed(2), fill: cat.color,
      class: `dot${d.sub.cancelled ? ' off' : ''}${isTrial(d.sub) && i === dots.findIndex((x) => x.sub === d.sub) ? ' trial' : ''}`,
      tabindex: i === Math.max(firstLive, 0) ? 0 : -1, role: 'img', 'data-i': i,
      'aria-label': `${d.sub.name}, ${money(d.amount)} on ${fmtDate(d.date)}${d.sub.cancelled ? ', cancelled' : ''}`});
    c.style.animationDelay = reduceMotion ? '0s' : `${Math.min(i * 6, 600)}ms`;
    svg.appendChild(c);
  });
  view.dots = dots;
}
function peakIndex() {
  let best = -1;
  view.buckets.forEach((b, k) => { if (b.total > 0 && (best < 0 || b.total > view.buckets[best].total)) best = k; });
  return best;
}
function showCenter(k) {
  if (k === null || k === undefined || !view.buckets[k]) {
    const total = view.buckets.reduce((t, b) => t + b.total, 0);
    $('centerLabel').textContent = 'Next 12 months';
    $('centerValue').textContent = money(total, true);
    $('centerNote').textContent = state.subs.length ? 'tap a month or a dot' : 'add a subscription';
    return;
  }
  const b = view.buckets[k];
  $('centerLabel').textContent = MONTHS_LONG[b.month];
  $('centerValue').textContent = money(b.total, true);
  $('centerNote').textContent = `${b.count} charge${b.count === 1 ? '' : 's'}${k === peakIndex() ? ' · heaviest' : ''}`;
}
function showTip(i) {
  const d = view.dots[i];
  if (!d) return;
  const tip = $('tip');
  const extra = isTrial(d.sub) && daysBetween(today, d.date) === daysBetween(today, firstCharge(d.sub)) ? ' · first charge after trial' : '';
  tip.innerHTML = `<b>${esc(d.sub.name)}</b>${esc(money(d.amount))} · ${esc(fmtDate(d.date))}<br><span>${esc(CATEGORIES[d.sub.category].label)}${d.sub.cancelled ? ' · cancelled' : ''}${extra}</span>`;
  const box = $('ring').getBoundingClientRect();
  const k = (d.date.getMonth() - today.getMonth() + 12) % 12;
  tip.style.left = `${(d.x / 600) * box.width}px`;
  tip.style.top = `${(d.y / 600) * box.height}px`;
  tip.hidden = false;
  showCenter(k);
}
function hideTip() { $('tip').hidden = true; showCenter(view.activeMonth); }
function setActiveMonth(k) {
  view.activeMonth = view.activeMonth === k ? null : k;
  renderRingAndBars();
}

/* ---------- bars and legend ---------- */
function renderBars() {
  const max = Math.max(...view.buckets.map((b) => b.total), 1);
  const peak = peakIndex();
  $('bars').innerHTML = view.buckets.map((b, k) => `
    <button type="button" class="bar${k === peak ? ' peak' : ''}${k === view.activeMonth ? ' active' : ''}" data-k="${k}" role="listitem"
      aria-pressed="${k === view.activeMonth}" aria-label="${MONTHS_LONG[b.month]}: ${esc(money(b.total))}">
      <i style="height:${Math.max(3, (b.total / max) * 72).toFixed(1)}px"></i><span>${MONTHS[b.month]}</span>
    </button>`).join('');
}
function renderLegend() {
  const used = [...new Set(state.subs.map((s) => s.category))];
  $('legend').innerHTML = used.map((c) => `<li><i style="background:${CATEGORIES[c].color}"></i>${esc(CATEGORIES[c].label)}</li>`).join('') +
    (state.subs.some(isTrial) ? '<li><i class="legend-trial"></i>Trial ends</li>' : '');
}
function renderRingAndBars() { renderRing(); renderBars(); showCenter(view.activeMonth); }

/* ---------- stats, radar, savings ---------- */
function renderStats() {
  const live = active();
  const perMonth = live.reduce((t, s) => t + monthly(s), 0);
  const year = view.buckets.reduce((t, b) => t + b.total, 0);
  const soon = view.charges.filter((c) => !c.sub.cancelled && c.offset < RADAR_DAYS);
  const peak = peakIndex();
  tween($('statMonth'), perMonth, (v) => money(v, true));
  tween($('statYear'), year, (v) => money(v, true));
  tween($('statSoon'), soon.reduce((t, c) => t + c.amount, 0), (v) => money(v, true));
  $('statMonthNote').textContent = `${live.length} active service${live.length === 1 ? '' : 's'}`;
  $('statSoonNote').textContent = `${soon.length} charge${soon.length === 1 ? '' : 's'}`;
  $('statPeak').textContent = peak < 0 ? '-' : MONTHS_LONG[view.buckets[peak].month];
  $('statPeakNote').textContent = peak < 0 ? 'nothing due' : `${money(view.buckets[peak].total)} due`;
}
function whenLabel(offset) { return offset === 0 ? 'Today' : offset === 1 ? '1 day' : `${offset}d`; }
function renderRadar() {
  const soon = view.charges.filter((c) => !c.sub.cancelled && c.offset < RADAR_DAYS).sort((a, b) => a.offset - b.offset);
  if (!soon.length) { $('radar').innerHTML = '<li class="none">Nothing renews in the next 30 days.</li>'; return; }
  const more = soon.length - RADAR_MAX;
  const extra = more > 0 ? `<li class="none">+ ${more} more charge${more === 1 ? '' : 's'} (${esc(money(soon.slice(RADAR_MAX).reduce((t, c) => t + c.amount, 0)))}) later this month</li>` : '';
  $('radar').innerHTML = soon.slice(0, RADAR_MAX).map((c) => {
    const trialFirst = isTrial(c.sub) && c.offset === daysBetween(today, firstCharge(c.sub));
    const note = trialFirst
      ? `<small class="warn">Trial ends ${c.offset === 0 ? 'today' : `in ${c.offset} day${c.offset === 1 ? '' : 's'}`}, then ${esc(money(c.sub.price))}${CYCLES[c.sub.cycle].short}</small>`
      : `<small>${esc(fmtDate(c.date))} · ${CYCLES[c.sub.cycle].label}</small>`;
    return `<li class="${trialFirst ? 'trial' : ''}"><span class="when${c.offset <= 3 ? ' near' : ''}">${whenLabel(c.offset)}</span>
      <span class="name"><b>${esc(c.sub.name)}</b>${note}</span><span class="amt">${esc(money(c.amount))}</span></li>`;
  }).join('') + extra;
}
function renderSavings() {
  const gone = state.subs.filter((s) => s.cancelled);
  const perMonth = gone.reduce((t, s) => t + monthly(s), 0);
  $('saveNums').hidden = !gone.length;
  $('savingsText').innerHTML = gone.length
    ? `Cancelling <em>${gone.map((s) => esc(s.name)).join(', ')}</em> keeps this much in your pocket:`
    : 'Tick <em>cancel</em> on any service in the cut list to see what you would keep.';
  tween($('saveMonth'), perMonth, (v) => money(v, true));
  tween($('saveYear'), perMonth * 12, (v) => money(v, true));
  tween($('saveFive'), futureValue(perMonth), (v) => money(v, true));
}

/* ---------- cut list and overlaps ---------- */
function cutCandidates() {
  return active().filter((s) => perUse(s) > CUT_THRESHOLD * scale())
    .sort((a, b) => valueScore(b) - valueScore(a)).slice(0, CUT_COUNT).map((s) => s.id);
}
function renderCut() {
  const flagged = cutCandidates();
  const rows = [...state.subs].sort((a, b) => (a.cancelled - b.cancelled) || (valueScore(b) - valueScore(a)));
  $('emptyNote').hidden = rows.length > 0;
  $('cutBody').innerHTML = rows.map((s, i) => {
    const cpu = perUse(s);
    const tags = (flagged.includes(s.id) ? ' <span class="tag">cut candidate</span>' : '') + (isTrial(s) ? ' <span class="tag trial">trial</span>' : '');
    return `<tr class="${s.cancelled ? 'cancelled' : ''}">
      <td class="rank">${i + 1}</td>
      <td class="svc-cell"><span class="svc"><i style="background:${CATEGORIES[s.category].color}"></i><b>${esc(s.name)}</b>${tags}</span></td>
      <td data-k="Per month">${esc(money(monthly(s)))}</td>
      <td data-k="Uses / mo">${s.uses}</td>
      <td data-k="Per use">${cpu === Infinity ? 'unused' : esc(money(cpu))}</td>
      <td data-k="Next">${esc(fmtDate(firstCharge(s)))}</td>
      <td class="keep"><label class="check"><input type="checkbox" data-cancel="${esc(s.id)}" ${s.cancelled ? 'checked' : ''}><span>Cancel</span><span class="sr-only"> ${esc(s.name)}</span></label></td>
      <td class="del-cell"><button type="button" class="del" data-del="${esc(s.id)}" aria-label="Delete ${esc(s.name)}">×</button></td>
    </tr>`;
  }).join('');
}
function renderOverlaps() {
  const list = overlaps();
  if (!list.length) { $('overlaps').innerHTML = '<li class="none">No overlapping services. Nicely lean.</li>'; return; }
  $('overlaps').innerHTML = list.map((o) => {
    const cat = CATEGORIES[o.cat];
    const names = o.rest.map((s) => esc(s.name)).join(' and ');
    const verb = cat.rotate ? `Rotate: keep <b class="inline">${esc(o.keep.name)}</b> this quarter, pause ${names}.` : `Consolidate into ${esc(o.keep.name)} and drop ${names}.`;
    return `<li style="border-left-color:${cat.color}"><b>${o.rest.length + 1} ${esc(cat.label.toLowerCase())} services</b>
      <span>${verb} Saves ${esc(money(o.save))} a year.</span>
      <button type="button" class="btn small" data-try="${o.rest.map((s) => esc(s.id)).join(',')}">Simulate</button></li>`;
  }).join('');
}

/* ---------- exports ---------- */
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function icsText(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
function rrule(sub, d) {
  const day = d.getDate();
  const clamp = day > 28 ? `;BYMONTHDAY=${Array.from({length: day - 27}, (_, i) => 28 + i).join(',')};BYSETPOS=-1` : '';
  if (sub.cycle === 'weekly') return 'FREQ=WEEKLY';
  if (sub.cycle === 'monthly') return `FREQ=MONTHLY${clamp}`;
  if (sub.cycle === 'quarterly') return `FREQ=MONTHLY;INTERVAL=3${clamp}`;
  return d.getMonth() === 1 && day === 29 ? 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1' : 'FREQ=YEARLY';
}
function buildIcs() {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const compact = (d) => iso(d).replace(/-/g, '');
  const events = active().map((s) => {
    const d = firstCharge(s);
    return ['BEGIN:VEVENT', `UID:${s.id}-${compact(d)}@ringtally.local`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(d)}`, `DTEND;VALUE=DATE:${compact(addDays(d, 1))}`, `RRULE:${rrule(s, d)}`,
      `SUMMARY:${icsText(`Renewal: ${s.name} (${money(s.price)})`)}`,
      `DESCRIPTION:${icsText(`${s.name} renews ${CYCLES[s.cycle].label} at ${money(s.price)}. Cancel before this date if you no longer use it.`)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P2D', `DESCRIPTION:${icsText(`${s.name} renews in 2 days`)}`, 'END:VALARM', 'END:VEVENT'].join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ringtally//Subscriptions//EN', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR', ''].join('\r\n');
}
function csvCell(v) { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
function buildCsv() {
  const head = ['name', 'category', 'price', 'currency', 'cycle', 'next_charge', 'monthly_equivalent', 'uses_per_month', 'cost_per_use', 'trial_end', 'cancelled'];
  const rows = state.subs.map((s) => [s.name, CATEGORIES[s.category].label, s.price.toFixed(2), state.currency, s.cycle, iso(firstCharge(s)),
    monthly(s).toFixed(2), s.uses, perUse(s) === Infinity ? '' : perUse(s).toFixed(2), s.trialEnd || '', s.cancelled ? 'yes' : 'no']);
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
}

/* ---------- toast with undo ---------- */
let toastTimer = null;
let undoState = null;
function showToast(text, undo) {
  undoState = undo || null;
  $('toastText').textContent = text;
  $('toastUndo').hidden = !undo;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; undoState = null; }, 6000);
}

/* ---------- form ---------- */
function fieldError(input, message) {
  input.setAttribute('aria-invalid', 'true');
  $('formErr').textContent = message;
  input.focus();
  return null;
}
function readForm() {
  ['fName', 'fPrice', 'fNext', 'fUses', 'fTrial'].forEach((id) => $(id).removeAttribute('aria-invalid'));
  const name = $('fName').value.trim();
  if (!name) return fieldError($('fName'), 'Give the subscription a name.');
  const price = Number($('fPrice').value.replace(/[^\d.,-]/g, '').replace(',', '.'));
  if (!Number.isFinite(price) || price <= 0) return fieldError($('fPrice'), 'Price must be a number above zero.');
  if (price > MAX_PRICE) return fieldError($('fPrice'), `Price must be under ${money(MAX_PRICE, true)}.`);
  const trialRaw = $('fTrial').value;
  if (trialRaw && !parseIso(trialRaw)) return fieldError($('fTrial'), 'Trial end must be a valid date.');
  const nextRaw = $('fNext').value || trialRaw;
  if (!parseIso(nextRaw)) return fieldError($('fNext'), 'Pick the date of the next charge.');
  const uses = Number($('fUses').value || 0);
  if (!Number.isInteger(uses) || uses < 0 || uses > 999) return fieldError($('fUses'), 'Uses per month must be a whole number from 0 to 999.');
  return {id: makeId(), name: name.slice(0, 40), price: Math.round(price * 100) / 100, cycle: $('fCycle').value,
    next: nextRaw, category: $('fCat').value, uses, trialEnd: trialRaw || null, cancelled: false};
}
function resetForm() {
  $('addForm').reset();
  $('fNext').value = iso(addDays(today, 7));
  $('formErr').textContent = '';
}

/* ---------- render ---------- */
function render() {
  view.yl = yearLength();
  view.charges = state.subs.flatMap((s) => chargesWithin(s, view.yl)).sort((a, b) => a.offset - b.offset || b.amount - a.amount);
  view.buckets = monthBuckets(view.charges);
  $('currency').value = state.currency;
  renderRingAndBars();
  renderLegend();
  renderStats();
  renderRadar();
  renderSavings();
  renderCut();
  renderOverlaps();
}

/* ---------- events ---------- */
function setCancelled(ids, value) {
  setState({...state, subs: state.subs.map((s) => (ids.includes(s.id) ? {...s, cancelled: value} : s))});
}
function moveDotFocus(from, dir) {
  const n = view.dots.length;
  if (!n) return;
  const next = (from + dir + n) % n;
  const els = $('ring').querySelectorAll('.dot');
  els.forEach((el) => el.setAttribute('tabindex', '-1'));
  els[next].setAttribute('tabindex', '0');
  els[next].focus();
}
function bindRing() {
  const ring = $('ring');
  const dotIndex = (e) => (e.target.classList.contains('dot') ? Number(e.target.dataset.i) : null);
  ring.addEventListener('mouseover', (e) => { const i = dotIndex(e); if (i !== null) showTip(i); });
  ring.addEventListener('mouseout', (e) => { if (dotIndex(e) !== null) hideTip(); });
  ring.addEventListener('focusin', (e) => {
    const i = dotIndex(e);
    if (i !== null) showTip(i);
    else if (e.target.classList.contains('seg')) showCenter(Number(e.target.dataset.k));
  });
  ring.addEventListener('focusout', hideTip);
  ring.addEventListener('click', (e) => {
    const i = dotIndex(e);
    if (i !== null) { showTip(i); return; }
    if (e.target.classList.contains('seg')) setActiveMonth(Number(e.target.dataset.k));
  });
  ring.addEventListener('keydown', (e) => {
    const i = dotIndex(e);
    if (i !== null && ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      moveDotFocus(i, e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.target.classList.contains('seg') && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      const k = Number(e.target.dataset.k);
      setActiveMonth(k);
      $('ring').querySelector(`.seg[data-k="${k}"]`).focus();
    }
  });
}
function bindLists() {
  $('bars').addEventListener('click', (e) => {
    const bar = e.target.closest('.bar');
    if (!bar) return;
    const k = Number(bar.dataset.k);
    setActiveMonth(k);
    $('bars').querySelector(`.bar[data-k="${k}"]`).focus();
  });
  $('cutBody').addEventListener('change', (e) => {
    const id = e.target.dataset.cancel;
    if (id) setCancelled([id], e.target.checked);
  });
  $('cutBody').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-del]');
    if (!btn) return;
    const gone = state.subs.find((s) => s.id === btn.dataset.del);
    const before = state;
    setState({...state, subs: state.subs.filter((s) => s.id !== btn.dataset.del)});
    showToast(`Deleted ${gone ? gone.name : 'subscription'}.`, before);
  });
  $('overlaps').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-try]');
    if (btn) setCancelled(btn.dataset.try.split(','), true);
  });
}
function bindToolbar() {
  $('currency').addEventListener('change', (e) => setState({...state, currency: e.target.value}));
  $('icsBtn').addEventListener('click', () => {
    if (!active().length) { showToast('Nothing to export: every service is cancelled or the list is empty.'); return; }
    download('ringtally-renewals.ics', buildIcs(), 'text/calendar');
    showToast(`Calendar exported with ${active().length} renewals and 2-day reminders.`);
  });
  $('csvBtn').addEventListener('click', () => download('ringtally-subscriptions.csv', buildCsv(), 'text/csv'));
  $('resetBtn').addEventListener('click', () => {
    const before = state;
    view.activeMonth = null;
    setState({currency: state.currency, subs: sampleSubs()});
    showToast('Sample data restored.', before);
  });
  $('toastUndo').addEventListener('click', () => {
    if (undoState) setState(undoState);
    $('toast').hidden = true;
    undoState = null;
  });
}
function bindForm() {
  $('fCat').innerHTML = Object.entries(CATEGORIES).map(([k, c]) => `<option value="${k}">${esc(c.label)}</option>`).join('');
  resetForm();
  $('fTrial').addEventListener('change', () => { if ($('fTrial').value) $('fNext').value = $('fTrial').value; });
  $('addForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const sub = readForm();
    if (!sub) return;
    setState({...state, subs: [...state.subs, sub]});
    showToast(`${sub.name} added: first charge ${fmtDate(firstCharge(sub))}.`);
    resetForm();
    $('fName').focus();
  });
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  hideTip();
  if (view.activeMonth !== null) setActiveMonth(view.activeMonth);
});
window.addEventListener('resize', () => { if (!$('tip').hidden) $('tip').hidden = true; });

bindRing();
bindLists();
bindToolbar();
bindForm();
render();
