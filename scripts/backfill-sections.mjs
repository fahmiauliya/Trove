// One-off: gives the older bookmarks the Bookmarks v2 fields the extension writes
// for new ones.
//
// 1. Sections. For every bookmark in src/data/bookmarks.json without `sections`,
//    open the site the way the extension does (a 1440 × 900 window), wait for it to
//    load, then take two captures further down the page, at 38 % and 68 % of its
//    scrollable height. Each is 720 × 450 WebP at quality 70 (SECTION in
//    extension/lib/image.js), saved as public/previews/sections/<slug>-1.webp and
//    -2.webp (the extension's names). The bookmark's existing top picture
//    (public/previews/<slug>.webp) is kept as it is and becomes sections[0]; no new
//    top is written. A capture that comes out one flat colour (the extension's
//    isFlat: a loading screen) is taken again, up to 3 times. When the site fails,
//    is still flat, is shorter than two screens or looks the same all the way down
//    (a fixed canvas), the bookmark is left as it is and the reason logged.
// 2. Page types. A bookmark without `pageType` gets a guess from its address, tags
//    and page title (scripts/lib/guess-page-type.mjs), written with
//    `typeGuessed: true` so it can be reviewed or undone. An unsure guess writes nothing
//    (the site shows Other).
//
// Resumable: a bookmark that has sections is skipped, a typed one keeps its type, and
// the data file is written after every bookmark. The three bookmarks the owner saved
// with the extension on 2026-12-07 are never touched.
//
//   npm run backfill                         everything still missing
//   npm run backfill -- --limit 5            at most 5 bookmarks this run
//   npm run backfill -- --only gsap,hex      only these ids (or slugs)
//   npm run backfill -- --types-only         page types only, no browser
//   npm run backfill -- --dry-run            say what would happen, write nothing
//
// Disk: captures go straight to WebP from memory, Chromium runs with a 1-byte disk
// cache and a temp profile in a folder this script deletes at the end, and the run
// stops cleanly (saving what is done) when the disk has less than 60 MB free.
//
// Needs Chromium once: npx playwright install chromium

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statfsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { BOOKMARKS_PATH, getSlug, sectionSrc, SECTION_DIR, PREVIEW_DIR } from '../extension/lib/core.js';
import { captureSettled, coverCrop, hasRoomForSections, isFlat, nearlySame, SECTION, SECTION_AT, sectionScroll, signature } from '../extension/lib/image.js';
import { guessType } from './lib/guess-page-type.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = resolve(ROOT, BOOKMARKS_PATH);
const OUT_DIR = resolve(ROOT, SECTION_DIR);
const TOP_DIR = resolve(ROOT, PREVIEW_DIR);

// Saved by the owner with the extension today: they already have their captures.
const PROTECTED = new Set(['https://linear.app', 'https://otakudesu.blog', 'https://immersive-g.com']);

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const value = (name) => {
  const i = argv.findIndex((a) => a === name || a.startsWith(`${name}=`));
  if (i < 0) return null;
  return argv[i].includes('=') ? argv[i].split('=').slice(1).join('=') : argv[i + 1] ?? null;
};
const LIMIT = value('--limit') ? Number(value('--limit')) : Infinity;
const ONLY = value('--only') ? value('--only').split(',').map((s) => s.trim()).filter(Boolean) : null;
const DRY = flag('--dry-run');
const TYPES_ONLY = flag('--types-only');
const MIN_FREE = 60 * 1024 * 1024;

const VIEWPORT = { width: 1440, height: 900 };
const SITE_TIMEOUT = 30_000;
const SITE_BUDGET = 90_000;
const SETTLE = 700; // after a scroll, as in the extension: lazy images and scroll animations
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36';
const AD_HOSTS = /doubleclick|googlesyndication|adsystem|adservice|googleads|adnxs|taboola|outbrain|carbonads|buysellads|ethicalads|pagead|criteo|rubiconproject|pubmatic|openx|adroll|media\.net/i;
const CHALLENGE = /just a moment|security verification|not a bot|checking your browser|verifying you are human/i;

const freeBytes = () => {
  const s = statfsSync('/');
  return s.bavail * s.bsize;
};
const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;

// The tree and every bookmark in it (the objects themselves, so edits land in the tree).
const tree = JSON.parse(readFileSync(DATA, 'utf8'));
const bookmarks = [];
(function walk(nodes) {
  for (const n of nodes) {
    if (n.type === 'folder') walk(n.children || []);
    else if (n.type === 'bookmark' && n.url) bookmarks.push(n);
  }
})(tree);

const save = () => {
  if (!DRY) writeFileSync(DATA, `${JSON.stringify(tree, null, 2)}\n`);
};

// The key order the extension's planUpdate uses, with typeGuessed after pageType.
const ORDER = ['type', 'id', 'name', 'url', 'tags', 'thumbnail', 'image', 'pageType', 'typeGuessed', 'sections', 'added'];
function setFields(node, fields) {
  const next = { ...node, ...fields };
  const keys = [...ORDER.filter((k) => k in next), ...Object.keys(next).filter((k) => !ORDER.includes(k))];
  for (const k of Object.keys(node)) delete node[k];
  for (const k of keys) node[k] = next[k];
}

// A 1440 × 900 screenshot as the extension's section image: cover-cropped to 16:10,
// scaled to 720 × 450, with its flat flag and grey signature. Nothing touches disk.
async function toSection(png) {
  const meta = await sharp(png).metadata();
  const { sx, sy, sw, sh } = coverCrop(meta.width, meta.height, SECTION.width, SECTION.height);
  const scaled = await sharp(png)
    .extract({ left: sx, top: sy, width: sw, height: sh })
    .resize(SECTION.width, SECTION.height, { kernel: 'lanczos3' })
    .removeAlpha()
    .toBuffer();
  const rgba = await sharp(scaled).ensureAlpha().raw().toBuffer();
  const small = await sharp(scaled).resize(32, 20, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
  return {
    flat: isFlat(rgba),
    sig: signature(small),
    webp: () => sharp(scaled).webp({ quality: Math.round(SECTION.quality * 100) }).toBuffer(),
  };
}

const shoot = async (page) => toSection(await page.screenshot({ type: 'png', fullPage: false }));

async function captureOne(browser, node) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    locale: 'en-US',
    userAgent: USER_AGENT,
    serviceWorkers: 'block',
  });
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
      await page.waitForTimeout(1500);
      for (let i = 0; i < 6; i += 1) {
        const text = await page.evaluate(() => `${document.title} ${document.body?.innerText.slice(0, 400) || ''}`).catch(() => '');
        if (!CHALLENGE.test(text)) break;
        if (i === 5) throw new Error('blocked by a bot check');
        await page.waitForTimeout(2500);
      }
      const title = await page.title().catch(() => '');

      // The top, only to wait out a loading screen and to compare the sections with.
      const top = await captureSettled(() => shoot(page));
      if (top.flat) return { title, fail: 'still a flat colour after 3 tries (loading screen)' };

      const dims = await page.evaluate(() => ({ H: document.documentElement.scrollHeight, h: window.innerHeight }));
      if (!hasRoomForSections(dims.H, dims.h)) return { title, fail: `page shorter than two screens (${dims.H}px)` };

      const shots = [];
      for (const at of SECTION_AT) {
        const res = await captureSettled(async () => {
          await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), sectionScroll(at, dims.H, dims.h));
          await page.waitForTimeout(SETTLE);
          return shoot(page);
        });
        if (res.flat) return { title, fail: `section at ${Math.round(at * 100)} % still a flat colour after 3 tries` };
        const before = [top.shot, ...shots];
        if (before.some((b) => nearlySame(res.shot.sig, b.sig))) return { title, fail: 'sections look the same as the top (fixed canvas or no scroll)' };
        shots.push(res.shot);
      }
      return { title, shots };
    })();
    let timer;
    const budget = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('site failed: took longer than 90s')), SITE_BUDGET);
    });
    try {
      return await Promise.race([work, budget]);
    } finally {
      clearTimeout(timer);
    }
  } finally {
    await context.close().catch(() => {});
  }
}

// ---------------------------------------------------------------------------

const matchesOnly = (n) => !ONLY || ONLY.includes(n.id) || ONLY.includes(getSlug(n.url));
const result = { filled: [], failed: [], skipped: [], types: {}, typesKept: 0, bytes: 0, stoppedForDisk: false };

const todo = [];
for (const n of bookmarks) {
  if (!matchesOnly(n)) continue;
  if (PROTECTED.has(n.url)) {
    result.skipped.push({ id: n.id, why: 'saved by the owner today (has its own captures)' });
    continue;
  }
  if (Array.isArray(n.sections) && n.sections.length) {
    result.skipped.push({ id: n.id, why: 'already has sections' });
    if (!n.pageType) todo.push({ node: n, capture: false });
    continue;
  }
  todo.push({ node: n, capture: !TYPES_ONLY });
}

function applyType(node, title) {
  if (node.pageType) {
    result.typesKept += 1;
    return;
  }
  const g = guessType({ url: node.url, tags: node.tags, title });
  result.types[g.type] = (result.types[g.type] || 0) + 1;
  if (g.type !== 'other') setFields(node, { pageType: g.type, typeGuessed: true });
  console.log(`  type: ${g.type === 'other' ? 'left untyped (Other)' : g.type} — ${g.reason}`);
}

console.log(`Free disk: ${mb(freeBytes())}. ${todo.filter((t) => t.capture).length} to capture, ${result.skipped.length} skipped.${DRY ? ' (dry run)' : ''}`);

let browser = null;
let profile = null;
const cleanup = async () => {
  if (browser) await browser.close().catch(() => {});
  browser = null;
  if (profile) rmSync(profile, { recursive: true, force: true });
  profile = null;
};
process.on('SIGINT', async () => {
  console.log('\nInterrupted: saving what is done.');
  save();
  await cleanup();
  process.exit(130);
});

if (todo.some((t) => t.capture) && !DRY) {
  // Chromium's own temp profile goes into a folder of ours, deleted at the end.
  profile = mkdtempSync(join(tmpdir(), 'trove-backfill-'));
  process.env.TMPDIR = profile;
  const { chromium } = await import('playwright');
  browser = await chromium.launch({
    args: ['--disk-cache-size=1', '--media-cache-size=1', '--disable-gpu-shader-disk-cache', '--disable-breakpad', '--disable-crash-reporter'],
  });
  mkdirSync(OUT_DIR, { recursive: true });
}

let captured = 0;
try {
  for (const { node, capture } of todo) {
    if (!capture) {
      console.log(`– ${node.name}`);
      applyType(node, '');
      save();
      continue;
    }
    if (captured >= LIMIT) break;
    const free = freeBytes();
    if (free < MIN_FREE) {
      console.log(`Stopping: only ${mb(free)} free on disk.`);
      result.stoppedForDisk = true;
      break;
    }
    captured += 1;
    const slug = getSlug(node.url);
    const topFile = resolve(TOP_DIR, `${slug}.webp`);
    console.log(`• ${node.name} (${node.url}) [free ${mb(free)}]`);
    if (DRY) {
      applyType(node, '');
      continue;
    }
    if (!existsSync(topFile)) {
      result.failed.push({ id: node.id, why: 'no top picture in public/previews' });
      console.log('  ✗ no top picture in public/previews');
      applyType(node, '');
      save();
      continue;
    }
    let res;
    try {
      res = await captureOne(browser, node);
    } catch (err) {
      res = { fail: err.message.split('\n')[0] };
    }
    if (res.shots) {
      const topMeta = await sharp(topFile).metadata();
      const sections = [{ src: `/previews/${slug}.webp`, at: 0, w: topMeta.width, h: topMeta.height }];
      for (let k = 0; k < res.shots.length; k += 1) {
        const buf = await res.shots[k].webp();
        writeFileSync(resolve(OUT_DIR, `${slug}-${k + 1}.webp`), buf);
        result.bytes += buf.length;
        sections.push({ src: sectionSrc(node.url, k + 1), at: SECTION_AT[k], w: SECTION.width, h: SECTION.height });
      }
      setFields(node, { sections });
      result.filled.push(node.id);
      console.log(`  ✓ sections at ${SECTION_AT.map((a) => `${a * 100} %`).join(' and ')}`);
    } else {
      result.failed.push({ id: node.id, why: res.fail });
      console.log(`  ✗ ${res.fail}`);
    }
    applyType(node, res.title || '');
    save();
  }
} finally {
  await cleanup();
}

const groups = {};
for (const f of result.failed) {
  const key = f.why.replace(/\(\d+px\)/, '').replace(/at \d+ %/, '').replace(/: .*/, '').trim();
  (groups[key] ||= []).push(f.id);
}
console.log('\n=== Backfill ===');
console.log(`Filled: ${result.filled.length}`);
console.log(`Failed: ${result.failed.length}`);
for (const [why, ids] of Object.entries(groups)) console.log(`  ${why} (${ids.length}): ${ids.join(', ')}`);
for (const f of result.failed) console.log(`    ${f.id}: ${f.why}`);
console.log(`Skipped: ${result.skipped.length}`);
for (const s of result.skipped) console.log(`  ${s.id}: ${s.why}`);
console.log(`Types guessed: ${JSON.stringify(result.types)} (kept existing: ${result.typesKept})`);
console.log(`New images: ${mb(result.bytes)} (${result.bytes} bytes)`);
if (result.stoppedForDisk) console.log('Stopped early for disk space: run again to continue.');
console.log(`Free disk now: ${mb(freeBytes())}`);
const reportPath = value('--report');
if (reportPath) writeFileSync(reportPath, JSON.stringify({ ...result, groups }, null, 2));
