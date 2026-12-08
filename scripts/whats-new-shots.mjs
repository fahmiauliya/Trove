// Pictures for the What's new entries: screenshots of Trove itself, 960 × 600 WebP
// (quality 70) in public/whats-new/. `node scripts/whats-new-shots.mjs [name …]`.
// Each is taken at 1440 × 900 on a returning visit (the short intro line).
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.SITE_PORT) || 5197;
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port, strictPort: true } });
await server.listen();
const base = `http://127.0.0.1:${port}/`;

const shots = {
  search: async (page) => {
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm');
    await page.keyboard.press('Meta+k');
    await page.waitForSelector('.sq__input');
    await page.locator('.sq__input').pressSequentially('pa', { delay: 80 });
    await page.waitForTimeout(800);
  },
  'open-source': async (page) => {
    await page.goto(`${base}#open-source`);
    await page.waitForTimeout(1500);
  },
  folders: async (page) => {
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm');
    await page.waitForTimeout(1500);
  },
};

const only = process.argv.slice(2);
const browser = await chromium.launch();
try {
  for (const [name, go] of Object.entries(shots)) {
    if (only.length && !only.includes(name)) continue;
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem('trove:intro-seen', '1');
        localStorage.setItem('trove:whats-new-seen', '9999-12-31');
      } catch { /* */ }
    });
    const page = await ctx.newPage();
    await go(page);
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
    const png = await page.screenshot();
    const out = `public/whats-new/${name}.webp`;
    const info = await sharp(png).resize({ width: 960, height: 600 }).webp({ quality: 70 }).toFile(out);
    console.log(`✓ ${out} ${info.width}×${info.height} ${Math.round(info.size / 1024)} KB`);
    await ctx.close();
  }
} finally {
  await browser.close();
  await server.close();
}
