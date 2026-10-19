// The Trove orb: an LED tile wall wrapped on a sphere, in neutral grays.
// Pure math shared by the canvas component (browser) and the icon export
// script (Node): tile layout, brightness per tile, quantized levels, sparkle.
import { fbm3 } from './noise.js';

export const LEVELS = ['#1C1C1C', '#3D3D3D', '#8C8C8C', '#EDEDED']; // unlit, dim, mid, lit
export const SPARKLE = '#FFFFFF';
export const STATES = {
  idle: { rotation: 0.15, flow: 0.08, boost: 0, threshold: 0 },
  hover: { rotation: 0.25, flow: 0.12, boost: 0.1, threshold: 0 },
  thinking: { rotation: 0.6, flow: 0.3, boost: 0, threshold: -0.06 },
};
const FREQ = 1.7;

// Tiles per side for a given pixel size.
export function gridFor(size) {
  if (size >= 160) return 33;
  if (size >= 96) return 25;
  if (size >= 48) return 17;
  return 13;
}

const hash = (a, b, c = 0) => {
  let h = (a * 374761393 + b * 668265263 + c * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// Tile positions (in px, for a `size` square) and each tile's sphere point.
// Tiles outside the circle are dropped. Computed once per size.
export function layout(size, n = gridFor(size)) {
  const cell = size / n;
  const gap = cell * 0.25;
  const tile = cell - gap;
  const tiles = [];
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const cx = (i + 0.5) * cell;
      const cy = (j + 0.5) * cell;
      const nx = (cx / size) * 2 - 1;
      const ny = (cy / size) * 2 - 1;
      const r2 = nx * nx + ny * ny;
      if (r2 > 0.98) continue;
      tiles.push({ i, j, x: cx - tile / 2, y: cy - tile / 2, nx, ny, z: Math.sqrt(1 - r2), seed: hash(i, j) });
    }
  }
  return { n, cell, gap, tile, tiles, radius: tile >= 4 ? 1 : 0, bevel: tile >= 5 };
}

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Brightness 0..1 of one tile at time `t` (seconds) for the given parameters:
// the sphere point is spun around the vertical axis, 3D noise is sampled there
// (drifting along z over time), shaped with smoothstep and darkened toward the rim.
export function brightness(tile, t, params) {
  const a = t * params.rotation;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const x = tile.nx * ca + tile.z * sa;
  const z = -tile.nx * sa + tile.z * ca;
  const n = (fbm3(x * FREQ, tile.ny * FREQ, z * FREQ + t * params.flow) + 1) / 2;
  const v = smoothstep(0.42 + params.threshold, 0.72 + params.threshold, n) + params.boost;
  return Math.min(1, v) * (0.55 + 0.45 * tile.z);
}

// Quantize to the 4 levels.
export function level(v) {
  if (v < 0.16) return 0;
  if (v < 0.42) return 1;
  if (v < 0.7) return 2;
  return 3;
}

// Roughly 4% of the lit tiles sparkle, reshuffled every 400ms.
export function sparkles(tile, t) {
  return hash(tile.i, tile.j, Math.floor(t / 0.4) + 1) < 0.04;
}

// One still frame as SVG rects (used by the static fallback and the icon export).
export function orbRects(size, { n, t = 2.0, params = STATES.idle, offset = 0 } = {}) {
  const lay = layout(size, n);
  return lay.tiles.map((tile) => {
    const lv = level(brightness(tile, t, params));
    return { x: +(tile.x + offset).toFixed(2), y: +(tile.y + offset).toFixed(2), w: +lay.tile.toFixed(2), r: lay.radius, fill: LEVELS[lv] };
  });
}

export function orbSvg(size, opts = {}) {
  const rects = orbRects(size, opts).map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.w}" rx="${r.r}" fill="${r.fill}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${rects}</svg>`;
}
