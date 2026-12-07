// Checks a stitched tall capture for the two faults a frame join can leave:
//
//   stuckTiles: something that stays at the same place in the window while the page
//     scrolls under it (a "Menu" label or logo that is not position: fixed, so
//     hideFixed missed it) shows again at the top of every frame. Found by comparing
//     two frames at the same window position: a tile with detail in it that is the
//     same in both, while the frame as a whole moved.
//   repeatAtJoin: the strip just under a join already appears in the frame above it
//     (the page did not move as far as asked, or a pinned layer moved with the
//     window), so a block shows twice.
//
// Both work on grey pictures (one byte per pixel, see toGrey), usually at a quarter of
// the CSS px size. Coordinates in and out are in those pixels.

// RGBA (or RGB with `channels` 3) to one grey byte per pixel.
export function toGrey(data, width, height, channels = 4) {
  const out = new Uint8Array(width * height);
  for (let i = 0, j = 0; j < out.length; i += channels, j += 1) out[j] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  return out;
}

const blockStats = (g, w, x0, y0, bw, bh) => {
  let sum = 0;
  let sq = 0;
  for (let y = y0; y < y0 + bh; y += 1)
    for (let x = x0; x < x0 + bw; x += 1) {
      const v = g[y * w + x];
      sum += v;
      sq += v * v;
    }
  const n = bw * bh;
  const mean = sum / n;
  return { mean, sd: Math.sqrt(Math.max(0, sq / n - mean * mean)) };
};

const blockDiff = (a, b, w, x0, y0, bw, bh, ya = y0, yb = y0) => {
  let d = 0;
  for (let y = 0; y < bh; y += 1)
    for (let x = x0; x < x0 + bw; x += 1) d += Math.abs(a[(ya + y) * w + x] - b[(yb + y) * w + x]);
  return d / (bw * bh);
};

// Tiles (`tile` px square) of two same-size frames `a` and `b` that are the same (mean
// difference under `same`) and have detail (grey standard deviation over `detail`),
// when the frames as a whole differ by more than `moved`. Returns [{ x, y, w, h }].
export function stuckTiles(a, b, width, height, { tile = 12, same = 1.5, detail = 12, moved = 4 } = {}) {
  if (blockDiff(a, b, width, 0, 0, width, height) < moved) return []; // the page did not move: nothing to tell
  const out = [];
  for (let y = 0; y + tile <= height; y += tile)
    for (let x = 0; x + tile <= width; x += tile) {
      if (blockStats(b, width, x, y, tile, tile).sd < detail) continue;
      if (blockDiff(a, b, width, x, y, tile, tile) < same) out.push({ x, y, w: tile, h: tile });
    }
  return out;
}

// Does the strip of `strip` rows under row `join` of the stitched grey picture `g`
// (width × height) already appear within the `span` rows above the join? Only a strip
// with detail counts (a flat strip matches anything). Returns the row it repeats, or -1.
export function repeatAtJoin(g, width, height, join, { strip = 16, span = 225, same = 2, detail = 12 } = {}) {
  if (join + strip > height || join < strip) return -1;
  if (blockStats(g, width, 0, join, width, strip).sd < detail) return -1;
  for (let y = Math.max(0, join - span); y <= join - strip; y += 1) {
    if (blockDiff(g, g, width, 0, 0, width, strip, y, join) < same) return y;
  }
  return -1;
}

// Where two overlapping frames should meet. `a` and `b` are the same page rows (the
// overlap, `n` rows of `w` grey pixels) as each frame took them. Returns the row whose
// neighbourhood (`smooth` rows) differs least between the two, and that difference
// (mean grey levels): a join there runs through rows both frames agree on, not
// through a block that moved, scaled or changed tone between them. `diff` over about
// `jump` means no row agrees: the join shows an offset or a brightness jump.
export function bestJoin(a, b, w, n, { smooth = 12, edge = 6 } = {}) {
  const rowDiff = new Float64Array(n);
  for (let y = 0; y < n; y += 1) {
    let s = 0;
    for (let x = 0; x < w; x += 1) s += Math.abs(a[y * w + x] - b[y * w + x]);
    rowDiff[y] = s / w;
  }
  let best = { row: Math.floor(n / 2), diff: Infinity };
  const half = Math.floor(smooth / 2);
  for (let y = Math.min(edge, n - 1); y < Math.max(edge + 1, n - edge); y += 1) {
    let s = 0;
    let c = 0;
    for (let k = Math.max(0, y - half); k < Math.min(n, y + half); k += 1) {
      s += rowDiff[k];
      c += 1;
    }
    const d = s / c;
    // Ties go to the row nearest the middle.
    if (d < best.diff - 1e-9 || (Math.abs(d - best.diff) < 1e-9 && Math.abs(y - n / 2) < Math.abs(best.row - n / 2))) best = { row: y, diff: d };
  }
  return best;
}

export const JUMP = 6;
