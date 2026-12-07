// One-off: one tall, continuous picture of the top of every bookmarked page, for the
// tall Bookmarks cards.
//
// For each bookmark in src/data/bookmarks.json without `tall`:
//   1. Open it in a 1440 × 900 window (the window stays that size, so sections sized
//      to 100vh keep their height) and wait for it to load.
//   2. Hide cookie and consent banners with CSS (hideConsent in extension/lib/page.js;
//      nothing is clicked) and the scrollbars.
//   3. Check the first screen is not one flat colour (a loading screen): up to 3 tries,
//      then once more after 15 s and a canvas or some text on the page.
//   4. Scroll down through the capture height and back, waiting for the images and the
//      animations there (wakePage), then take the page 900 px at a time, as the
//      extension does: scrolling the window, the page's own container (findScroller),
//      or for a scroll-jacking page (Lenis, Locomotive and similar, which only move on
//      wheel events) sending wheel events. Each frame waits until two shots 350 ms
//      apart look the same (nothing still moving). Every fixed or sticky element is
//      hidden after the first frame (hideFixed), so headers and banners appear once.
//      A page that does not scroll at all is taken in a 1440 × 2160 window instead, so
//      an app screen fills the picture.
//   5. Cut out empty bands (trimPlan in extension/lib/image.js): below the first screen,
//      runs of one flat colour over 450 px lose all but 60 px, and more frames are
//      taken so the page under them fills the 2160 px. Entries get `trimmed: true`.
//   6. Check the frame joins (scripts/lib/seams.mjs): something that stays put in the
//      window while the page scrolls (a "Menu" label that is not position: fixed) is
//      hidden after the first frame and the page taken again; a block that repeats
//      across a join gets the other scroll method (window or wheel). The take with the
//      fewest faults is kept; pages still at fault are listed.
//   7. Look for an empty band left (emptyBand, over 25% of the picture): take it once
//      more at half the pace, keep the better one, and list the pages still empty.
//   8. Save it as public/previews/<slug>-tall.webp, 960 px wide and at most 1440 tall
//      (TALL in extension/lib/image.js, WebP quality 75), and write `tall`, `trimmed`
//      and `edge` (the median colour of its last 8 rows, for cards taller than their
//      picture) into the entry. The top preview stays.
//
// --edges writes `edge` for every bookmark from its tall picture, or from its top
// preview when it has none.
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
//   npm run backfill -- --edges               bottom edge colours only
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
import { applyTrim, captureSettled, edgeColour, emptyBand, flatRows, isFlat, nearlySame, signature, TALL, tallPageHeight, trimPlanAt } from '../extension/lib/image.js';
import { findScroller, hideConsent, hideFixed, hideScrollbars, scrollerBox, scrollPage, wakePage } from '../extension/lib/page.js';
import { guessType } from './lib/guess-page-type.mjs';
import { bestJoin, JUMP, repeatAtJoin, stuckTiles, toGrey } from './lib/seams.mjs';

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
const EDGES = flag('--edges');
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

// The extension's key order (ENTRY_KEYS in extension/lib/core.js).
const ORDER = ['type', 'id', 'name', 'url', 'tags', 'thumbnail', 'image', 'tall', 'trimmed', 'edge', 'pageType', 'typeGuessed', 'sections', 'added'];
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
const SCALE = TALL.width / VIEW.width;
// Frames move two thirds of a screen: the last third overlaps the next frame, and the
// join is placed where both agree (joinRows).
const STEP = Math.round(VIEW.height * 2 / 3); // picture px per CSS px
const MAX_SOURCE = 3 * PAGE_H; // at most this much page fills a picture after cuts
const Q = 4; // the seam check works at a quarter of the CSS px

const sigOf = async (png) => signature(await sharp(png).resize(32, 20, { fit: 'fill' }).ensureAlpha().raw().toBuffer());

// A screenshot once the page is still: two shots 350 ms apart that look the same
// (a scroll-driven animation or split-text reveal caught halfway doubles the text).
async function stillShot(page, opts = {}) {
  let png = await page.screenshot({ type: 'png', timeout: 60_000, ...opts });
  let sig = await sigOf(png);
  for (let i = 0; i < 5; i += 1) {
    await page.waitForTimeout(350);
    const next = await page.screenshot({ type: 'png', timeout: 60_000, ...opts });
    const sig2 = await sigOf(next);
    png = next;
    if (nearlySame(sig, sig2, 0.6)) break;
    sig = sig2;
  }
  return png;
}

// After the first frame: hides what sits at these window points (found by the seam
// check as staying put while the page scrolls), like hideFixed does for fixed elements.
const hideAt = (points) => {
  const area = window.innerWidth * window.innerHeight;
  let n = 0;
  for (const { x, y } of points) {
    const el = document.elementsFromPoint(x, y).find((e) => {
      if (e === document.documentElement || e === document.body || e.hasAttribute('data-trove-fixed')) return false;
      const r = e.getBoundingClientRect();
      return r.width * r.height < area * 0.35;
    });
    if (!el) continue;
    el.setAttribute('data-trove-fixed', el.style.getPropertyValue('visibility') || '');
    el.style.setProperty('visibility', 'hidden', 'important');
    n += 1;
  }
  return n;
};

// Opens the page and gets it ready: loaded, past any bot check, banners and scrollbars
// hidden, not a loading screen. Returns { context, page, signals, banner } or throws.
async function openPage(browser, node, pace) {
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1, locale: 'en-US', userAgent: USER_AGENT, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(SITE_TIMEOUT);
  await page.route(/.*/, (route) => (AD_HOSTS.test(route.request().url()) ? route.abort() : route.continue()));
  try {
    await page.goto(node.url, { waitUntil: 'load', timeout: SITE_TIMEOUT });
  } catch (err) {
    await context.close().catch(() => {});
    throw new Error(`site failed: ${/timeout/i.test(err.message) ? 'did not load in 30s' : err.message.split('\n')[0].replace(/^page\.goto: /, '')}`);
  }
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(2500 * pace); // consent tools often come in a moment after load
  for (let i = 0; i < 6; i += 1) {
    const text = await page.evaluate(() => `${document.title} ${document.body?.innerText.slice(0, 400) || ''}`).catch(() => '');
    if (!CHALLENGE.test(text)) break;
    if (i === 5) throw Object.assign(new Error('blocked by a bot check'), { context });
    await page.waitForTimeout(2500);
  }
  const signals = await page.evaluate(readSignals).catch(() => null);
  const banner = (await page.evaluate(hideConsent).catch(() => ({ found: [] }))).found;
  await page.evaluate(hideScrollbars).catch(() => {});
  // A loading screen: wait it out before anything else.
  let first = await captureSettled(() => screen(page));
  if (first.flat) {
    await page.waitForTimeout(15_000);
    await page.waitForFunction(() => document.querySelector('canvas') || (document.body?.innerText || '').trim().length > 80, null, { timeout: 15_000 }).catch(() => {});
    first = await captureSettled(() => screen(page));
  }
  if (first.flat) throw Object.assign(new Error('still a flat colour after 3 tries and a 15 s wait (loading screen)'), { context, signals, banner });
  return { context, page, signals, banner };
}

// How the page is taken one frame at a time. `method`: 'auto' (decide), 'window' or
// 'wheel'. Returns { mode, box, background, shoot(k) → frame | null } where a frame is
// { x, y, h, png, sig } in CSS px of page, and null means the page ends there.
async function frameSource(page, method, pace, hide) {
  const dims = await page.evaluate(findScroller);
  let mode = method;
  if (method === 'auto') {
    if (dims.inner) mode = 'container';
    else if (dims.H > dims.h + 4) mode = 'window';
    else mode = (await wheelMoves(page)) ? 'wheel' : 'tall window';
  }
  if (mode === 'window' && dims.inner) mode = 'container';
  let background = { r: 255, g: 255, b: 255, alpha: 1 };
  // Before every frame after the first: hide what is fixed or sticky now (shown once
  // already), including sections pinned only further down.
  const atTop = async (k) => {
    if (k < 1) return;
    await page.evaluate(hideFixed);
    if (k === 1 && hide?.length) await page.evaluate(hideAt, hide);
  };

  if (mode === 'tall window') {
    // A page that does not scroll (an app screen): one shot in a window as tall as the
    // picture, so it fills it.
    await page.setViewportSize({ width: VIEW.width, height: PAGE_H });
    await page.waitForTimeout(1500 * pace);
    await page.evaluate(hideConsent).catch(() => {});
    return {
      mode,
      box: null,
      background,
      shoot: async (k) => (k ? null : { x: 0, y: 0, h: PAGE_H, png: await stillShot(page) }),
    };
  }

  if (mode === 'wheel') {
    // At the right edge: a cursor-following label stays out of the picture.
    await page.mouse.move(VIEW.width - 2, VIEW.height / 2);
    let last = null;
    return {
      mode,
      box: null,
      background,
      shoot: async (k) => {
        await atTop(k);
        if (k > 0) {
          await page.mouse.wheel(0, STEP);
          await page.waitForTimeout(1200 * pace); // smooth scrolling settles
        }
        await page.evaluate(hideConsent).catch(() => {});
        const png = await stillShot(page);
        const sig = await sigOf(png);
        if (last && nearlySame(sig, last)) return null; // the end of the page
        last = sig;
        return { x: 0, y: k * STEP, h: VIEW.height, png, sig };
      },
    };
  }

  // The window or a container: wake the page first, then scroll one screen at a time.
  await wake(page, Math.min(dims.H, MAX_SOURCE), pace);
  await page.evaluate(hideConsent).catch(() => {});
  await page.waitForTimeout(600 * pace);
  const box = mode === 'container' ? await page.evaluate(scrollerBox) : { x: 0, y: 0, w: VIEW.width, h: VIEW.height };
  const H = mode === 'container' ? dims.H : await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0));
  const maxScroll = Math.max(0, H - box.h);
  let lastAt = -1;
  return {
    mode,
    box,
    background,
    setBackground: (b) => (background = b),
    shoot: async (k) => {
      const y = Math.min(k * Math.round(box.h * 2 / 3), maxScroll);
      if (k > 0 && y <= lastAt) return null;
      await atTop(k);
      await page.evaluate(scrollPage, y);
      await page.waitForTimeout(500 * pace);
      await page.evaluate(hideConsent).catch(() => {});
      const at = await page.evaluate(() => {
        const el = document.querySelector('[data-trove-scroller]');
        return el ? el.scrollTop : window.scrollY;
      });
      if (k > 0 && at <= lastAt) return null; // it did not move: the end
      lastAt = at;
      if (k === 0) {
        const png = await stillShot(page);
        if (mode === 'container') {
          // What is around a container, for the rows below the first screen.
          const { data } = await sharp(png).extract({ left: 2, top: VIEW.height - 3, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
          background = { r: data[0], g: data[1], b: data[2], alpha: 1 };
        }
        return { x: 0, y: at, h: VIEW.height, png };
      }
      const png = await stillShot(page, { clip: { x: box.x, y: box.y, width: box.w, height: box.h } });
      return { x: box.x, y: box.y + at, h: box.h, png };
    },
  };
}

// The frames stitched (a raw RGBA source, 1440 wide and `height` tall), then cut
// (trimPlan) into the picture: { rgba, h, cuts, source }.
// Where each frame takes over from the one before, in page rows: the row of their
// overlap where both agree best (bestJoin), with how much they differ there.
async function joinRows(frames) {
  const joins = [{ at: frames[0]?.y || 0, diff: 0 }];
  const grey = async (f, left, top, width, height) => {
    const { data, info } = await sharp(f.png).extract({ left, top, width, height }).resize({ width: Math.max(1, Math.round(width / 8)), height, fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
    return { g: toGrey(data, info.width, info.height, info.channels), w: info.width };
  };
  for (let k = 1; k < frames.length; k += 1) {
    const a = frames[k - 1];
    const b = frames[k];
    const [ma, mb] = [await sharp(a.png).metadata(), await sharp(b.png).metadata()];
    const lo = Math.max(b.y, joins[k - 1].at + 8);
    const hi = Math.min(a.y + ma.height, b.y + mb.height);
    const x0 = Math.max(a.x, b.x);
    const x1 = Math.min(a.x + ma.width, b.x + mb.width);
    if (hi - lo < 24 || x1 - x0 < 16) {
      joins.push({ at: b.y, diff: null });
      continue;
    }
    const ga = await grey(a, x0 - a.x, lo - a.y, x1 - x0, hi - lo);
    const gb = await grey(b, x0 - b.x, lo - b.y, x1 - x0, hi - lo);
    const j = bestJoin(ga.g, gb.g, ga.w, hi - lo);
    joins.push({ at: lo + j.row, diff: j.diff });
  }
  return joins;
}

async function stitch(frames, height, background) {
  const joins = await joinRows(frames);
  const composite = [];
  for (const [k, f] of frames.entries()) {
    const meta = await sharp(f.png).metadata();
    const from = k === 0 ? f.y : joins[k].at;
    const to = Math.min(height, f.y + meta.height, k + 1 < frames.length ? joins[k + 1].at : Infinity);
    if (to - from <= 0) continue;
    const input = await sharp(f.png).extract({ left: 0, top: from - f.y, width: meta.width, height: to - from }).toBuffer();
    composite.push({ input, left: f.x, top: from });
  }
  const source = await sharp({ create: { width: VIEW.width, height, channels: 4, background } }).composite(composite).raw().toBuffer();
  const { data, info } = await sharp(source, { raw: { width: VIEW.width, height, channels: 4 } }).resize({ width: TALL.width }).raw().toBuffer({ resolveWithObject: true });
  const plan = trimPlanAt(flatRows(data, info.width, info.height), SCALE, TALL.height);
  const kept = applyTrim(data, info.width, plan.segments);
  return { rgba: kept.rgba, h: kept.height, cuts: plan.cuts, source, joins };
}

// The seam check (scripts/lib/seams.mjs) over every join: { stuck: [window points],
// repeats: [join rows in CSS px], jumps: [join rows where the two frames agree nowhere
// in their overlap: an offset or a brightness jump] }.
async function seamCheck(frames, source, height, box, joins) {
  const greyOf = async (input, raw) => {
    const img = raw ? sharp(input, { raw }) : sharp(input);
    const { data, info } = await img.resize({ width: Math.round((raw?.width || (await sharp(input).metadata()).width) / Q) }).raw().toBuffer({ resolveWithObject: true });
    return { g: toGrey(data, info.width, info.height, info.channels), w: info.width, h: info.height };
  };
  const all = await greyOf(source, { width: VIEW.width, height, channels: 4 });
  const stuck = [];
  const repeats = [];
  const jumps = [];
  let prev = null;
  for (const [k, f] of frames.entries()) {
    // Frame 0 cut to the box, so it lines up with the later frames.
    const png = k === 0 && box && (box.w !== VIEW.width || box.h !== VIEW.height) ? await sharp(f.png).extract({ left: box.x, top: box.y, width: box.w, height: box.h }).toBuffer() : f.png;
    const cur = await greyOf(png);
    if (k > 0) {
      if (prev && prev.w === cur.w && prev.h === cur.h) {
        for (const t of stuckTiles(prev.g, cur.g, cur.w, cur.h)) stuck.push({ x: (box?.x || 0) + (t.x + t.w / 2) * Q, y: (box?.y || 0) + (t.y + t.h / 2) * Q });
      }
      const at = joins[k].at;
      if (at < height && repeatAtJoin(all.g, all.w, all.h, Math.round(at / Q)) >= 0) repeats.push(at);
      if (at < height && joins[k].diff !== null && joins[k].diff >= JUMP) jumps.push(at);
    }
    prev = cur;
  }
  return { stuck, repeats, jumps };
}

// One take of the page: { signals, banner, mode, height (CSS px of page taken), rgba,
// h, cuts, band, flat, stuck, repeats, faults } or { fail }.
async function takeTall(browser, node, { pace = 1, method = 'auto', hide = null } = {}) {
  let context;
  let timer;
  const out = { signals: null, banner: [], fail: null };
  try {
    const work = (async () => {
      const opened = await openPage(browser, node, pace).catch((err) => {
        context = err.context;
        if (err.signals) out.signals = err.signals;
        if (err.banner) out.banner = err.banner;
        throw err;
      });
      context = opened.context;
      out.signals = opened.signals;
      out.banner = opened.banner;
      let src = await frameSource(opened.page, method, pace, hide);
      out.mode = src.mode;
      const frames = [];
      let covered = 0;
      let ended = false;
      const shootTo = async (target) => {
        while (!ended && covered < target) {
          const f = await src.shoot(frames.length);
          if (!f) {
            ended = true;
            break;
          }
          frames.push(f);
          covered = Math.max(covered, f.y + f.h);
        }
      };
      await shootTo(PAGE_H);
      // It said it scrolls but did not move (overflow hidden, an app screen): take it
      // in the tall window instead.
      if (method === 'auto' && src.mode !== 'tall window' && covered <= VIEW.height) {
        await opened.page.evaluate(() => window.scrollTo(0, 0));
        src = await frameSource(opened.page, 'tall window', pace, hide);
        out.mode = src.mode;
        frames.length = 0;
        covered = 0;
        ended = false;
        await shootTo(PAGE_H);
      }
      let pic = await stitch(frames, covered, src.background);
      // Bands were cut: take more of the page to fill the picture.
      for (let round = 0; round < 4 && pic.h < TALL.height && pic.cuts && !ended && covered < MAX_SOURCE; round += 1) {
        await shootTo(Math.min(MAX_SOURCE, covered + Math.ceil((TALL.height - pic.h) / SCALE) + 60));
        pic = await stitch(frames, covered, src.background);
      }
      const seams = frames.length > 1 ? await seamCheck(frames, pic.source, covered, src.box, pic.joins) : { stuck: [], repeats: [], jumps: [] };
      Object.assign(out, {
        height: covered,
        rgba: pic.rgba,
        h: pic.h,
        cuts: pic.cuts,
        band: emptyBand(pic.rgba, TALL.width, pic.h),
        flat: isFlat(pic.rgba),
        stuck: seams.stuck,
        repeats: seams.repeats,
        jumps: seams.jumps,
        joins: pic.joins.slice(1).map((j) => `${j.at}${j.diff === null ? '' : `:${j.diff.toFixed(1)}`}`),
        faults: (seams.stuck.length ? 1 : 0) + seams.repeats.length + seams.jumps.length,
        frames: frames.length,
      });
    })();
    const budget = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('site failed: took longer than 150s')), SITE_BUDGET);
    });
    await Promise.race([work, budget]);
  } catch (err) {
    out.fail = err.message.split('\n')[0];
  } finally {
    clearTimeout(timer);
    await context?.close().catch(() => {});
  }
  return out;
}

// The best take of a page: a fault at the joins gets a second take (stuck things
// hidden, or the other scroll method), an empty band left a slower one; the take
// with the fewest faults, then the smallest empty band, is kept.
async function captureTall(browser, node) {
  const tries = [];
  let best = await takeTall(browser, node);
  tries.push(best);
  const worse = (a, b) => !a.rgba || (b.rgba && (a.faults > b.faults || (a.faults === b.faults && a.band.share > b.band.share + 0.02)));
  const pick = (r) => {
    tries.push(r);
    if (worse(best, r)) best = r;
  };
  if (best.rgba && best.stuck.length) {
    console.log(`  ${node.id}: ${best.stuck.length} tile(s) stay put while the page scrolls: hiding them after the first frame`);
    pick(await takeTall(browser, node, { method: best.mode === 'container' ? 'auto' : best.mode, hide: best.stuck }));
  }
  if (best.rgba && (best.repeats.length || best.jumps.length) && (best.mode === 'window' || best.mode === 'wheel')) {
    const other = best.mode === 'window' ? 'wheel' : 'window';
    if (best.repeats.length) console.log(`  ${node.id}: a block repeats at ${best.repeats.join(', ')} px: trying ${other} scrolling`);
    if (best.jumps.length) console.log(`  ${node.id}: the frames agree nowhere around ${best.jumps.join(', ')} px (offset or tone jump): trying ${other} scrolling`);
    pick(await takeTall(browser, node, { method: other, hide: best.stuck.length ? best.stuck : null }));
  }
  if (best.rgba && best.band.empty) {
    console.log(`  ${node.id}: empty band ${Math.round(best.band.share * 100)}%, taking it again slower`);
    pick(await takeTall(browser, node, { pace: 2, method: best.mode === 'container' || best.mode === 'tall window' ? 'auto' : best.mode, hide: best.stuck.length ? best.stuck : null }));
  }
  best.tries = tries.length;
  best.firstFaults = tries[0].faults ?? null;
  return best;
}

// The longest empty band of a picture file, for --report.
async function bandOf(png) {
  const { data, info } = await sharp(png).resize({ width: 360 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return emptyBand(data, info.width, info.height);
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

// The bottom edge colour of a picture file.
async function edgeOf(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return edgeColour(data, info.width, info.height);
}

if (EDGES) {
  let n = 0;
  for (const node of bookmarks) {
    if (!matchesOnly(node)) continue;
    const slug = getSlug(node.url);
    const tall = node.tall && resolve(ROOT, 'public', node.tall.replace(/^\//, ''));
    const top = node.image ? resolve(ROOT, 'public', node.image.replace(/^\//, '')) : resolve(OUT_DIR, `${slug}.webp`);
    const file = tall && existsSync(tall) ? tall : existsSync(top) ? top : null;
    if (!file) {
      console.log(`  ${node.id}: no picture`);
      continue;
    }
    setFields(node, { edge: await edgeOf(file) });
    n += 1;
  }
  save();
  console.log(`Edge colours written for ${n} bookmarks.`);
  process.exit(0);
}

const todo = bookmarks.filter((n) => matchesOnly(n) && (FORCE || !n.tall)).slice(0, LIMIT);
console.log(`Free disk: ${mb(freeBytes())}. ${todo.length} to capture, ${WORKERS} at a time.`);

const result = { done: [], failed: [], banners: {}, short: [], empty: [], trimmed: [], seams: [], fixed: [], recaptured: [], modes: {}, sizes: {} };
const profile = mkdtempSync(join(tmpdir(), 'trove-tall-'));
process.env.TMPDIR = profile;
const { chromium } = await import('playwright');
// The Mac's GPU, not SwiftShader: software WebGL draws some pages' text twice
// (Immersive Garden's headline).
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--disk-cache-size=1', '--media-cache-size=1', '--disable-gpu-shader-disk-cache', '--disable-breakpad', '--disable-crash-reporter'] });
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
    const res = await captureTall(browser, node);
    const st = (state[node.id] ||= {});
    if (res.signals) st.signals = res.signals;
    st.banner = res.banner;
    if (res.banner.length) result.banners[node.id] = res.banner;
    if (res.rgba && !res.flat) {
      const slug = getSlug(node.url);
      const raw = { width: TALL.width, height: res.h, channels: 4 };
      const buf = await sharp(res.rgba, { raw }).webp({ quality: Math.round(TALL.quality * 100) }).toBuffer();
      const edge = edgeColour(res.rgba, TALL.width, res.h);
      writeFileSync(resolve(OUT_DIR, `${slug}-tall.webp`), buf);
      setFields(node, { tall: `/previews/${slug}-tall.webp`, trimmed: res.cuts ? true : undefined, edge });
      result.done.push(node.id);
      result.sizes[node.id] = buf.length;
      result.modes[res.mode] = (result.modes[res.mode] || 0) + 1;
      if (res.cuts) result.trimmed.push(node.id);
      if (res.mode === 'tall window') result.recaptured.push(node.id);
      if (res.h < TALL.height) result.short.push(`${node.id} (${res.h} of ${TALL.height} rows)`);
      if (res.band.empty) result.empty.push(`${node.id} (${Math.round(res.band.share * 100)}%)`);
      if (res.firstFaults) (res.faults ? result.seams : result.fixed).push(`${node.id} (${res.firstFaults} → ${res.faults})`);
      st.tall = { mode: res.mode, pageHeight: res.height, frames: res.frames, joins: res.joins, jumps: res.jumps, w: TALL.width, h: res.h, bytes: buf.length, band: Math.round(res.band.share * 100), cuts: res.cuts, faults: res.faults, firstFaults: res.firstFaults, tries: res.tries, edge };
      console.log(`✓ ${node.id}: ${res.mode}, ${res.height}px of page, ${res.cuts} cut(s) -> ${TALL.width}×${res.h}, ${kb(buf.length)}, edge ${edge}${res.firstFaults ? `, seam faults ${res.firstFaults} → ${res.faults}` : ''}${res.banner.length ? `, banner hidden: ${res.banner.join(' ')}` : ''}`);
    } else {
      const why = res.fail || 'the picture came out one flat colour';
      result.failed.push({ id: node.id, why });
      st.fail = why;
      console.log(`✗ ${node.id}: ${why}`);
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
console.log(`Trimmed (bands cut): ${result.trimmed.length} ${result.trimmed.join(', ')}`);
console.log(`Taken in a 1440 × 2160 window (page does not scroll): ${result.recaptured.length} ${result.recaptured.join(', ')}`);
console.log(`Seam faults fixed: ${result.fixed.length} ${result.fixed.join(', ')}`);
console.log(`Seam faults left: ${result.seams.length} ${result.seams.join(', ')}`);
console.log(`Shorter than ${TALL.height} rows: ${result.short.length} ${result.short.join(', ')}`);
console.log(`Still an empty band over 25%: ${result.empty.length} ${result.empty.join(', ')}`);
console.log(`Sizes: median ${kb(median)}, max ${kb(sizes.at(-1) || 0)}, total ${mb(sizes.reduce((a, b) => a + b, 0))}`);
console.log(`Consent banners hidden: ${Object.keys(result.banners).length} ${JSON.stringify(result.banners)}`);
console.log(`Free disk now: ${mb(freeBytes())}`);
const reportPath = value('--report');
if (reportPath) writeFileSync(reportPath, JSON.stringify({ ...result, median }, null, 2));
