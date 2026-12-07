// One-off: one tall, continuous picture of the top of every bookmarked page, for the
// tall Bookmarks cards.
//
// For each bookmark in src/data/bookmarks.json without `tall`:
//   1. Open it in a 1440 × 900 window (the window stays that size, so sections sized
//      to 100vh keep their height) and wait for it to load.
//   2. Hide cookie and consent banners with CSS (hideConsent in extension/lib/page.js;
//      nothing is clicked).
//   3. Hide the scrollbars, then scroll slowly through the first 2160 px and back to the
//      top, waiting for images and running animations (wakePage).
//   4. Check the first screen is not one flat colour (a loading screen): up to 3 tries,
//      then once more after 15 s and a canvas or some text on the page.
//   5. Take the top 2160 px (2:3, the card's shape):
//      - a page that scrolls the window: one Playwright screenshot of the page with a
//        clip (captureBeyondViewport), so fixed and sticky headers appear once;
//      - a page that scrolls its own container (findScroller), or a scroll-jacking page
//        (Lenis, Locomotive and similar, which only move on wheel events): three
//        900 px frames, scrolling the container or sending wheel events, with every
//        fixed or sticky element hidden after the first frame (hideFixed), stitched.
//      A shorter page gives the whole page.
//   6. Look for an empty band: a run of near-flat rows over 25% of the picture
//      (emptyBand), which is content that had not drawn yet. Take it once more at half
//      the pace with longer waits, keep the better one, and list the pages still empty.
//   7. Save it as public/previews/<slug>-tall.webp, 960 × 1440 (TALL in
//      extension/lib/image.js, WebP quality 75), and write
//      `tall: "/previews/<slug>-tall.webp"` into the entry. The top preview stays.
//
// --types guesses page types from the address, tags and what each page says about
// itself (title, description, h1, nav links, saved in the state file while capturing):
// bookmarks without a type or with a guessed one get `pageType` + `typeGuessed: true`;
// an unsure guess writes nothing (Other).
//
// Resumable: a bookmark with `tall` is skipped (--force takes it again) and the data
// file is written after every bookmark. Failures are logged with the reason and leave
// the bookmark as it is.
//
//   npm run backfill                          every bookmark still without `tall`
//   npm run backfill -- --only gilion,hex     only these ids or slugs
//   npm run backfill -- --force --only hex    take these again
//   npm run backfill -- --limit 5
//   npm run backfill -- --types               page types from the saved page details
//
// Disk: pictures go straight to WebP from memory; Chromium runs with a 1-byte disk
// cache and a temp profile this script deletes; it stops cleanly under 60 MB free.

import { existsSync, mkdtempSync, readFileSync, rmSync, statfsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { BOOKMARKS_PATH, getSlug, PREVIEW_DIR } from '../extension/lib/core.js';
import { captureSettled, emptyBand, isFlat, nearlySame, signature, TALL, tallFrames, tallPageHeight } from '../extension/lib/image.js';
import { findScroller, hideConsent, hideFixed, hideScrollbars, scrollerBox, scrollPage, wakePage } from '../extension/lib/page.js';
import { guessType } from './lib/guess-page-type.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = resolve(ROOT, BOOKMARKS_PATH);
const OUT_DIR = resolve(ROOT, PREVIEW_DIR);

// Saved by the owner with the extension on 2026-12-07: their page types are theirs to set.
const OWNER_SAVED = new Set(['https://linear.app', 'https://otakudesu.blog', 'https://immersive-g.com']);

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const value = (name) => {
  const i = argv.findIndex((a) => a === name || a.startsWith(`${name}=`));
  if (i < 0) return null;
  return argv[i].includes('=') ? argv[i].split('=').slice(1).join('=') : argv[i + 1] ?? null;
};
const LIMIT = value('--limit') ? Number(value('--limit')) : Infinity;
const ONLY = value('--only') ? value('--only').split(',').map((s) => s.trim()).filter(Boolean) : null;
const FORCE = flag('--force');
const TYPES = flag('--types');
const STATE = resolve(value('--state') || join(tmpdir(), 'trove-tall-state.json'));
const WORKERS = Number(value('--workers') || 3);
const MIN_FREE = 60 * 1024 * 1024;

const VIEW = { width: 1440, height: 900 };
const PAGE_H = tallPageHeight(VIEW.width); // 2160
const SITE_TIMEOUT = 30_000;
const SITE_BUDGET = 150_000;
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36';
const AD_HOSTS = /doubleclick|googlesyndication|adsystem|adservice|googleads|adnxs|taboola|outbrain|carbonads|buysellads|ethicalads|pagead|criteo|rubiconproject|pubmatic|openx|adroll|media\.net/i;
const CHALLENGE = /just a moment|security verification|not a bot|checking your browser|verifying you are human/i;

const freeBytes = () => {
  const s = statfsSync('/');
  return s.bavail * s.bsize;
};
const kb = (n) => `${Math.round(n / 1024)} KB`;
const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;

const tree = JSON.parse(readFileSync(DATA, 'utf8'));
const bookmarks = [];
(function walk(nodes) {
  for (const n of nodes) {
    if (n.type === 'folder') walk(n.children || []);
    else if (n.type === 'bookmark' && n.url) bookmarks.push(n);
  }
})(tree);
const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {};
const save = () => {
  writeFileSync(DATA, `${JSON.stringify(tree, null, 2)}\n`);
  writeFileSync(STATE, JSON.stringify(state, null, 1));
};

// The extension's key order, with typeGuessed after pageType and tall after image.
const ORDER = ['type', 'id', 'name', 'url', 'tags', 'thumbnail', 'image', 'tall', 'pageType', 'typeGuessed', 'sections', 'added'];
function setFields(node, fields) {
  const next = { ...node, ...fields };
  for (const [k, v] of Object.entries(fields)) if (v === undefined) delete next[k];
  const keys = [...ORDER.filter((k) => k in next), ...Object.keys(next).filter((k) => !ORDER.includes(k))];
  for (const k of Object.keys(node)) delete node[k];
  for (const k of keys) node[k] = next[k];
}

// What the page says about itself, for the page-type guess.
const readSignals = () => {
  const meta = (sel) => document.querySelector(sel)?.getAttribute('content')?.trim() || '';
  const links = [...document.querySelectorAll('header a, nav a, [role="navigation"] a, header button, nav button')]
    .map((a) => (a.innerText || a.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' '))
    .filter((t) => t && t.length < 40);
  return {
    title: document.title.trim(),
    description: meta('meta[name="description"]') || meta('meta[property="og:description"]'),
    siteName: meta('meta[property="og:site_name"]'),
    ogType: meta('meta[property="og:type"]'),
    h1: (document.querySelector('h1')?.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 160),
    nav: [...new Set(links)].slice(0, 40),
  };
};

// The first screen's flat flag and grey signature (see extension/lib/image.js).
async function screenInfo(png) {
  const small = sharp(png).resize(720, 450);
  const rgba = await small.clone().ensureAlpha().raw().toBuffer();
  const sig = signature(await sharp(png).resize(32, 20, { fit: 'fill' }).ensureAlpha().raw().toBuffer());
  return { flat: isFlat(rgba), sig };
}
const screen = async (page) => {
  await page.evaluate(hideConsent).catch(() => {});
  return screenInfo(await page.screenshot({ type: 'png' }));
};

// Wheel events move the page (a scroll-jacking site whose document doesn't scroll)?
async function wheelMoves(page) {
  await page.mouse.move(VIEW.width / 2, VIEW.height / 2);
  const before = await screen(page);
  await page.mouse.wheel(0, VIEW.height);
  await page.waitForTimeout(1500);
  const after = await screen(page);
  await page.mouse.wheel(0, -VIEW.height * 4);
  await page.waitForTimeout(1500);
  return !nearlySame(before.sig, after.sig);
}

// wakePage takes two arguments; page.evaluate passes one.
const wake = (page, to, pace) => page.evaluate(`(${wakePage})(${to}, ${pace})`).catch(() => {});

// pace 2 is the retry for an empty band: half the scroll speed, twice the waits.
async function captureTall(browser, node, pace = 1) {
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1, locale: 'en-US', userAgent: USER_AGENT, serviceWorkers: 'block' });
  const out = { signals: null, banner: [], png: null, mode: null, height: 0, fail: null };
  let timer;
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(SITE_TIMEOUT);
    await page.route(/.*/, (route) => (AD_HOSTS.test(route.request().url()) ? route.abort() : route.continue()));
    const work = (async () => {
      try {
        await page.goto(node.url, { waitUntil: 'load', timeout: SITE_TIMEOUT });
      } catch (err) {
        throw new Error(`site failed: ${/timeout/i.test(err.message) ? 'did not load in 30s' : err.message.split('\n')[0].replace(/^page\.goto: /, '')}`);
      }
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
      await page.waitForTimeout(2500 * pace); // consent tools often come in a moment after load
      for (let i = 0; i < 6; i += 1) {
        const text = await page.evaluate(() => `${document.title} ${document.body?.innerText.slice(0, 400) || ''}`).catch(() => '');
        if (!CHALLENGE.test(text)) break;
        if (i === 5) throw new Error('blocked by a bot check');
        await page.waitForTimeout(2500);
      }
      out.signals = await page.evaluate(readSignals).catch(() => null);
      out.banner = (await page.evaluate(hideConsent).catch(() => ({ found: [] }))).found;
      await page.evaluate(hideScrollbars).catch(() => {});

      // A loading screen: wait it out before anything else.
      let first = await captureSettled(() => screen(page));
      if (first.flat) {
        await page.waitForTimeout(15_000);
        await page.waitForFunction(() => document.querySelector('canvas') || (document.body?.innerText || '').trim().length > 80, null, { timeout: 15_000 }).catch(() => {});
        first = await captureSettled(() => screen(page));
      }
      if (first.flat) {
        out.fail = 'still a flat colour after 3 tries and a 15 s wait (loading screen)';
        return;
      }

      const dims = await page.evaluate(findScroller);
      if (dims.inner) out.mode = 'container';
      else if (dims.H > dims.h + 4) out.mode = 'window';
      else out.mode = (await wheelMoves(page)) ? 'wheel' : 'one screen';

      if (out.mode === 'window') {
        await wake(page, Math.min(dims.H, PAGE_H + VIEW.height), pace);
        await page.evaluate(hideConsent).catch(() => {});
        await page.waitForTimeout(600 * pace);
        // Read the height again: lazy content can make the page longer.
        const H = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0));
        out.height = Math.min(H, PAGE_H);
        out.png = await page.screenshot({ type: 'png', fullPage: true, clip: { x: 0, y: 0, width: VIEW.width, height: out.height }, timeout: 60_000 });
        return;
      }

      // Stitched: one screen at a time, fixed elements only in the first.
      const frames = [];
      let background = { r: 255, g: 255, b: 255 };
      if (out.mode === 'container') {
        await wake(page, Math.min(dims.H, PAGE_H + VIEW.height), pace);
        await page.evaluate(hideConsent).catch(() => {});
        await page.waitForTimeout(600 * pace);
        // The container's box: after the first frame only this part moves (PostHog
        // scrolls a window inside a fixed desktop frame).
        const box = await page.evaluate(scrollerBox);
        out.height = Math.min(PAGE_H, box.y + dims.H);
        const plan = tallFrames(dims.H, box.h, VIEW.width);
        for (const [k, y] of plan.targets.entries()) {
          if (k === 1) await page.evaluate(hideFixed);
          await page.evaluate(scrollPage, y);
          await page.waitForTimeout(700 * pace);
          const at = await page.evaluate(() => document.querySelector('[data-trove-scroller]')?.scrollTop ?? 0);
          if (k === 0) {
            const png = await page.screenshot({ type: 'png' });
            frames.push({ x: 0, y: 0, png });
            // What is around the container, for the rows below the first screen.
            const { data } = await sharp(png).extract({ left: 2, top: VIEW.height - 3, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
            background = { r: data[0], g: data[1], b: data[2] };
          } else {
            const png = await page.screenshot({ type: 'png', clip: { x: box.x, y: box.y, width: box.w, height: box.h } });
            frames.push({ x: box.x, y: box.y + at, png });
          }
        }
      } else {
        await page.mouse.move(VIEW.width / 2, VIEW.height / 2);
        const count = out.mode === 'wheel' ? PAGE_H / VIEW.height : 1;
        let last = null;
        for (let k = 0; k < count; k += 1) {
          if (k === 1) await page.evaluate(hideFixed);
          if (k > 0) {
            await page.mouse.wheel(0, VIEW.height);
            await page.waitForTimeout(1500 * pace); // smooth scrolling settles
          }
          await page.evaluate(hideConsent).catch(() => {});
          const png = await page.screenshot({ type: 'png' });
          const { sig } = await screenInfo(png);
          if (last && nearlySame(sig, last)) break; // the end of the page
          last = sig;
          frames.push({ x: 0, y: k * VIEW.height, png });
        }
        out.height = frames.length * VIEW.height;
      }
      // Each frame cut to what fits in the picture.
      const composite = [];
      for (const f of frames) {
        const meta = await sharp(f.png).metadata();
        const h = Math.min(meta.height, out.height - f.y);
        if (h <= 0) continue;
        const input = h < meta.height ? await sharp(f.png).extract({ left: 0, top: 0, width: meta.width, height: h }).toBuffer() : f.png;
        composite.push({ input, left: f.x, top: f.y });
      }
      out.png = await sharp({ create: { width: VIEW.width, height: out.height, channels: 3, background } }).composite(composite).png({ compressionLevel: 0 }).toBuffer();
    })();
    const budget = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('site failed: took longer than 150s')), SITE_BUDGET);
    });
    await Promise.race([work, budget]);
  } catch (err) {
    out.fail = err.message.split('\n')[0];
  } finally {
    clearTimeout(timer);
    await context.close().catch(() => {});
  }
  return out;
}

// The longest run of near-flat rows, in page pixels (the picture at a quarter size).
async function bandOf(png) {
  const { data, info } = await sharp(png).resize({ width: 360 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const b = emptyBand(data, info.width, info.height);
  return { ...b, start: Math.round(b.start * (VIEW.width / info.width)) };
}

// ---------------------------------------------------------------------------

const matchesOnly = (n) => !ONLY || ONLY.includes(n.id) || ONLY.includes(getSlug(n.url));

if (TYPES) {
  const counts = {};
  for (const n of bookmarks) {
    if (!matchesOnly(n) || OWNER_SAVED.has(n.url)) continue;
    if (n.pageType && !n.typeGuessed) continue; // set by the owner
    const g = guessType({ url: n.url, tags: n.tags, ...(state[n.id]?.signals || {}) });
    counts[g.type] = (counts[g.type] || 0) + 1;
    const before = n.pageType || 'other';
    if (g.type === 'other') setFields(n, { pageType: undefined, typeGuessed: undefined });
    else setFields(n, { pageType: g.type, typeGuessed: true });
    console.log(`${before === g.type ? ' ' : '*'} ${n.id.padEnd(30)} ${before.padEnd(12)} -> ${g.type.padEnd(12)} ${g.reason}`);
  }
  save();
  console.log(`\nTypes: ${JSON.stringify(counts)}`);
  process.exit(0);
}

const todo = bookmarks.filter((n) => matchesOnly(n) && (FORCE || !n.tall)).slice(0, LIMIT);
console.log(`Free disk: ${mb(freeBytes())}. ${todo.length} to capture, ${WORKERS} at a time.`);

const result = { done: [], failed: [], banners: {}, short: [], empty: [], modes: {}, sizes: {} };
const profile = mkdtempSync(join(tmpdir(), 'trove-tall-'));
process.env.TMPDIR = profile;
const { chromium } = await import('playwright');
const browser = await chromium.launch({ args: ['--disk-cache-size=1', '--media-cache-size=1', '--disable-gpu-shader-disk-cache', '--disable-breakpad', '--disable-crash-reporter'] });
const cleanup = async () => {
  await browser.close().catch(() => {});
  rmSync(profile, { recursive: true, force: true });
};
process.on('SIGINT', async () => {
  console.log('\nInterrupted: saving what is done.');
  save();
  await cleanup();
  process.exit(130);
});

let stop = false;
async function worker(queue) {
  while (queue.length && !stop) {
    if (freeBytes() < MIN_FREE) {
      console.log(`Stopping: only ${mb(freeBytes())} free on disk.`);
      stop = true;
      break;
    }
    const node = queue.shift();
    let res = await captureTall(browser, node);
    let band = res.png ? await bandOf(res.png) : null;
    if (band?.empty) {
      console.log(`  ${node.id}: empty band ${Math.round(band.share * 100)}% at ${band.start}px, taking it again slower`);
      const again = await captureTall(browser, node, 2);
      const band2 = again.png ? await bandOf(again.png) : null;
      if (band2 && band2.share < band.share) [res, band] = [again, band2];
    }
    const st = (state[node.id] ||= {});
    if (res.signals) st.signals = res.signals;
    st.banner = res.banner;
    if (res.banner.length) result.banners[node.id] = res.banner;
    if (res.png) {
      const slug = getSlug(node.url);
      const width = TALL.width;
      const buf = await sharp(res.png).resize({ width }).webp({ quality: Math.round(TALL.quality * 100) }).toBuffer();
      const { height } = await sharp(buf).metadata();
      writeFileSync(resolve(OUT_DIR, `${slug}-tall.webp`), buf);
      setFields(node, { tall: `/previews/${slug}-tall.webp` });
      result.done.push(node.id);
      result.sizes[node.id] = buf.length;
      result.modes[res.mode] = (result.modes[res.mode] || 0) + 1;
      if (res.height < PAGE_H) result.short.push(`${node.id} (${res.height}px)`);
      if (band.empty) result.empty.push(`${node.id} (${Math.round(band.share * 100)}% from ${band.start}px)`);
      st.tall = { mode: res.mode, pageHeight: res.height, w: width, h: height, bytes: buf.length, band: Math.round(band.share * 100) };
      console.log(`✓ ${node.id}: ${res.mode}, ${res.height}px of page -> ${width}×${height}, ${kb(buf.length)}${res.banner.length ? `, banner hidden: ${res.banner.join(' ')}` : ''}`);
    } else {
      result.failed.push({ id: node.id, why: res.fail });
      st.fail = res.fail;
      console.log(`✗ ${node.id}: ${res.fail}`);
    }
    save();
  }
}

try {
  const queue = [...todo];
  await Promise.all(Array.from({ length: WORKERS }, () => worker(queue)));
} finally {
  await cleanup();
}

const sizes = Object.values(result.sizes).sort((a, b) => a - b);
const median = sizes.length ? sizes[Math.floor(sizes.length / 2)] : 0;
console.log('\n=== Tall backfill ===');
console.log(`Captured: ${result.done.length} (${Object.entries(result.modes).map(([m, c]) => `${m} ${c}`).join(', ')})`);
console.log(`Failed: ${result.failed.length}`);
for (const f of result.failed) console.log(`  ${f.id}: ${f.why}`);
console.log(`Shorter than ${PAGE_H}px: ${result.short.length} ${result.short.join(', ')}`);
console.log(`Still an empty band over 25%: ${result.empty.length} ${result.empty.join(', ')}`);
console.log(`Sizes: median ${kb(median)}, max ${kb(sizes.at(-1) || 0)}, total ${mb(sizes.reduce((a, b) => a + b, 0))}`);
console.log(`Over 200 KB: ${Object.entries(result.sizes).filter(([, b]) => b > 200 * 1024).map(([id, b]) => `${id} ${kb(b)}`).join(', ') || 'none'}`);
console.log(`Consent banners hidden: ${Object.keys(result.banners).length} ${JSON.stringify(result.banners)}`);
console.log(`Free disk now: ${mb(freeBytes())}`);
const reportPath = value('--report');
if (reportPath) writeFileSync(reportPath, JSON.stringify({ ...result, median }, null, 2));
