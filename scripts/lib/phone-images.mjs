// Vite plugin: the phone-sized copies of the site's WebP pictures (see
// src/lib/phoneImage.js). `vite build` writes dist/sm/<dir>/<name>.webp, PHONE_W px
// wide, for every WebP in public/<dir>; a file that is not wider is copied as it is,
// so every /sm/ path exists. The dev server makes them on request. Nothing is
// committed: a new picture gets its copy with the next build.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { PHONE_DIRS, PHONE_W } from '../../src/lib/phoneImage.js';

async function small(file) {
  const input = await readFile(file);
  const { width } = await sharp(input).metadata();
  if (!(width > PHONE_W)) return input;
  return sharp(input).resize({ width: PHONE_W }).webp({ quality: 80 }).toBuffer();
}

export default function phoneImages() {
  let publicDir;
  let outDir;
  return {
    name: 'trove-phone-images',
    configResolved(config) {
      publicDir = config.publicDir;
      outDir = join(config.root, config.build.outDir);
    },
    configureServer(server) {
      const route = new RegExp(`^/sm/((?:${PHONE_DIRS.join('|')})/[^/?#]+\\.webp)(?:[?#].*)?$`);
      server.middlewares.use(async (req, res, next) => {
        const m = route.exec(req.url || '');
        if (!m) return next();
        try {
          const body = await small(join(publicDir, decodeURIComponent(m[1])));
          res.setHeader('Content-Type', 'image/webp');
          res.end(body);
        } catch {
          res.statusCode = 404;
          res.end();
        }
      });
    },
    async writeBundle() {
      let n = 0;
      for (const dir of PHONE_DIRS) {
        const names = (await readdir(join(publicDir, dir)).catch(() => [])).filter((f) => f.endsWith('.webp'));
        await mkdir(join(outDir, 'sm', dir), { recursive: true });
        await Promise.all(names.map(async (f) => writeFile(join(outDir, 'sm', dir, f), await small(join(publicDir, dir, f)))));
        n += names.length;
      }
      this.info?.(`phone pictures: ${n}`);
    },
  };
}
