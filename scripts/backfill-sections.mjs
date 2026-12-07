// One-off: gives the older bookmarks the Bookmarks v2 fields the extension writes
// for new ones.
//
// 1. Sections. For every bookmark in src/data/bookmarks.json without `sections`,
//    open the site the way the extension does (a 1440 × 900 window), wait for it to
//    load, then take two captures further down the page, at 38 % and 68 % of its
//    scrollable height. Each is 720 × 450 WebP at quality 70 (SECTION in
//    extension/lib/image.js), saved as public/previews/sections/<slug>-1.webp and
//    -2.webp (the extension's names). The bookmark's top picture
//    (public/previews/<slug>.webp) is kept and becomes sections[0].
//    - A page that keeps the window still and scrolls its own container is scrolled
//      through that container (findScroller in extension/lib/page.js).
//    - Cookie and consent banners are hidden with CSS before every capture, never
//      clicked (hideConsent in extension/lib/page.js).
//    - A capture that comes out one flat colour (the extension's isFlat: a loading
//      screen) is taken again, up to 3 times; a top that is still flat gets one more
//      chance after 15 s and once a canvas or some text is on the page.
//    - When the site fails, is still flat, is shorter than two screens or looks the
//      same all the way down (a fixed canvas), the bookmark is left as it is and the
//      reason logged.
// 2. Banners (--recheck-banners). Every bookmark is opened, also those that have
//    sections. When a consent banner shows on the page, the top picture is taken again
//    (480 × 300, as the extension's PREVIEW) and so are the sections. --retake id,…
//    does the same for bookmarks picked by eye.
// 3. Page types (--types). A bookmark without `pageType`, or with a guessed one, gets
//    a guess from its address, tags and the page itself (title, description, nav
//    links; scripts/lib/guess-page-type.mjs), written with `typeGuessed: true` so it
//    can be reviewed or undone. An unsure guess writes nothing (the site shows Other).
//    The page details come from the state file, so run the captures first.
//
// Resumable: each bookmark opened is recorded in the state file (--state, default in
// the temp folder) with what it found, and skipped on the next run; the data file is
// written after every bookmark.
//
//   npm run backfill                              sections still missing
//   npm run backfill -- --recheck-banners         and look for banners everywhere
//   npm run backfill -- --retake gilion,hex       take these again (top and sections)
//   npm run backfill -- --types                   page types from the saved page details
//   npm run backfill -- --limit 5 --only gsap,hex at most 5 bookmarks / only these ids
//   npm run backfill -- --dry-run                 say what would happen, write nothing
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
import { captureSettled, coverCrop, hasRoomForSections, isFlat, nearlySame, PREVIEW, SECTION, SECTION_AT, sectionScroll, signature } from '../extension/lib/image.js';
import { findScroller, hideConsent, scrollPage } from '../extension/lib/page.js';
import { guessType } from './lib/guess-page-type.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = resolve(ROOT, BOOKMARKS_PATH);
const OUT_DIR = resolve(ROOT, SECTION_DIR);
const TOP_DIR = resolve(ROOT, PREVIEW_DIR);

// Saved by the owner with the extension on 2026-12-07: their page types are theirs to set.
const OWNER_SAVED = new Set(['https://linear.app', 'https://otakudesu.blog', 'https://immersive-g.com']);

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const value = (name) => {
  const i = argv.findIndex((a) => a === name || a.startsWith(`${name}=`));
  if (i < 0) return null;
  return argv[i].includes('=') ? argv[i].split('=').slice(1).join('=') : argv[i + 1] ?? null;
};
const list = (name) => (value(name) ? value(name).split(',').map((s) => s.trim()).filter(Boolean) : null);
const LIMIT = value('--limit') ? Number(value('--limit')) : Infinity;
const ONLY = list('--only');
const RETAKE = new Set(list('--retake') || []);
const RECHECK = flag('--recheck-banners');
const TYPES = flag('--types');
const DRY = flag('--dry-run');
const STATE = resolve(value('--state') || join(tmpdir(), 'trove-backfill-state.json'));
const MIN_FREE = 60 * 1024 * 1024;

const VIEWPORT = { width: 1440, height: 900 };
const SITE_TIMEOUT = 30_000;
const SITE_BUDGET = 120_000;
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

const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {};
const save = () => {
  if (DRY) return;
  writeFileSync(DATA, `${JSON.stringify(tree, null, 2)}\n`);
  writeFileSync(STATE, JSON.stringify(state, null, 1));
};

// The key order the extension's planUpdate uses, with typeGuessed after pageType.
const ORDER = ['type', 'id', 'name', 'url', 'tags', 'thumbnail', 'image', 'pageType', 'typeGuessed', 'sections', 'added'];
function setFields(node, fields) {
  const next = { ...node, ...fields };
  for (const [k, v] of Object.entries(fields)) if (v === undefined) delete next[k];
  const keys = [...ORDER.filter((k) => k in next), ...Object.keys(next).filter((k) => !ORDER.includes(k))];
  for (const k of Object.keys(node)) delete node[k];
  for (const k of keys) node[k] = next[k];
}

// A 1440 × 900 screenshot as the extension's capture: cover-cropped to 16:10 and
// scaled (720 × 450 for a section, 480 × 300 for the top preview), with its flat flag
// and grey signature. Nothing touches disk.
async function toShot(png) {
  const meta = await sharp(png).metadata();
  const crop = (o) => coverCrop(meta.width, meta.height, o.width, o.height);
  const scaled = async (o) => {
    const { sx, sy, sw, sh } = crop(o);
    return sharp(png).extract({ left: sx, top: sy, width: sw, height: sh }).resize(o.width, o.height, { kernel: 'lanczos3' }).removeAlpha().toBuffer();
  };
  const sec = await scaled(SECTION);
  const rgba = await sharp(sec).ensureAlpha().raw().toBuffer();
  const small = await sharp(sec).resize(32, 20, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
  return {
    flat: isFlat(rgba),
    sig: signature(small),
    webp: () => sharp(sec).webp({ quality: Math.round(SECTION.quality * 100) }).toBuffer(),
    previewWebp: async () => sharp(await scaled(PREVIEW)).webp({ quality: Math.round(PREVIEW.quality * 100) }).toBuffer(),
  };
}

// Hide any banner that has come in, then take the shot.
const shoot = async (page) => {
  await page.evaluate(hideConsent).catch(() => {});
  return toShot(await page.screenshot({ type: 'png', fullPage: false }));
};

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

async function captureOne(browser, node, { sections, top }) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    locale: 'en-US',
    userAgent: USER_AGENT,
    serviceWorkers: 'block',
  });
  const out = { signals: null, banner: [], topWebp: null, shots: null, fail: null, scroller: null };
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
      await page.waitForTimeout(2000); // consent tools often come in a moment after load
      for (let i = 0; i < 6; i += 1) {
        const text = await page.evaluate(() => `${document.title} ${document.body?.innerText.slice(0, 400) || ''}`).catch(() => '');
        if (!CHALLENGE.test(text)) break;
        if (i === 5) throw new Error('blocked by a bot check');
        await page.waitForTimeout(2500);
      }
      out.signals = await page.evaluate(readSignals).catch(() => null);
      const hidden = await page.evaluate(hideConsent).catch(() => ({ hidden: 0, found: [] }));
      out.banner = hidden.found;
      const retakeTop = top || out.banner.length > 0;
      if (!sections && !retakeTop) return;

      let first = await captureSettled(() => shoot(page));
      if (first.flat) {
        // One more chance for a slow page: 15 s, and a canvas or some text on it.
        await page.waitForTimeout(15_000);
        await page.waitForFunction(() => document.querySelector('canvas') || (document.body?.innerText || '').trim().length > 80, null, { timeout: 15_000 }).catch(() => {});
        first = await captureSettled(() => shoot(page));
      }
      if (first.flat) {
        out.fail = 'still a flat colour after 3 tries and a 15 s wait (loading screen)';
        return;
      }
      if (retakeTop) out.topWebp = await first.shot.previewWebp();
      if (!sections && !retakeTop) return;

      const dims = await page.evaluate(findScroller);
      out.scroller = dims.inner ? 'container' : 'window';
      if (!hasRoomForSections(dims.H, dims.h)) {
        out.fail = `page shorter than two screens (${dims.H}px)`;
        return;
      }
      const shots = [];
      for (const at of SECTION_AT) {
        const res = await captureSettled(async () => {
          await page.evaluate(scrollPage, sectionScroll(at, dims.H, dims.h));
          await page.waitForTimeout(SETTLE);
          return shoot(page);
        });
        if (res.flat) {
          out.fail = `section at ${Math.round(at * 100)} % still a flat colour after 3 tries`;
          return;
        }
        if ([first.shot, ...shots].some((b) => nearlySame(res.shot.sig, b.sig))) {
          out.fail = 'sections look the same as the top (fixed canvas or no scroll)';
          return;
        }
        shots.push(res.shot);
      }
      out.shots = shots;
    })();
    let timer;
    const budget = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('site failed: took longer than 120s')), SITE_BUDGET);
    });
    try {
      await Promise.race([work, budget]);
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    out.fail = err.message.split('\n')[0];
  } finally {
    await context.close().catch(() => {});
  }
  return out;
}

// ---------------------------------------------------------------------------

const matchesOnly = (n) => !ONLY || ONLY.includes(n.id) || ONLY.includes(getSlug(n.url));
const result = { filled: [], failed: [], topsRetaken: [], banners: {}, types: {}, bytes: 0, stoppedForDisk: false, checked: 0 };

// Page types only: from the details saved while capturing.
if (TYPES) {
  for (const n of bookmarks) {
    if (!matchesOnly(n) || OWNER_SAVED.has(n.url)) continue;
    if (n.pageType && !n.typeGuessed) continue; // set by the owner
    const g = guessType({ url: n.url, tags: n.tags, ...(state[n.id]?.signals || {}) });
    result.types[g.type] = (result.types[g.type] || 0) + 1;
    const before = n.pageType || 'other';
    if (g.type === 'other') setFields(n, { pageType: undefined, typeGuessed: undefined });
    else setFields(n, { pageType: g.type, typeGuessed: true });
    console.log(`${before === g.type ? ' ' : '*'} ${n.id.padEnd(30)} ${before.padEnd(12)} -> ${g.type.padEnd(12)} ${g.reason}`);
  }
  save();
  console.log(`\nTypes: ${JSON.stringify(result.types)}`);
  process.exit(0);
}

const todo = [];
for (const n of bookmarks) {
  if (!matchesOnly(n)) continue;
  const sections = !(Array.isArray(n.sections) && n.sections.length);
  const top = RETAKE.has(n.id);
  const check = RECHECK && !state[n.id]?.bannerChecked;
  if (!sections && !top && !check) continue;
  if (sections && !top && !check && state[n.id]?.tried === 2) continue; // tried in this pass already
  todo.push({ node: n, sections: sections || top, top });
}

console.log(`Free disk: ${mb(freeBytes())}. ${todo.length} to open.${DRY ? ' (dry run)' : ''}`);
if (DRY) {
  for (const t of todo) console.log(`• ${t.node.id}${t.sections ? ' sections' : ''}${t.top ? ' top' : ''}`);
  process.exit(0);
}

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

if (todo.length) {
  // Chromium's own temp profile goes into a folder of ours, deleted at the end.
  profile = mkdtempSync(join(tmpdir(), 'trove-backfill-'));
  process.env.TMPDIR = profile;
  const { chromium } = await import('playwright');
  browser = await chromium.launch({
    args: ['--disk-cache-size=1', '--media-cache-size=1', '--disable-gpu-shader-disk-cache', '--disable-breakpad', '--disable-crash-reporter'],
  });
  mkdirSync(OUT_DIR, { recursive: true });
}

try {
  for (const { node, sections, top } of todo) {
    if (result.checked >= LIMIT) break;
    const free = freeBytes();
    if (free < MIN_FREE) {
      console.log(`Stopping: only ${mb(free)} free on disk.`);
      result.stoppedForDisk = true;
      break;
    }
    result.checked += 1;
    const slug = getSlug(node.url);
    const topFile = resolve(TOP_DIR, `${slug}.webp`);
    console.log(`• ${node.name} (${node.url}) [free ${mb(free)}]`);
    const res = await captureOne(browser, node, { sections, top });
    const st = (state[node.id] ||= {});
    if (res.signals) st.signals = res.signals;
    if (RECHECK && !res.fail?.startsWith('site failed')) st.bannerChecked = true;
    st.banner = res.banner;
    if (res.banner.length) {
      result.banners[node.id] = res.banner;
      console.log(`  banner: ${res.banner.join(', ')}`);
    }

    let topMeta = existsSync(topFile) ? await sharp(topFile).metadata() : null;
    if (res.topWebp) {
      writeFileSync(topFile, res.topWebp);
      result.bytes += res.topWebp.length;
      result.topsRetaken.push(node.id);
      topMeta = { width: PREVIEW.width, height: PREVIEW.height };
      if (node.sections?.[0]) setFields(node, { sections: [{ ...node.sections[0], w: topMeta.width, h: topMeta.height }, ...node.sections.slice(1)] });
      console.log('  ✓ top taken again');
    }
    if (res.shots) {
      const entries = [{ src: `/previews/${slug}.webp`, at: 0, w: topMeta.width, h: topMeta.height }];
      for (let k = 0; k < res.shots.length; k += 1) {
        const buf = await res.shots[k].webp();
        writeFileSync(resolve(OUT_DIR, `${slug}-${k + 1}.webp`), buf);
        result.bytes += buf.length;
        entries.push({ src: sectionSrc(node.url, k + 1), at: SECTION_AT[k], w: SECTION.width, h: SECTION.height });
      }
      setFields(node, { sections: entries });
      result.filled.push(node.id);
      st.tried = 2;
      console.log(`  ✓ sections at 38 % and 68 % (${res.scroller})`);
    } else if (res.fail) {
      result.failed.push({ id: node.id, why: res.fail });
      st.tried = 2;
      st.fail = res.fail;
      console.log(`  ✗ ${res.fail}`);
    }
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
console.log(`Opened: ${result.checked}`);
console.log(`Sections filled: ${result.filled.length} ${result.filled.join(', ')}`);
console.log(`Failed: ${result.failed.length}`);
for (const [why, ids] of Object.entries(groups)) console.log(`  ${why} (${ids.length}): ${ids.join(', ')}`);
for (const f of result.failed) console.log(`    ${f.id}: ${f.why}`);
console.log(`Banners found: ${Object.keys(result.banners).length} ${JSON.stringify(result.banners)}`);
console.log(`Tops taken again: ${result.topsRetaken.length} ${result.topsRetaken.join(', ')}`);
console.log(`New or replaced images: ${mb(result.bytes)} (${result.bytes} bytes)`);
if (result.stoppedForDisk) console.log('Stopped early for disk space: run again to continue.');
console.log(`Free disk now: ${mb(freeBytes())}`);
const reportPath = value('--report');
if (reportPath) writeFileSync(reportPath, JSON.stringify({ ...result, groups }, null, 2));
