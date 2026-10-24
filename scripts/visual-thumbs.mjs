// Board thumbnails for the Visuals pictures: public/visuals/thumbs/<name>.webp, 400 px wide, WebP q70, for every
// public/visuals/<name>.webp that has none (or is newer than its thumbnail). The board shows a thumbnail until a
// picture is drawn larger than about 380 device pixels (about 75% zoom on a 2x screen), then the full file.
//
//   npm run thumbs            make the missing ones
//   npm run thumbs -- --force remake all
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../public/visuals');
const OUT = resolve(DIR, 'thumbs');
const FORCE = process.argv.includes('--force');
mkdirSync(OUT, { recursive: true });
let made = 0, full = 0, small = 0;
for (const name of readdirSync(DIR).filter((f) => f.endsWith('.webp'))) {
  const src = resolve(DIR, name), dest = resolve(OUT, name);
  full += statSync(src).size;
  if (FORCE || !existsSync(dest) || statSync(dest).mtimeMs < statSync(src).mtimeMs) {
    await sharp(src).resize({ width: 400, withoutEnlargement: true }).webp({ quality: 70 }).toFile(dest);
    made += 1;
  }
  small += statSync(dest).size;
}
console.log(`thumbs: ${made} made; full set ${(full / 1048576).toFixed(2)} MB, thumbnails ${(small / 1048576).toFixed(2)} MB`);
