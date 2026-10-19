// The Trove orb: an LED tile wall wrapped on a sphere, in white tiles whose
// alpha follows a smooth brightness. Pure math shared by the canvas component
// (browser) and the icon export script (Node): tile layout in whole device
// pixels, brightness per tile, sparkle.
import { fbm3 } from './noise.js';

export const UNLIT_ALPHA = 0.1;
export const LIT_ALPHA = 0.95;
export const STATES = {
  idle: { rotation: 0.1, flow: 0.05, boost: 0, threshold: 0 },
  hover: { rotation: 0.15, flow: 0.08, boost: 0.1, threshold: 0 },
  thinking: { rotation: 0.35, flow: 0.15, boost: 0, threshold: -0.06 },
};
const FREQ_SMALL = 0.8; // ≤ 32px: 2–3 large soft patches
const FREQ = 1.1;

export const isSmall = (size) => size <= 32;

const hash = (a, b, c = 0) => {
  let h = (a * 374761393 + b * 668265263 + c * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// Grid for a `size` square at `dpr`, in whole device pixels. Up to 32px the
// tile is 2 device px per 1× (4 at 2×) with a 1px gap and the grid is
// floor((devicePx + gap) / (tile + gap)) made odd: 9 × 9 at 1×, 11 × 11 at 2×
// for 28px. Larger sizes keep 13 / 21 / 33 tiles with a ~20% gap. The grid
// is centred with whole-pixel offsets; tiles outside the circle are dropped.
export function layout(size, dpr = 1) {
  const devicePx = Math.round(size * dpr);
  let tile;
  let gap;
  let n;
  if (isSmall(size)) {
    // 1×: 2px tiles with a 1px gap (22px → 7 × 7, 28px → 9 × 9);
    // 2× and up: the cell that fits 11 tiles (44px → 3 + 1 → 11 × 11, 56px → 4 + 1 → 11 × 11).
    gap = 1;
    const cell = dpr >= 2 ? Math.max(3, Math.floor((devicePx + gap) / 11)) : 3;
    tile = cell - gap;
    n = Math.floor((devicePx + gap) / cell);
    if (n % 2 === 0) n -= 1;
  } else {
    n = size >= 160 ? 33 : size >= 96 ? 21 : 13;
    const cell = Math.max(2, Math.floor(devicePx / n));
    gap = Math.max(1, Math.round(cell * 0.2));
    tile = cell - gap;
  }
  const cell = tile + gap;
  const span = n * cell - gap;
  const offset = Math.floor((devicePx - span) / 2);
  const tiles = [];
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const nx = ((i + 0.5) / n) * 2 - 1;
      const ny = ((j + 0.5) / n) * 2 - 1;
      const r2 = nx * nx + ny * ny;
      if (r2 > 0.98) continue;
      tiles.push({ i, j, x: offset + i * cell, y: offset + j * cell, nx, ny, z: Math.sqrt(1 - r2), seed: hash(i, j) });
    }
  }
  return { n, tile, gap, cell, px: devicePx, offset, span, tiles, radius: tile >= 4 ? 1 : 0, small: isSmall(size) };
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

// Tile alpha from a brightness: 0.10 unlit to 0.95 fully lit.
export const alphaFor = (v) => UNLIT_ALPHA + (LIT_ALPHA - UNLIT_ALPHA) * Math.min(1, Math.max(0, v));

// Roughly 4% of the bright tiles sparkle, reshuffled every 400ms (sizes above 32px only).
export function sparkles(tile, t) {
  return hash(tile.i, tile.j, Math.floor(t / 0.4) + 1) < 0.04;
}

// One still frame as rects in the layout's device pixels (static fallback and
// the icon export): white tiles with their alpha.
export function orbRects(size, { dpr = 1, t = 2.0 } = {}) {
  const lay = layout(size, dpr);
  const params = STATES.idle;
  return { px: lay.px, rects: lay.tiles.map((tile) => ({ x: tile.x, y: tile.y, w: lay.tile, r: lay.radius, a: +alphaFor(brightness(tile, t, params, lay.small)).toFixed(3) })) };
}

export function orbSvg(size, opts = {}) {
  const { px, rects } = orbRects(size, opts);
  const body = rects.map((q) => `<rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.w}" rx="${q.r}" fill="#fff" fill-opacity="${q.a}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${px} ${px}">${body}</svg>`;
}
