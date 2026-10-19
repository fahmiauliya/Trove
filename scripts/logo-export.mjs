// Writes the static Trove orb icons from the same tile and noise math as the
// animated logo (t = 2.0, idle, no sparkle):
//   public/favicon.svg          the orb (9 × 9 tiles) on a #111111 rounded square
//   public/apple-touch-icon.png 180 × 180, rendered from that SVG
//   public/icon-512.png         512 × 512
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { orbRects } from '../src/lib/orb.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SIZE = 64;
const ORB = 44; // the orb's diameter inside the square
const offset = (SIZE - ORB) / 2;
const radius = +(SIZE * 0.22).toFixed(2);

// The orb is laid out at 2× (the 9 × 9 grid in whole pixels) and scaled into the square.
const { ball, rects, px } = orbRects(ORB, { n: 9, t: 2.0 });
const scale = ORB / px;
const r = (v) => +(v * scale + offset).toFixed(2);
const tiles = rects.map((q) => `<rect x="${r(q.x)}" y="${r(q.y)}" width="${+(q.w * scale).toFixed(2)}" height="${+(q.w * scale).toFixed(2)}" rx="${+(q.r * scale).toFixed(2)}" fill="${q.fill}"/>`).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}"><rect width="${SIZE}" height="${SIZE}" rx="${radius}" fill="#111111"/><circle cx="${r(ball.cx)}" cy="${r(ball.cy)}" r="${+(ball.r * scale).toFixed(2)}" fill="${ball.fill}"/>${tiles}</svg>`;

writeFileSync(resolve(root, 'public/favicon.svg'), svg);
for (const [file, px] of [['apple-touch-icon.png', 180], ['icon-512.png', 512]]) {
  await sharp(Buffer.from(svg), { density: 72 * (px / SIZE) }).resize(px, px).png().toFile(resolve(root, 'public', file));
}
console.log(`favicon.svg (${rects.length} tiles, 9 × 9), apple-touch-icon.png, icon-512.png written to public/`);
