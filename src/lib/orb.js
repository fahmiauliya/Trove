// The Trove orb: an LED tile wall wrapped on a sphere, in neutral grays.
// Pure math shared by the canvas component (browser) and the icon export
// script (Node): tile layout in whole device pixels, brightness per tile,
// quantized levels, sparkle.
import { fbm3 } from './noise.js';

export const BALL = '#161616'; // the backing ball behind the tiles
export const LEVELS = ['#2A2A2A', '#3D3D3D', '#8C8C8C', '#EDEDED']; // unlit, dim, mid, lit
export const LEVELS_SMALL = ['#2A2A2A', '#7A7A7A', '#F2F2F2']; // ≤ 32px: three levels only
export const SPARKLE = '#FFFFFF';
export const STATES = {
  idle: { rotation: 0.15, flow: 0.08, boost: 0, threshold: 0 },
  hover: { rotation: 0.25, flow: 0.12, boost: 0.1, threshold: 0 },
  thinking: { rotation: 0.6, flow: 0.3, boost: 0, threshold: -0.06 },
};
export const STATES_SMALL = {
  idle: { rotation: 0.12, flow: 0.06, boost: 0, threshold: 0 },
  hover: { rotation: 0.2, flow: 0.1, boost: 0.1, threshold: 0 },
  thinking: { rotation: 0.6, flow: 0.3, boost: 0, threshold: -0.06 },
};
const FREQ = 1.7;
const FREQ_SMALL = 0.85;

export const isSmall = (size) => size <= 32;
export const statesFor = (size) => (isSmall(size) ? STATES_SMALL : STATES);

// Tiles per side for a given CSS pixel size.
export function gridFor(size) {
  if (size >= 160) return 33;
  if (size >= 96) return 21;
  if (size >= 48) return 13;
  return 9;
}

const hash = (a, b, c = 0) => {
  let h = (a * 374761393 + b * 668265263 + c * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// Tile layout for a `size` square at `dpr`, in whole device pixels: the cell
// (tile + gap) is floored, the grid is centred and the canvas trimmed to
// n × cell plus a 1px ring for the backing ball. Tiles outside the circle are
// dropped. Computed once per size.
export function layout(size, dpr = 1, n = gridFor(size)) {
  const dev = Math.floor(size * dpr);
  const cell = Math.max(2, Math.floor(dev / n));
  const gap = n <= 13 ? 1 : Math.max(1, Math.round(cell * 0.2));
  const tile = cell - gap;
  const span = n * cell; // the tile grid, device px
  const pad = 1; // ring for the backing ball
  const px = span + 2 * pad;
  const tiles = [];
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const cx = (i + 0.5) * cell;
      const cy = (j + 0.5) * cell;
      const nx = (cx / span) * 2 - 1;
      const ny = (cy / span) * 2 - 1;
      const r2 = nx * nx + ny * ny;
      if (r2 > 0.98) continue;
      tiles.push({ i, j, x: pad + i * cell + Math.floor(gap / 2), y: pad + j * cell + Math.floor(gap / 2), nx, ny, z: Math.sqrt(1 - r2), seed: hash(i, j) });
    }
  }
  return { n, cell, gap, tile, px, pad, span, tiles, radius: tile >= 4 ? 1 : 0, bevel: size >= 48 && tile >= 5, small: isSmall(size) };
}

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Brightness 0..1 of one tile at time `t` (seconds): the sphere point is spun
// around the vertical axis, 3D noise is sampled there (drifting over time),
// shaped with smoothstep and darkened toward the rim.
export function brightness(tile, t, params, small = false) {
  const f = small ? FREQ_SMALL : FREQ;
  const a = t * params.rotation;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const x = tile.nx * ca + tile.z * sa;
  const z = -tile.nx * sa + tile.z * ca;
  const n = (fbm3(x * f, tile.ny * f, z * f + t * params.flow) + 1) / 2;
  const v = smoothstep(0.42 + params.threshold, 0.72 + params.threshold, n) + params.boost;
  return Math.min(1, v) * (0.55 + 0.45 * tile.z);
}

// Quantize: four levels, or three at small sizes.
export function level(v, small = false) {
  if (small) return v < 0.22 ? 0 : v < 0.6 ? 1 : 2;
  if (v < 0.16) return 0;
  if (v < 0.42) return 1;
  if (v < 0.7) return 2;
  return 3;
}
export const colorFor = (lv, small = false) => (small ? LEVELS_SMALL : LEVELS)[lv];
export const isLit = (lv, small = false) => lv === (small ? 2 : 3);

// Roughly 4% of the lit tiles sparkle, reshuffled every 400ms.
export function sparkles(tile, t) {
  return hash(tile.i, tile.j, Math.floor(t / 0.4) + 1) < 0.04;
}

// One still frame as rects (used by the static fallback and the icon export).
// Coordinates are in the layout's device pixels; `scale` maps them to the target size.
export function orbRects(size, { n = gridFor(size), t = 2.0, offset = 0, scale = 1 } = {}) {
  const lay = layout(size, 1, n);
  const small = isSmall(size) || n <= 9;
  const params = (small ? STATES_SMALL : STATES).idle;
  const r = (v) => +(v * scale + offset).toFixed(2);
  const ball = { cx: r(lay.px / 2 - offset / scale), cy: r(lay.px / 2 - offset / scale), r: +((lay.span / 2 + lay.pad) * scale).toFixed(2), fill: BALL };
  const rects = lay.tiles.map((tile) => ({ x: r(tile.x), y: r(tile.y), w: +(lay.tile * scale).toFixed(2), r: +(lay.radius * scale).toFixed(2), fill: colorFor(level(brightness(tile, t, params, small), small), small) }));
  return { ball, rects, px: lay.px };
}

export function orbSvg(size, opts = {}) {
  const { ball, rects, px } = orbRects(size, opts);
  const body = [`<circle cx="${ball.cx}" cy="${ball.cy}" r="${ball.r}" fill="${ball.fill}"/>`, ...rects.map((q) => `<rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.w}" rx="${q.r}" fill="${q.fill}"/>`)].join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${px} ${px}">${body}</svg>`;
}
