// Writes the toolbar icons for a page that is in Trove (Extension v3, "Check on the
// icon"): the extension's own icon with the designer's saved check, a dark disc with a
// white ring and a white tick, in its top-right corner.
//   extension/icons/saved-16.png, extension/icons/saved-32.png
// Run: node scripts/extension-saved-icons.mjs
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const icons = resolve(root, 'extension/icons');

// Laid out on a 32-unit square. In the design the check is a 14px disc (1.5px white
// ring) beside a 16px icon; inside Chrome's 16px slot it has to sit on the icon, so it
// is drawn at 17/32 of the icon in the corner, the tick from Icon/Check scaled with it.
const D = 17; // disc diameter, ring included
const cx = 32 - D / 2;
const cy = D / 2;
const k = D / 14; // the design's 14px disc → D
const tick = 'M1.3 4.2L3.1 6L6.7 2.2'; // Saved check (8 × 8 box, at 3,3 in the 14px disc)
const badge = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <circle cx="${cx}" cy="${cy}" r="${D / 2}" fill="#ffffff"/>
  <circle cx="${cx}" cy="${cy}" r="${D / 2 - 1.5 * k}" fill="#111111"/>
  <g transform="translate(${32 - D + 3 * k} ${3 * k}) scale(${k})"><path d="${tick}" fill="none" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></g>
</svg>`;

for (const px of [16, 32]) {
  // Start from the 128px icon for a clean downscale, then lay the check on top.
  const base = await sharp(resolve(icons, 'icon-128.png')).resize(px, px).png().toBuffer();
  const over = await sharp(Buffer.from(badge), { density: 72 * (px / 32) }).resize(px, px).png().toBuffer();
  await sharp(base).composite([{ input: over }]).png().toFile(resolve(icons, `saved-${px}.png`));
}
console.log('saved-16.png and saved-32.png written to extension/icons/');
