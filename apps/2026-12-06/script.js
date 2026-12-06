'use strict';

(() => {
  /* ---------- Constants ---------- */
  const FORMATS = {
    square: {label: 'Square 1:1', w: 1200, h: 1200},
    poster: {label: 'Poster 4:5', w: 1200, h: 1500},
    landscape: {label: 'Landscape 16:9', w: 1600, h: 900},
    phone: {label: 'Phone 9:16', w: 900, h: 1600},
    a4: {label: 'A4 portrait', w: 1240, h: 1754},
  };

  const PALETTES = [
    {name: 'Tidepool', bg: '#0b1d26', inks: ['#2ec4b6', '#cbf3f0', '#ffbf69', '#ff9f1c']},
    {name: 'Paper & Ink', bg: '#f4efe6', inks: ['#1b1b1f', '#e07a5f']},
    {name: 'Ember', bg: '#120a0a', inks: ['#ff4d2e', '#ff9e3d', '#ffd166', '#8a2b1e']},
    {name: 'Aurora', bg: '#070b1a', inks: ['#59f8e8', '#7b61ff', '#b8f35b', '#f26df9']},
    {name: 'Riso', bg: '#f7f3ea', inks: ['#ff48b0', '#0078bf', '#ffb800', '#00a95c']},
    {name: 'Moss', bg: '#e9ede1', inks: ['#2f3e2e', '#5b7553', '#a3b18a', '#c08552']},
    {name: 'Graphite', bg: '#ffffff', inks: ['#111111']},
  ];

  const SLIDERS = {
    field: [
      {key: 'noiseScale', label: 'Noise scale', min: 0.5, max: 8, step: 0.1, digits: 1},
      {key: 'curl', label: 'Curl', min: 0.2, max: 4, step: 0.05, digits: 2},
      {key: 'octaves', label: 'Detail', min: 1, max: 4, step: 1, digits: 0},
      {key: 'swirlSize', label: 'Swirl size', min: 0.05, max: 0.5, step: 0.01, digits: 2},
    ],
    lines: [
      {key: 'density', label: 'Density (start points)', min: 100, max: 6000, step: 50, digits: 0},
      {key: 'separation', label: 'Separation', min: 2, max: 30, step: 0.5, digits: 1, unit: 'px'},
      {key: 'stepLen', label: 'Step', min: 1, max: 10, step: 0.5, digits: 1, unit: 'px'},
      {key: 'maxLen', label: 'Max length', min: 50, max: 2400, step: 10, digits: 0, unit: 'px'},
      {key: 'minLen', label: 'Min length', min: 0, max: 400, step: 5, digits: 0, unit: 'px'},
    ],
    look: [
      {key: 'width', label: 'Stroke width', min: 0.3, max: 6, step: 0.1, digits: 1, unit: 'px'},
      {key: 'opacity', label: 'Opacity', min: 0.2, max: 1, step: 0.05, digits: 2},
    ],
  };
  const ALL_SLIDERS = [...SLIDERS.field, ...SLIDERS.lines, ...SLIDERS.look];

  const DEFAULTS = Object.freeze({
    seed: 48213, format: 'square', noiseScale: 2.2, curl: 1.4, octaves: 2, swirlSize: 0.2,
    density: 2600, separation: 7, stepLen: 3, maxLen: 1100, minLen: 40, width: 1.6, opacity: 0.95,
    style: 'lines', colorMode: 'random', paletteName: 'Tidepool',
    bg: PALETTES[0].bg, inks: PALETTES[0].inks,
    swirls: [{x: 0.3, y: 0.36, dir: 1}, {x: 0.7, y: 0.68, dir: -1}],
  });

  const STYLES = ['lines', 'dashes', 'dots'];
  const COLOR_MODES = ['random', 'angle', 'band'];
  const HEX = /^#[0-9a-f]{6}$/i;
  const STORAGE_KEY = 'driftquill:v1';
  const POINT_CAP = 250000;
  const MAX_SWIRLS = 12;
  const MAX_INKS = 6;
  const SWIRL_STRENGTH = 2.6;
  const SWIRL_PULL = 0.18;
  const STOP_RATIO = 0.6;
  const DRAW_MS = 900;
  const PNG_MAX_SIDE = 8000;
  const SAVE_DELAY = 300;
  const MAX_SEED = 999999;

  /* ---------- Seeded randomness and noise ---------- */
  function mulberry32(a) {
    let t = a >>> 0;
    return () => {
      t = (t + 0x6D2B79F5) >>> 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  const GRAD = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const F2 = 0.5 * (Math.sqrt(3) - 1);
  const G2 = (3 - Math.sqrt(3)) / 6;

  function makeNoise(seed) {
    const rng = mulberry32(seed ^ 0x9E3779B9);
    const p = Array.from({length: 256}, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    const perm = new Uint8Array(512).map((_, i) => p[i & 255]);
    const corner = (gi, x, y) => {
      const t = 0.5 - x * x - y * y;
      if (t < 0) return 0;
      const g = GRAD[gi & 7];
      return t * t * t * t * (g[0] * x + g[1] * y);
    };
    return (xin, yin) => {
      const s = (xin + yin) * F2;
      const i = Math.floor(xin + s);
      const j = Math.floor(yin + s);
      const t = (i + j) * G2;
      const x0 = xin - (i - t);
      const y0 = yin - (j - t);
      const i1 = x0 > y0 ? 1 : 0;
      const j1 = 1 - i1;
      const ii = i & 255;
      const jj = j & 255;
      const n0 = corner(perm[ii + perm[jj]], x0, y0);
      const n1 = corner(perm[ii + i1 + perm[jj + j1]], x0 - i1 + G2, y0 - j1 + G2);
      const n2 = corner(perm[ii + 1 + perm[jj + 1]], x0 - 1 + 2 * G2, y0 - 1 + 2 * G2);
      return 70 * (n0 + n1 + n2);
    };
  }

  /* ---------- Flow field ---------- */
  function makeField(s, W, H) {
    const noise = makeNoise(s.seed);
    const freq = s.noiseScale / Math.min(W, H);
    const radius = s.swirlSize * Math.min(W, H);
    const r2 = radius * radius;
    const swirls = s.swirls.map((w) => ({x: w.x * W, y: w.y * H, dir: w.dir}));
    const fbm = (x, y) => {
      let sum = 0;
      let amp = 1;
      let norm = 0;
      let f = freq;
      for (let o = 0; o < s.octaves; o++) {
        sum += amp * noise(x * f, y * f);
        norm += amp;
        amp *= 0.5;
        f *= 2;
      }
      return sum / norm;
    };
    const out = [0, 0];
    const field = (x, y) => {
      const a = fbm(x, y) * Math.PI * s.curl;
      let vx = Math.cos(a);
      let vy = Math.sin(a);
      for (const w of swirls) {
        const dx = x - w.x;
        const dy = y - w.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
        const k = SWIRL_STRENGTH * Math.exp(-(d * d) / r2);
        vx += ((-dy / d) * w.dir - (dx / d) * SWIRL_PULL) * k;
        vy += ((dx / d) * w.dir - (dy / d) * SWIRL_PULL) * k;
      }
      const len = Math.hypot(vx, vy) || 1;
      out[0] = vx / len;
      out[1] = vy / len;
      return out;
    };
    return {field, noise};
  }

  /* ---------- Occupancy grid (evenly spaced streamlines) ---------- */
  function makeGrid(W, H, cell) {
    const cols = Math.ceil(W / cell) + 1;
    const rows = Math.ceil(H / cell) + 1;
    const cells = Array.from({length: cols * rows}, () => []);
    const index = (x, y) => Math.floor(y / cell) * cols + Math.floor(x / cell);
    const add = (x, y, id, ord) => {
      const c = index(x, y);
      cells[c].push(x, y, id, ord);
      return c;
    };
    const free = (x, y, dist, ignore) => {
      const cx = Math.floor(x / cell);
      const cy = Math.floor(y / cell);
      const d2 = dist * dist;
      for (let gy = Math.max(0, cy - 1); gy <= Math.min(rows - 1, cy + 1); gy++) {
        for (let gx = Math.max(0, cx - 1); gx <= Math.min(cols - 1, cx + 1); gx++) {
          const list = cells[gy * cols + gx];
          for (let i = 0; i < list.length; i += 4) {
            const dx = list[i] - x;
            const dy = list[i + 1] - y;
            if (dx * dx + dy * dy < d2 && !(ignore && ignore(list[i + 2], list[i + 3]))) return false;
          }
        }
      }
      return true;
    };
    const pop = (c) => cells[c].splice(-4, 4);
    return {add, free, pop};
  }

  function traceDirection(ctx, x0, y0, dir, ordStart) {
    const {field, grid, W, H, h, stopDist, skip, maxSteps, id} = ctx;
    const pts = [];
    const added = [];
    let x = x0;
    let y = y0;
    let ord = ordStart;
    for (let k = 0; k < maxSteps; k++) {
      const v1 = field(x, y);
      const mx = x + v1[0] * h * 0.5 * dir;
      const my = y + v1[1] * h * 0.5 * dir;
      const v2 = field(mx, my);
      const nx = x + v2[0] * h * dir;
      const ny = y + v2[1] * h * dir;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) break;
      const cur = ord;
      const nearSeed = cur - ordStart <= skip;
      const ignore = (pid, pord) => pid === id && (pord > cur - skip || (nearSeed && pord <= skip));
      if (!grid.free(nx, ny, stopDist, ignore)) break;
      added.push(grid.add(nx, ny, id, ord));
      ord++;
      pts.push(nx, ny);
      x = nx;
      y = ny;
    }
    return {pts, added, ord};
  }

  function reversePairs(arr) {
    const out = new Array(arr.length);
    for (let i = 0; i < arr.length; i += 2) {
      out[arr.length - 2 - i] = arr[i];
      out[arr.length - 1 - i] = arr[i + 1];
    }
    return out;
  }

  function traceLines(s) {
    const t0 = performance.now();
    const {w: W, h: H} = FORMATS[s.format];
    const rng = mulberry32(s.seed);
    const {field, noise} = makeField(s, W, H);
    const grid = makeGrid(W, H, s.separation);
    const stopDist = s.separation * STOP_RATIO;
    const base = {field, grid, W, H, h: s.stepLen, stopDist,
      skip: Math.ceil(s.separation / s.stepLen) + 2,
      maxSteps: Math.max(1, Math.floor(s.maxLen / s.stepLen / 2))};
    const lines = [];
    let points = 0;
    let capped = false;
    for (let i = 0; i < s.density; i++) {
      const x = rng() * W;
      const y = rng() * H;
      const roll = rng();
      if (!grid.free(x, y, s.separation, null)) continue;
      const ctx = {...base, id: lines.length};
      const seedCell = grid.add(x, y, ctx.id, 0);
      const fwd = traceDirection(ctx, x, y, 1, 1);
      const bwd = traceDirection(ctx, x, y, -1, fwd.ord);
      const pts = [...reversePairs(bwd.pts), x, y, ...fwd.pts];
      if ((pts.length / 2 - 1) * s.stepLen < Math.max(s.minLen, s.stepLen)) {
        [...fwd.added, ...bwd.added].reverse().forEach(grid.pop);
        grid.pop(seedCell);
        continue;
      }
      const v = field(x, y);
      const angle = (Math.atan2(v[1], v[0]) + Math.PI) / (2 * Math.PI);
      const band = Math.min(0.999, Math.max(0, y / H + noise(x * 0.004, y * 0.004) * 0.08));
      lines.push({pts, roll, angle, band});
      points += pts.length / 2;
      if (points > POINT_CAP) {
        capped = true;
        break;
      }
    }
    return {lines, points, capped, W, H, ms: Math.round(performance.now() - t0)};
  }

  /* ---------- Drawing ---------- */
  function inkIndex(line, mode, n) {
    const f = mode === 'angle' ? line.angle : mode === 'band' ? line.band : line.roll;
    return Math.min(n - 1, Math.floor(f * n));
  }

  function groupByInk(geo, s) {
    const groups = s.inks.map(() => []);
    geo.lines.forEach((line) => groups[inkIndex(line, s.colorMode, s.inks.length)].push(line));
    return groups;
  }

  function dotsAlong(pts, count, spacing) {
    const dots = [pts[0], pts[1]];
    let carry = 0;
    for (let i = 2; i < count * 2; i += 2) {
      const dx = pts[i] - pts[i - 2];
      const dy = pts[i + 1] - pts[i - 1];
      const seg = Math.hypot(dx, dy);
      let d = spacing - carry;
      while (d <= seg) {
        dots.push(pts[i - 2] + (dx * d) / seg, pts[i - 1] + (dy * d) / seg);
        d += spacing;
      }
      carry = seg - (d - spacing);
    }
    return dots;
  }

  function drawArt(c2d, geo, s, scale, limit) {
    c2d.setTransform(scale, 0, 0, scale, 0, 0);
    c2d.globalAlpha = 1;
    c2d.fillStyle = s.bg;
    c2d.fillRect(0, 0, geo.W, geo.H);
    c2d.globalAlpha = s.opacity;
    c2d.lineWidth = s.width;
    c2d.lineCap = 'round';
    c2d.lineJoin = 'round';
    c2d.setLineDash(s.style === 'dashes' ? [s.width * 4, s.width * 3.2] : []);
    groupByInk(geo, s).forEach((group, idx) => {
      c2d.beginPath();
      group.forEach((line) => {
        const count = Math.min(line.pts.length / 2, limit);
        if (s.style === 'dots') {
          const dots = dotsAlong(line.pts, count, Math.max(s.width * 2.6, 1.5));
          for (let i = 0; i < dots.length; i += 2) {
            c2d.moveTo(dots[i] + s.width * 0.9, dots[i + 1]);
            c2d.arc(dots[i], dots[i + 1], s.width * 0.9, 0, Math.PI * 2);
          }
          return;
        }
        c2d.moveTo(line.pts[0], line.pts[1]);
        for (let i = 1; i < count; i++) c2d.lineTo(line.pts[i * 2], line.pts[i * 2 + 1]);
      });
      if (s.style === 'dots') {
        c2d.fillStyle = s.inks[idx];
        c2d.fill();
      } else {
        c2d.strokeStyle = s.inks[idx];
        c2d.stroke();
      }
    });
  }

  /* ---------- SVG export ---------- */
  const fx = (n) => (Math.round(n * 10) / 10).toString();

  function svgGroup(group, idx, s) {
    const color = s.inks[idx];
    const attrs = `inkscape:groupmode="layer" inkscape:label="Ink ${idx + 1} ${color}" id="ink-${idx + 1}" opacity="${s.opacity}"`;
    if (s.style === 'dots') {
      const r = fx(s.width * 0.9);
      const circles = group.flatMap((line) => {
        const dots = dotsAlong(line.pts, line.pts.length / 2, Math.max(s.width * 2.6, 1.5));
        const out = [];
        for (let i = 0; i < dots.length; i += 2) out.push(`<circle cx="${fx(dots[i])}" cy="${fx(dots[i + 1])}" r="${r}"/>`);
        return out;
      });
      return `<g ${attrs} fill="${color}">\n${circles.join('\n')}\n</g>`;
    }
    const dash = s.style === 'dashes' ? ` stroke-dasharray="${fx(s.width * 4)} ${fx(s.width * 3.2)}"` : '';
    const paths = group.map((line) => {
      const p = line.pts;
      const coords = [];
      for (let i = 2; i < p.length; i += 2) coords.push(`${fx(p[i])} ${fx(p[i + 1])}`);
      return `<path d="M${fx(p[0])} ${fx(p[1])}L${coords.join(' ')}"/>`;
    });
    return `<g ${attrs} fill="none" stroke="${color}" stroke-width="${fx(s.width)}" stroke-linecap="round" stroke-linejoin="round"${dash}>\n${paths.join('\n')}\n</g>`;
  }

  function toSVG(geo, s) {
    const groups = groupByInk(geo, s)
      .map((g, i) => (g.length ? svgGroup(g, i, s) : ''))
      .filter(Boolean);
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${geo.W}" height="${geo.H}" viewBox="0 0 ${geo.W} ${geo.H}">`,
      `<!-- Driftquill seed ${s.seed}: ${geo.lines.length} lines -->`,
      `<g inkscape:groupmode="layer" inkscape:label="Background" id="background"><rect width="${geo.W}" height="${geo.H}" fill="${s.bg}"/></g>`,
      ...groups,
      '</svg>',
    ].join('\n');
  }

  /* ---------- State: validation, URL hash, storage ---------- */
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function sanitize(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    const sliders = Object.fromEntries(ALL_SLIDERS.map((d) => [d.key, clamp(num(src[d.key], DEFAULTS[d.key]), d.min, d.max)]));
    const inks = Array.isArray(src.inks) ? src.inks.filter((c) => HEX.test(c)).slice(0, MAX_INKS) : [];
    const swirls = Array.isArray(src.swirls) ? src.swirls.slice(0, MAX_SWIRLS)
      .filter((w) => w && Number.isFinite(w.x) && Number.isFinite(w.y))
      .map((w) => ({x: clamp(w.x, 0, 1), y: clamp(w.y, 0, 1), dir: w.dir === -1 ? -1 : 1})) : DEFAULTS.swirls;
    const known = PALETTES.some((p) => p.name === src.paletteName) || src.paletteName === 'Custom';
    return {
      ...DEFAULTS,
      ...sliders,
      octaves: Math.round(sliders.octaves),
      seed: clamp(Math.round(num(src.seed, DEFAULTS.seed)), 0, MAX_SEED),
      format: Object.hasOwn(FORMATS, src.format) ? src.format : DEFAULTS.format,
      style: STYLES.includes(src.style) ? src.style : DEFAULTS.style,
      colorMode: COLOR_MODES.includes(src.colorMode) ? src.colorMode : DEFAULTS.colorMode,
      paletteName: known ? src.paletteName : DEFAULTS.paletteName,
      bg: HEX.test(src.bg) ? src.bg : DEFAULTS.bg,
      inks: inks.length ? inks : DEFAULTS.inks,
      swirls,
    };
  }

  function encodeState(s) {
    const bytes = new TextEncoder().encode(JSON.stringify(s));
    const bin = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeState(str) {
    try {
      const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
      return sanitize(JSON.parse(new TextDecoder().decode(bytes)));
    } catch (err) {
      console.warn('Driftquill: ignoring unreadable saved piece', err);
      return null;
    }
  }

  function loadInitial() {
    const hash = location.hash.slice(1);
    if (hash) {
      const fromHash = decodeState(hash);
      if (fromHash) return fromHash;
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return sanitize(JSON.parse(saved));
    } catch (err) {
      console.warn('Driftquill: could not read localStorage', err);
    }
    return sanitize(DEFAULTS);
  }

  window.Driftquill = {traceLines, loadInitial, toSVG, sanitize, encodeState, decodeState, DEFAULTS, FORMATS, PALETTES,
    SLIDERS, ALL_SLIDERS, drawArt, STORAGE_KEY, MAX_SWIRLS, MAX_INKS, DRAW_MS, PNG_MAX_SIDE, SAVE_DELAY, MAX_SEED};
})();

(() => {
  const DQ = window.Driftquill;
  const $ = (id) => document.getElementById(id);
  const els = {
    stage: $('stage'), art: $('art'), canvas: $('canvas'), swirlLayer: $('swirlLayer'), stats: $('stats'),
    seed: $('seed'), format: $('format'), palettes: $('palettes'), swatches: $('swatches'), colorMode: $('colorMode'),
    style: $('style'), swirlCount: $('swirlCount'), toast: $('toast'), pngScale: $('pngScale'),
  };
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = window.matchMedia('(max-width: 520px)');
  const ctx = els.canvas.getContext('2d');
  const sliderEls = {};

  let state = DQ.sanitize({});
  let geo = null;
  let pending = null;
  let scheduled = false;
  let anim = null;
  let saveTimer = 0;
  let toastTimer = 0;

  /* ---------- Render scheduling ---------- */
  function setState(patch, opts = {}) {
    state = DQ.sanitize({...state, ...patch});
    syncControls();
    request(opts);
    queueSave();
  }

  function request({retrace = true, animate = false, layout = false} = {}) {
    const prev = pending || {retrace: false, animate: false, layout: false};
    pending = {retrace: prev.retrace || retrace, animate: prev.animate || animate, layout: prev.layout || layout};
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(flush);
    }
  }

  function flush() {
    const job = pending;
    pending = null;
    scheduled = false;
    if (job.layout) layoutArt();
    if (job.retrace || !geo) {
      geo = DQ.traceLines(state);
      updateStats();
    }
    if (job.animate && !reduceMotion.matches) {
      startAnimation();
    } else {
      anim = null;
      drawNow(Infinity);
    }
  }

  function drawNow(limit) {
    DQ.drawArt(ctx, geo, state, els.canvas.width / geo.W, limit);
  }

  function startAnimation() {
    const longest = geo.lines.reduce((m, l) => Math.max(m, l.pts.length / 2), 2);
    const start = performance.now();
    const token = {};
    anim = token;
    const frame = (now) => {
      if (anim !== token) return;
      const p = Math.min(1, (now - start) / DQ.DRAW_MS);
      const eased = 1 - Math.pow(1 - p, 3);
      drawNow(p >= 1 ? Infinity : Math.max(2, Math.ceil(eased * longest)));
      if (p < 1) requestAnimationFrame(frame);
      else anim = null;
    };
    requestAnimationFrame(frame);
  }

  function layoutArt() {
    const {w, h} = DQ.FORMATS[state.format];
    const availW = els.stage.clientWidth;
    const availH = narrow.matches ? window.innerHeight * 0.72 : els.stage.clientHeight;
    const scale = Math.min(availW / w, availH / h);
    const cssW = Math.max(1, Math.floor(w * scale));
    const cssH = Math.max(1, Math.floor(h * scale));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    els.art.style.width = `${cssW}px`;
    els.art.style.height = `${cssH}px`;
    els.canvas.width = Math.round(cssW * dpr);
    els.canvas.height = Math.round(cssH * dpr);
  }

  function updateStats() {
    const fmt = (n) => n.toLocaleString('en-US');
    if (!geo.lines.length) {
      els.stats.textContent = '0 lines: lower Separation or Min length';
      return;
    }
    const pts = geo.points >= 1000 ? `${(geo.points / 1000).toFixed(1)}k` : fmt(geo.points);
    els.stats.textContent = `${fmt(geo.lines.length)} lines · ${pts} points · ${geo.ms} ms · seed ${state.seed}${geo.capped ? ' · point cap reached' : ''}`;
  }

  /* ---------- Persistence ---------- */
  function queueSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const code = DQ.encodeState(state);
      history.replaceState(null, '', `#${code}`);
      try {
        localStorage.setItem(DQ.STORAGE_KEY, JSON.stringify(state));
      } catch (err) {
        console.warn('Driftquill: could not save to localStorage', err);
      }
    }, DQ.SAVE_DELAY);
  }

  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2600);
  }

  /* ---------- Controls ---------- */
  function el(tag, props = {}, children = []) {
    const node = Object.assign(document.createElement(tag), props);
    children.forEach((c) => node.append(c));
    return node;
  }

  function buildSlider(def, retrace) {
    const id = `s-${def.key}`;
    const input = el('input', {type: 'range', id, min: def.min, max: def.max, step: def.step});
    const out = el('output', {htmlFor: id});
    input.addEventListener('input', () => setState({[def.key]: Number(input.value)}, {retrace}));
    sliderEls[def.key] = {input, out, def};
    return el('div', {className: 'slider'}, [
      el('div', {className: 'slider-head'}, [el('label', {htmlFor: id, textContent: def.label}), out]),
      input,
    ]);
  }

  function buildControls() {
    DQ.SLIDERS.field.forEach((d) => $('fieldSliders').append(buildSlider(d, true)));
    DQ.SLIDERS.lines.forEach((d) => $('lineSliders').append(buildSlider(d, true)));
    DQ.SLIDERS.look.forEach((d) => $('lookSliders').append(buildSlider(d, false)));
    Object.entries(DQ.FORMATS).forEach(([key, f]) => els.format.append(el('option', {value: key, textContent: f.label})));
    DQ.PALETTES.forEach((p) => {
      const bar = el('span', {className: 'chip-bar'}, [p.bg, ...p.inks].map((c) => {
        const s = el('span');
        s.style.background = c;
        return s;
      }));
      const chip = el('button', {type: 'button', className: 'chip'}, [bar, el('span', {className: 'chip-name', textContent: p.name})]);
      chip.dataset.name = p.name;
      chip.addEventListener('click', () => setState({paletteName: p.name, bg: p.bg, inks: [...p.inks]}, {retrace: false}));
      els.palettes.append(chip);
    });
  }

  function syncControls() {
    Object.values(sliderEls).forEach(({input, out, def}) => {
      const v = state[def.key];
      if (Number(input.value) !== v) input.value = v;
      out.textContent = `${v.toFixed(def.digits)}${def.unit ? ` ${def.unit}` : ''}`;
    });
    if (document.activeElement !== els.seed) els.seed.value = String(state.seed);
    els.format.value = state.format;
    els.colorMode.value = state.colorMode;
    els.style.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.style === state.style)));
    els.palettes.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.name === state.paletteName)));
    renderSwatches();
    renderSwirls();
  }

  function swatch(color, label, onPick, extraClass = '') {
    const input = el('input', {type: 'color', value: color});
    input.setAttribute('aria-label', label);
    input.addEventListener('input', () => onPick(input.value));
    return el('label', {className: `swatch ${extraClass}`, title: label}, [input]);
  }

  function renderSwatches() {
    const inputs = els.swatches.querySelectorAll('input[type="color"]');
    if (inputs.length === state.inks.length + 1) {
      [state.bg, ...state.inks].forEach((c, i) => {
        if (inputs[i].value.toLowerCase() !== c.toLowerCase()) inputs[i].value = c;
      });
      return;
    }
    const pick = (patch) => setState({...patch, paletteName: 'Custom'}, {retrace: false});
    const inks = state.inks.map((c, i) => swatch(c, `Ink ${i + 1}`, (v) => pick({inks: state.inks.map((x, j) => (j === i ? v : x))})));
    const add = el('button', {type: 'button', className: 'btn btn-icon btn-sm', textContent: '+', disabled: state.inks.length >= DQ.MAX_INKS});
    add.setAttribute('aria-label', 'Add ink');
    add.addEventListener('click', () => pick({inks: [...state.inks, state.inks[state.inks.length - 1]]}));
    const remove = el('button', {type: 'button', className: 'btn btn-icon btn-sm', textContent: '−', disabled: state.inks.length <= 1});
    remove.setAttribute('aria-label', 'Remove last ink');
    remove.addEventListener('click', () => pick({inks: state.inks.slice(0, -1)}));
    els.swatches.replaceChildren(
      swatch(state.bg, 'Background colour', (v) => pick({bg: v}), 'swatch-bg'),
      el('span', {className: 'swatch-sep'}),
      ...inks, add, remove,
    );
  }

  function bindControls() {
    els.seed.addEventListener('input', () => {
      els.seed.value = els.seed.value.replace(/\D/g, '');
    });
    els.seed.addEventListener('change', () => {
      const n = Number.parseInt(els.seed.value, 10);
      setState({seed: Number.isFinite(n) ? Math.min(n, DQ.MAX_SEED) : state.seed}, {animate: true});
    });
    els.format.addEventListener('change', () => setState({format: els.format.value}, {layout: true, animate: true}));
    els.colorMode.addEventListener('change', () => setState({colorMode: els.colorMode.value}, {retrace: false}));
    els.style.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => setState({style: b.dataset.style}, {retrace: false})));
    $('randomize').addEventListener('click', randomize);
    $('dice').addEventListener('click', randomize);
    $('replay').addEventListener('click', () => request({retrace: false, animate: true}));
    $('reset').addEventListener('click', () => {
      setState({...DQ.DEFAULTS}, {layout: true, animate: true});
      toast('Reset to the sample piece');
    });
    $('addSwirl').addEventListener('click', () => {
      const r = Math.random;
      addSwirl({x: 0.15 + r() * 0.7, y: 0.15 + r() * 0.7, dir: r() < 0.5 ? 1 : -1});
    });
    $('clearSwirls').addEventListener('click', () => setState({swirls: []}));
    $('exportSvg').addEventListener('click', exportSvg);
    $('exportPng').addEventListener('click', exportPng);
    $('copyLink').addEventListener('click', copyLink);
    els.art.addEventListener('pointerdown', onArtPointerDown);
    els.art.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', () => request({retrace: false, layout: true}));
  }

  function randomize() {
    setState({seed: Math.floor(Math.random() * (DQ.MAX_SEED + 1))}, {animate: true});
  }

  /* ---------- Swirls ---------- */
  const SWIRL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.05-4.95" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M18.5 3.5v4.2h-4.2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function addSwirl(w) {
    if (state.swirls.length >= DQ.MAX_SWIRLS) {
      toast(`Up to ${DQ.MAX_SWIRLS} swirls: remove one first`);
      return false;
    }
    setState({swirls: [...state.swirls, w]});
    return true;
  }

  const updateSwirl = (i, patch) => setState({swirls: state.swirls.map((w, j) => (j === i ? {...w, ...patch} : w))});

  function removeSwirl(i) {
    setState({swirls: state.swirls.filter((_, j) => j !== i)});
    const markers = els.swirlLayer.querySelectorAll('.swirl');
    (markers[Math.min(i, markers.length - 1)] || $('addSwirl')).focus();
  }

  function buildMarker(i) {
    const b = el('button', {type: 'button', className: 'swirl', innerHTML: SWIRL_ICON});
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      b.focus();
      startDrag(i, e, b);
    });
    b.addEventListener('dblclick', () => updateSwirl(i, {dir: -state.swirls[i].dir}));
    b.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      removeSwirl(i);
    });
    b.addEventListener('keydown', (e) => onMarkerKey(e, i));
    return b;
  }

  function onMarkerKey(e, i) {
    const step = e.shiftKey ? 0.05 : 0.01;
    const moves = {ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step]};
    const w = state.swirls[i];
    if (moves[e.key]) {
      e.preventDefault();
      updateSwirl(i, {x: Math.min(1, Math.max(0, w.x + moves[e.key][0])), y: Math.min(1, Math.max(0, w.y + moves[e.key][1]))});
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      updateSwirl(i, {dir: -w.dir});
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      removeSwirl(i);
    }
  }

  function renderSwirls() {
    const n = state.swirls.length;
    if (els.swirlLayer.children.length !== n) {
      els.swirlLayer.replaceChildren(...state.swirls.map((_, i) => buildMarker(i)));
    }
    state.swirls.forEach((w, i) => {
      const m = els.swirlLayer.children[i];
      m.style.left = `${w.x * 100}%`;
      m.style.top = `${w.y * 100}%`;
      m.classList.toggle('ccw', w.dir === -1);
      m.setAttribute('aria-label', `Swirl ${i + 1}, ${w.dir === 1 ? 'clockwise' : 'counter-clockwise'}. Arrow keys move, Enter flips, Delete removes`);
    });
    els.swirlCount.textContent = n ? `${n} swirl${n > 1 ? 's' : ''}` : 'No swirls';
    $('addSwirl').disabled = n >= DQ.MAX_SWIRLS;
    $('clearSwirls').disabled = n === 0;
  }

  function pointerPos(e) {
    const r = els.art.getBoundingClientRect();
    return {x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))};
  }

  function onArtPointerDown(e) {
    if (e.target !== els.canvas || e.button !== 0) return;
    e.preventDefault();
    if (!addSwirl({...pointerPos(e), dir: e.shiftKey ? -1 : 1})) return;
    const i = state.swirls.length - 1;
    startDrag(i, e, els.swirlLayer.children[i]);
  }

  function startDrag(i, e, marker) {
    const id = e.pointerId;
    els.art.setPointerCapture(id);
    marker.classList.add('dragging');
    const move = (ev) => {
      if (ev.pointerId === id) updateSwirl(i, pointerPos(ev));
    };
    const end = (ev) => {
      if (ev.pointerId !== id) return;
      marker.classList.remove('dragging');
      els.art.removeEventListener('pointermove', move);
      els.art.removeEventListener('pointerup', end);
      els.art.removeEventListener('pointercancel', end);
    };
    els.art.addEventListener('pointermove', move);
    els.art.addEventListener('pointerup', end);
    els.art.addEventListener('pointercancel', end);
  }

  /* ---------- Export ---------- */
  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = el('a', {href: url, download: name});
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportSvg() {
    if (!geo.lines.length) {
      toast('Nothing to export: lower Separation first');
      return;
    }
    const svg = DQ.toSVG(geo, state);
    const name = `driftquill-${state.seed}.svg`;
    download(new Blob([svg], {type: 'image/svg+xml'}), name);
    const layers = (svg.match(/id="ink-/g) || []).length;
    toast(`SVG saved: ${name} (${layers} colour layer${layers > 1 ? 's' : ''})`);
  }

  function exportPng() {
    const want = Number(els.pngScale.value) || 1;
    const scale = Math.min(want, DQ.PNG_MAX_SIDE / Math.max(geo.W, geo.H));
    const off = el('canvas', {width: Math.round(geo.W * scale), height: Math.round(geo.H * scale)});
    DQ.drawArt(off.getContext('2d'), geo, state, scale, Infinity);
    const name = `driftquill-${state.seed}-${off.width}x${off.height}.png`;
    off.toBlob((blob) => {
      if (!blob) {
        toast('PNG export failed: try a smaller scale');
        return;
      }
      download(blob, name);
      toast(`PNG saved: ${name}`);
    }, 'image/png');
  }

  async function copyLink() {
    const url = `${location.href.split('#')[0]}#${DQ.encodeState(state)}`;
    history.replaceState(null, '', url);
    try {
      await navigator.clipboard.writeText(url);
      toast('Link copied: it rebuilds this exact piece');
    } catch (err) {
      console.warn('Driftquill: clipboard unavailable', err);
      toast('Could not copy: the link is in your address bar');
    }
  }

  /* ---------- Keyboard ---------- */
  function onKey(e) {
    const t = e.target;
    if (e.metaKey || e.ctrlKey || e.altKey || t.closest('input, select, textarea')) return;
    const onButton = Boolean(t.closest('button'));
    const key = e.key.toLowerCase();
    if (key === 'r') randomize();
    else if (key === 's') exportSvg();
    else if (key === 'p') exportPng();
    else if (key === ' ' && !onButton) {
      e.preventDefault();
      request({retrace: false, animate: true});
    }
  }

  /* ---------- Start ---------- */
  state = DQ.loadInitial();
  buildControls();
  bindControls();
  syncControls();
  request({layout: true, animate: true});
})();
