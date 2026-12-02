'use strict';

/* ---------- constants ---------- */
const S = 100; // unit tile size in SVG user units
const STORAGE_KEY = 'quiltmark.v1';
const SVG_NS = 'http://www.w3.org/2000/svg';
const HEX_RE = /^#[0-9a-f]{6}$/i;
const SYMMETRIES = [
  {id: 'none', label: 'None'},
  {id: 'mirror', label: 'Mirror'},
  {id: 'kaleido', label: 'Kaleido'},
  {id: 'checker', label: 'Checker'}
];
const LIMITS = {
  grid: [4, 16], weight: [4, 30], accentPct: [0, 60], seed: [1, 9999], tilePx: [12, 96]
};
// Rotation r means r quarter turns clockwise. Mirror tables map a rotation to its reflection.
const MIRROR = {
  corner: {h: [1, 0, 3, 2], v: [3, 2, 1, 0]},
  edge: {h: [2, 1, 0, 3], v: [0, 3, 2, 1]}
};

/* ---------- motifs: SVG markup for one tile at rotation 0 ---------- */
// A hairline stroke in the fill colour hides anti-aliasing seams where shapes meet at tile edges.
const SEAL = (col) => ` stroke="${col}" stroke-width="0.8"`;
const arc = (r, cx, cy, sx, sy, ex, ey, sweep) =>
  `M${sx} ${sy}A${r} ${r} 0 0 ${sweep} ${ex} ${ey}`;

const MOTIFS = {
  arcs: {
    label: 'Arcs', kind: 'corner',
    draw: (w, c) => `<path d="${arc(50, 0, 0, 50, 0, 0, 50, 1)}${arc(50, 100, 100, 100, 50, 50, 100, 0)}" fill="none" stroke="${c.fg}" stroke-width="${w}"/>`
  },
  ribbons: {
    label: 'Ribbons', kind: 'corner',
    draw: (w, c) => {
      const sw = Math.max(2, w * 0.45);
      const d = [32, 50, 68].map((r) =>
        arc(r, 0, 0, r, 0, 0, r, 1) + arc(r, 100, 100, 100, 100 - r, 100 - r, 100, 0)).join('');
      return `<path d="${d}" fill="none" stroke="${c.fg}" stroke-width="${sw}"/>`;
    }
  },
  diagonals: {
    label: 'Diagonals', kind: 'corner',
    draw: (w, c) => {
      const k = (w * 1.2) / Math.SQRT2;
      return `<polygon points="0,0 ${k},0 100,${100 - k} 100,100 ${100 - k},100 0,${k}" fill="${c.fg}"${SEAL(c.fg)}/>`;
    }
  },
  triangles: {
    label: 'Triangles', kind: 'corner',
    draw: (w, c) => {
      const inset = Math.min(40, w * 1.3);
      return `<polygon points="0,0 100,0 0,100" fill="${c.fg}"${SEAL(c.fg)}/>` +
        `<polygon points="${inset},${inset} ${100 - inset * 1.4},${inset} ${inset},${100 - inset * 1.4}" fill="${c.bg}" opacity=".9"/>`;
    }
  },
  fans: {
    label: 'Fans', kind: 'corner',
    draw: (w, c) => {
      const r2 = Math.max(12, 100 - w * 2.4);
      const r3 = Math.max(6, r2 - w * 1.6);
      return `<path d="M0 0H100A100 100 0 0 1 0 100Z" fill="${c.fg}"${SEAL(c.fg)}/>` +
        `<path d="M0 0H${r2}A${r2} ${r2} 0 0 1 0 ${r2}Z" fill="${c.bg}"${SEAL(c.bg)}/>` +
        `<path d="M0 0H${r3}A${r3} ${r3} 0 0 1 0 ${r3}Z" fill="${c.fg}"${SEAL(c.fg)}/>`;
    }
  },
  moons: {
    label: 'Half-moons', kind: 'edge',
    draw: (w, c) => {
      const r = Math.max(5, w * 0.8);
      return `<path d="M0 0A50 50 0 0 1 0 100Z" fill="${c.fg}"${SEAL(c.fg)}/>` +
        `<path d="M100 ${50 - r}A${r} ${r} 0 0 0 100 ${50 + r}Z" fill="${c.fg}"/>`;
    }
  }
};

/* ---------- presets ---------- */
const PRESETS = [
  {name: 'Saltmarsh', motif: 'arcs', symmetry: 'none', bg: '#14213d', ink: '#e9d8a6', accent: '#ee9b00', alt: '#1b2b4f', twoTone: false, grid: 8, weight: 14, accentPct: 18, seed: 4211},
  {name: 'Terracotta', motif: 'triangles', symmetry: 'kaleido', bg: '#f3e9dc', ink: '#c0603c', accent: '#2f4858', alt: '#ead7c3', twoTone: true, grid: 8, weight: 12, accentPct: 22, seed: 77},
  {name: 'Riso', motif: 'ribbons', symmetry: 'none', bg: '#fdf6ec', ink: '#ff5e5b', accent: '#00a6a6', alt: '#f6ead8', twoTone: false, grid: 6, weight: 12, accentPct: 30, seed: 905},
  {name: 'Moss', motif: 'fans', symmetry: 'checker', bg: '#1f2a1f', ink: '#a7c957', accent: '#f2e8cf', alt: '#283618', twoTone: true, grid: 8, weight: 10, accentPct: 25, seed: 3120},
  {name: 'Blueprint', motif: 'diagonals', symmetry: 'none', bg: '#0b3d91', ink: '#dce8ff', accent: '#ffd166', alt: '#0e4aa8', twoTone: false, grid: 12, weight: 8, accentPct: 8, seed: 10},
  {name: 'Bauhaus', motif: 'moons', symmetry: 'mirror', bg: '#f1e9da', ink: '#1d1d1b', accent: '#e63946', alt: '#e4d6bd', twoTone: true, grid: 6, weight: 14, accentPct: 25, seed: 5150}
];

const presetState = (p) => ({
  motif: p.motif, symmetry: p.symmetry, bg: p.bg, ink: p.ink, accent: p.accent, alt: p.alt,
  twoTone: p.twoTone, grid: p.grid, weight: p.weight, accentPct: p.accentPct, seed: p.seed,
  tilePx: 32, repeats: true, overrides: {}
});

/* ---------- pure helpers ---------- */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mapRot = (r, kind, flipH, flipV) => {
  let out = ((r % 4) + 4) % 4;
  if (flipH) out = MIRROR[kind].h[out];
  if (flipV) out = MIRROR[kind].v[out];
  return out;
};
const unmapRot = (r, kind, flipH, flipV) => {
  let out = ((r % 4) + 4) % 4;
  if (flipV) out = MIRROR[kind].v[out];
  if (flipH) out = MIRROR[kind].h[out];
  return out;
};

/** For a cell, which generated "source" cell it copies and how it is reflected. */
function sourceOf(x, y, n, symmetry) {
  const half = n / 2;
  const flipH = (symmetry === 'mirror' || symmetry === 'kaleido') && x >= half;
  const flipV = symmetry === 'kaleido' && y >= half;
  return {sx: flipH ? n - 1 - x : x, sy: flipV ? n - 1 - y : y, flipH, flipV};
}

function baseField(state) {
  const rand = mulberry32(state.seed * 2654435761);
  const n = state.grid;
  return Array.from({length: n * n}, () => ({r: Math.floor(rand() * 4), coin: rand(), accent: rand() * 100 < state.accentPct}));
}

function sourceRotation(state, base, sx, sy) {
  const key = `${sx},${sy}`;
  if (key in state.overrides) return state.overrides[key];
  const cell = base[sy * state.grid + sx];
  if (state.symmetry === 'checker') {
    const odd = (sx + sy) % 2;
    return odd + (cell.coin < 0.5 ? 0 : 2);
  }
  return cell.r;
}

function buildCells(state) {
  const n = state.grid;
  const kind = MOTIFS[state.motif].kind;
  const base = baseField(state);
  const cells = [];
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const src = sourceOf(x, y, n, state.symmetry);
      const r0 = sourceRotation(state, base, src.sx, src.sy);
      cells.push({
        x, y,
        r: mapRot(r0, kind, src.flipH, src.flipV),
        accent: base[src.sy * n + src.sx].accent,
        alt: state.twoTone && (x + y) % 2 === 1
      });
    }
  }
  return cells;
}

/** Cells that mirror (x, y) under the current symmetry, including itself. */
function partners(x, y, state) {
  const n = state.grid;
  const src = sourceOf(x, y, n, state.symmetry);
  return buildCells(state)
    .filter((c) => {
      const s = sourceOf(c.x, c.y, n, state.symmetry);
      return s.sx === src.sx && s.sy === src.sy;
    })
    .map((c) => `${c.x},${c.y}`);
}

function turnCell(state, x, y) {
  const n = state.grid;
  const kind = MOTIFS[state.motif].kind;
  const cells = buildCells(state);
  const shown = cells[y * n + x].r;
  const src = sourceOf(x, y, n, state.symmetry);
  const newSource = unmapRot(shown + 1, kind, src.flipH, src.flipV);
  return {...state, overrides: {...state.overrides, [`${src.sx},${src.sy}`]: newSource}};
}

function tileMarkup(cell, state, spinSet) {
  const bg = cell.alt ? state.alt : state.bg;
  const fg = cell.accent ? state.accent : state.ink;
  const key = `${cell.x},${cell.y}`;
  const spin = spinSet && spinSet.has(key) ? ' spin' : '';
  const body = MOTIFS[state.motif].draw(state.weight, {fg, bg});
  return `<g transform="translate(${cell.x * S} ${cell.y * S})"><g class="turn${spin}">` +
    `<rect width="${S + 0.6}" height="${S + 0.6}" fill="${bg}"/>` +
    `<g transform="rotate(${cell.r * 90} 50 50)">${body}</g></g></g>`;
}

function unitInner(state, spinSet) {
  return buildCells(state).map((c) => tileMarkup(c, state, spinSet)).join('');
}

function unitSvg(state, pxPerTile) {
  const u = state.grid * S;
  const px = state.grid * pxPerTile;
  const inner = buildCells(state).map((c) => tileMarkup(c, state, null)).join('')
    .replace(/ class="turn"/g, '');
  return `<svg xmlns="${SVG_NS}" width="${px}" height="${px}" viewBox="0 0 ${u} ${u}" shape-rendering="geometricPrecision">` +
    `<rect width="${u}" height="${u}" fill="${state.bg}"/>${inner}</svg>`;
}

function cssRule(state) {
  const svg = unitSvg(state, state.tilePx);
  const size = state.grid * state.tilePx;
  const uri = `data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}`;
  return `background-color: ${state.bg};\nbackground-image: url("${uri}");\nbackground-size: ${size}px ${size}px;`;
}

/* ---------- state validation & persistence ---------- */
function sanitize(raw) {
  const def = presetState(PRESETS[0]);
  if (!raw || typeof raw !== 'object') return def;
  const num = (k) => (Number.isFinite(raw[k]) ? clamp(Math.round(raw[k]), ...LIMITS[k]) : def[k]);
  const hex = (k) => (typeof raw[k] === 'string' && HEX_RE.test(raw[k]) ? raw[k].toLowerCase() : def[k]);
  const grid = num('grid') % 2 === 0 ? num('grid') : def.grid;
  const overrides = {};
  if (raw.overrides && typeof raw.overrides === 'object') {
    Object.entries(raw.overrides).forEach(([k, v]) => {
      const m = /^(\d+),(\d+)$/.exec(k);
      if (m && +m[1] < grid && +m[2] < grid && Number.isInteger(v) && v >= 0 && v < 4) overrides[k] = v;
    });
  }
  return {
    motif: raw.motif in MOTIFS ? raw.motif : def.motif,
    symmetry: SYMMETRIES.some((s) => s.id === raw.symmetry) ? raw.symmetry : def.symmetry,
    bg: hex('bg'), ink: hex('ink'), accent: hex('accent'), alt: hex('alt'),
    twoTone: typeof raw.twoTone === 'boolean' ? raw.twoTone : def.twoTone,
    grid, weight: num('weight'), accentPct: num('accentPct'), seed: num('seed'), tilePx: num('tilePx'),
    repeats: typeof raw.repeats === 'boolean' ? raw.repeats : true,
    overrides
  };
}

function load() {
  try {
    const txt = localStorage.getItem(STORAGE_KEY);
    return txt ? sanitize(JSON.parse(txt)) : presetState(PRESETS[0]);
  } catch (err) {
    console.warn('Quiltmark: could not read saved pattern, using default.', err);
    return presetState(PRESETS[0]);
  }
}

function save(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Quiltmark: could not save pattern.', err);
  }
}

/* ---------- surprise palette ---------- */
function hslHex(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function surprise(state) {
  const rand = mulberry32(Date.now() % 1e9);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const h = Math.floor(rand() * 360);
  const dark = rand() < 0.55;
  const bgL = dark ? 0.12 + rand() * 0.08 : 0.9 + rand() * 0.05;
  return {
    ...state,
    motif: pick(Object.keys(MOTIFS)),
    symmetry: pick(SYMMETRIES).id,
    bg: hslHex(h, 0.35 + rand() * 0.3, bgL),
    alt: hslHex(h, 0.35 + rand() * 0.3, dark ? bgL + 0.05 : bgL - 0.05),
    ink: hslHex((h + 150 + rand() * 60) % 360, 0.55 + rand() * 0.3, dark ? 0.7 : 0.45),
    accent: hslHex((h + 30 + rand() * 40) % 360, 0.75, dark ? 0.6 : 0.5),
    twoTone: rand() < 0.5,
    grid: pick([6, 8, 8, 10, 12]),
    weight: 6 + Math.floor(rand() * 16),
    accentPct: Math.floor(rand() * 35),
    seed: 1 + Math.floor(rand() * 9999),
    overrides: {}
  };
}

/* ---------- UI ---------- */
const $ = (id) => document.getElementById(id);
const els = {
  stage: $('stage'), status: $('status'), motifs: $('motifs'), symmetry: $('symmetry'),
  presets: $('presets'), cssOut: $('cssOut'), toast: $('toast'), repeats: $('repeats'), twoTone: $('twoTone')
};
const COLOR_KEYS = ['bg', 'ink', 'accent', 'alt'];
const RANGE_KEYS = ['grid', 'weight', 'accentPct', 'seed', 'tilePx'];
const FORMAT = {grid: (v) => `${v} × ${v}`, weight: (v) => v, accentPct: (v) => `${v}%`, seed: (v) => v, tilePx: (v) => `${v}px`};

let state = load();
let cursor = {x: 0, y: 0, visible: false};
let hover = null;
let toastTimer = 0;

function setState(next, opts = {}) {
  state = next;
  save(state);
  render(opts.spin || null);
}

function renderStage(spinSet) {
  const u = state.grid * S;
  const view = state.repeats ? `${-u / 2} ${-u / 2} ${u * 2} ${u * 2}` : `0 0 ${u} ${u}`;
  const offsets = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  const ghosts = state.repeats
    ? `<g class="ghost">${offsets.map(([dx, dy]) => `<use href="#qm-unit" x="${dx * u}" y="${dy * u}"/>`).join('')}</g>`
    : '';
  const frame = state.repeats
    ? `<path class="dim" fill-rule="evenodd" d="M${-u} ${-u}h${u * 3}v${u * 3}h${-u * 3}ZM0 0v${u}h${u}v${-u}Z"/>` +
      `<rect class="unit-frame" x="0" y="0" width="${u}" height="${u}" stroke-width="${u / 300}"/>`
    : '';
  els.stage.innerHTML =
    `<svg xmlns="${SVG_NS}" viewBox="${view}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">` +
    `<rect x="${-u}" y="${-u}" width="${u * 3}" height="${u * 3}" fill="${state.bg}"/>` +
    `<g id="qm-unit">${unitInner(state, spinSet)}</g>${ghosts}${frame}` +
    `<rect class="hover-cell" id="qm-hover" width="${S}" height="${S}" visibility="hidden"/>` +
    `<rect class="cursor-cell" id="qm-cursor" width="${S}" height="${S}" stroke-width="${u / 160}" visibility="hidden"/>` +
    '</svg>';
  placeMarkers();
}

function placeMarkers() {
  const hv = $('qm-hover');
  const cu = $('qm-cursor');
  if (!hv || !cu) return;
  hv.setAttribute('visibility', hover ? 'visible' : 'hidden');
  if (hover) { hv.setAttribute('x', hover.x * S); hv.setAttribute('y', hover.y * S); }
  cu.setAttribute('visibility', cursor.visible ? 'visible' : 'hidden');
  cu.setAttribute('x', cursor.x * S);
  cu.setAttribute('y', cursor.y * S);
}

function renderControls() {
  els.motifs.querySelectorAll('.motif').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.motif === state.motif)));
  els.symmetry.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sym === state.symmetry)));
  els.presets.querySelectorAll('.chip').forEach((b) => {
    const p = PRESETS[+b.dataset.i];
    const match = COLOR_KEYS.every((k) => p[k] === state[k]);
    b.setAttribute('aria-pressed', String(match));
  });
  COLOR_KEYS.forEach((k) => { $(k).value = state[k]; });
  RANGE_KEYS.forEach((k) => { $(k).value = state[k]; $(`${k}Out`).textContent = FORMAT[k](state[k]); });
  els.twoTone.checked = state.twoTone;
  els.repeats.checked = state.repeats;
  $('alt').disabled = !state.twoTone;
  const turned = Object.keys(state.overrides).length;
  const sym = SYMMETRIES.find((s) => s.id === state.symmetry).label.toLowerCase();
  els.status.textContent = `${state.grid} × ${state.grid} tiles · ${MOTIFS[state.motif].label} · ${sym} symmetry · seed ${state.seed}` +
    (turned ? ` · ${turned} hand-turned` : ' · click a tile to turn it');
  els.cssOut.value = cssRule(state);
}

function render(spinSet) {
  renderStage(spinSet);
  renderControls();
}

function motifIcon(name) {
  const demo = {...presetState(PRESETS[0]), motif: name, grid: 2, symmetry: 'none', overrides: {}, accentPct: 0, twoTone: false};
  const cells = [{x: 0, y: 0, r: 0}, {x: 1, y: 0, r: 1}, {x: 0, y: 1, r: 3}, {x: 1, y: 1, r: 0}];
  const inner = cells.map((c) => tileMarkup({...c, accent: false, alt: false}, demo, null)).join('');
  return `<svg viewBox="0 0 200 200" aria-hidden="true">${inner}</svg>`;
}

function buildControls() {
  els.motifs.innerHTML = Object.entries(MOTIFS).map(([id, m]) =>
    `<button type="button" class="motif" data-motif="${id}" aria-pressed="false">${motifIcon(id)}<span>${m.label}</span></button>`).join('');
  els.symmetry.innerHTML = SYMMETRIES.map((s) =>
    `<button type="button" data-sym="${s.id}" aria-pressed="false">${s.label}</button>`).join('');
  els.presets.innerHTML = PRESETS.map((p, i) =>
    `<button type="button" class="chip" data-i="${i}" aria-pressed="false" aria-label="${p.name} preset">` +
    `<i style="background:linear-gradient(90deg,${p.bg} 0 34%,${p.ink} 34% 67%,${p.accent} 67%)"></i><b>${p.name}</b></button>`).join('');
}

/* ---------- stage interaction ---------- */
function cellFromEvent(ev) {
  const svg = els.stage.querySelector('svg');
  if (!svg) return null;
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(ctm.inverse());
  const x = Math.floor(pt.x / S);
  const y = Math.floor(pt.y / S);
  return x >= 0 && y >= 0 && x < state.grid && y < state.grid ? {x, y} : null;
}

function turnAt(x, y) {
  const spin = new Set(partners(x, y, state));
  setState(turnCell(state, x, y), {spin});
}

function onStageKey(ev) {
  const moves = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
  if (moves[ev.key]) {
    ev.preventDefault();
    const [dx, dy] = moves[ev.key];
    cursor = {x: clamp(cursor.x + dx, 0, state.grid - 1), y: clamp(cursor.y + dy, 0, state.grid - 1), visible: true};
    placeMarkers();
    els.status.textContent = `Tile ${cursor.x + 1}, ${cursor.y + 1} selected · Enter or Space turns it`;
  } else if (ev.key === 'Enter' || ev.key === ' ') {
    ev.preventDefault();
    cursor = {...cursor, visible: true};
    turnAt(cursor.x, cursor.y);
  }
}

function bindStage() {
  els.stage.addEventListener('pointermove', (ev) => {
    const c = cellFromEvent(ev);
    if ((c && hover && c.x === hover.x && c.y === hover.y) || (!c && !hover)) return;
    hover = c;
    placeMarkers();
  });
  els.stage.addEventListener('pointerleave', () => { hover = null; placeMarkers(); });
  els.stage.addEventListener('click', (ev) => {
    const c = cellFromEvent(ev);
    if (!c) return;
    cursor = {...c, visible: false};
    turnAt(c.x, c.y);
  });
  els.stage.addEventListener('keydown', onStageKey);
  els.stage.addEventListener('focus', () => { cursor = {...cursor, visible: true}; placeMarkers(); });
  els.stage.addEventListener('blur', () => { cursor = {...cursor, visible: false}; placeMarkers(); });
}

/* ---------- exports ---------- */
function toast(msg, isError = false) {
  els.toast.textContent = msg;
  els.toast.classList.toggle('error', isError);
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2600);
}

const fileBase = () => `quiltmark-${state.motif}-${state.seed}`;
const kb = (n) => `${(n / 1024).toFixed(1)} kB`;

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportSvg() {
  const blob = new Blob([unitSvg(state, state.tilePx)], {type: 'image/svg+xml'});
  download(blob, `${fileBase()}.svg`);
  toast(`SVG saved (${kb(blob.size)}), tiles seamlessly at ${state.grid * state.tilePx}px`);
}

function exportPng(scale) {
  const px = state.grid * state.tilePx * scale;
  const url = URL.createObjectURL(new Blob([unitSvg(state, state.tilePx * scale)], {type: 'image/svg+xml'}));
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = px;
    canvas.height = px;
    canvas.getContext('2d').drawImage(img, 0, 0, px, px);
    URL.revokeObjectURL(url);
    canvas.toBlob((blob) => {
      if (!blob) { toast('PNG export failed in this browser', true); return; }
      download(blob, `${fileBase()}@${scale}x.png`);
      toast(`PNG saved: ${px} × ${px}px (${kb(blob.size)})`);
    }, 'image/png');
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Could not rasterise the pattern', true); };
  img.src = url;
}

async function copyCss() {
  const css = els.cssOut.value;
  try {
    await navigator.clipboard.writeText(css);
    toast(`CSS copied (${kb(css.length)}). Paste it into any selector.`);
  } catch (err) {
    els.cssOut.focus();
    els.cssOut.select();
    toast('Clipboard blocked: the rule is selected, press Ctrl/Cmd+C', true);
  }
}

/* ---------- wiring ---------- */
function bindControls() {
  els.motifs.addEventListener('click', (ev) => {
    const b = ev.target.closest('.motif');
    if (b) setState({...state, motif: b.dataset.motif, overrides: {}});
  });
  els.symmetry.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (b) setState({...state, symmetry: b.dataset.sym, overrides: {}});
  });
  els.presets.addEventListener('click', (ev) => {
    const b = ev.target.closest('.chip');
    if (b) setState({...presetState(PRESETS[+b.dataset.i]), tilePx: state.tilePx, repeats: state.repeats});
  });
  COLOR_KEYS.forEach((k) => $(k).addEventListener('input', (ev) => {
    if (HEX_RE.test(ev.target.value)) setState({...state, [k]: ev.target.value.toLowerCase()});
  }));
  RANGE_KEYS.forEach((k) => $(k).addEventListener('input', (ev) => {
    const v = clamp(parseInt(ev.target.value, 10) || LIMITS[k][0], ...LIMITS[k]);
    const resets = k === 'grid' || k === 'seed';
    setState({...state, [k]: v, overrides: resets ? {} : state.overrides});
    if (k === 'grid') cursor = {...cursor, x: Math.min(cursor.x, v - 1), y: Math.min(cursor.y, v - 1)};
  }));
  els.twoTone.addEventListener('change', () => setState({...state, twoTone: els.twoTone.checked}));
  els.repeats.addEventListener('change', () => setState({...state, repeats: els.repeats.checked}));
  $('reroll').addEventListener('click', () => setState({...state, seed: 1 + Math.floor(Math.random() * 9999), overrides: {}}));
  $('surprise').addEventListener('click', () => { setState(surprise(state)); toast('New quilt rolled. Still seamless.'); });
  $('reset').addEventListener('click', () => { setState(presetState(PRESETS[0])); toast('Back to Saltmarsh'); });
  $('dlSvg').addEventListener('click', exportSvg);
  $('dlPng1').addEventListener('click', () => exportPng(1));
  $('dlPng3').addEventListener('click', () => exportPng(3));
  $('copyCss').addEventListener('click', copyCss);
}

function init() {
  buildControls();
  bindControls();
  bindStage();
  render(null);
}

init();
