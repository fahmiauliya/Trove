// The tall picture, taken in the background service worker (background.js), so it
// keeps going when the popup closes and a save can wait for it there.
//
// The top of the page in the card's 2:3 shape: 2160 px of it in a 1440 px window,
// two thirds of a screen at a time with captureVisibleTab, by the backfill's rules
// (scripts/backfill-tall.mjs). The page is first scrolled slowly down and back so lazy
// images and scroll-in animations are drawn. Before every frame after the first,
// whatever is fixed or sticky then is hidden (also what turns fixed further down), so
// it shows once. Frames overlap by a third and are joined on the row where both agree,
// under anything that stayed put in the window, and every join is checked (image.js,
// seams.js); something still stuck (a label that is not fixed) is hidden and the page
// taken once more. A page that scrolls a container is scrolled through it. Long runs of one flat colour below the first screen are cut
// out (stitchTall) and more screens are taken to fill the picture. A picture still
// holding a large empty band is taken once more, slower. Then the reader's scroll
// position comes back.

import { frameStep, stitchTall, TALL, tallFrames } from './image.js';
import {
  findScroller,
  hideAt,
  hideConsent,
  hideFixed,
  hideScrollbars,
  holdClean,
  releaseClean,
  scrollerBox,
  scrollPage,
  showConsent,
  showFixed,
  showScrollbars,
  wakePage,
} from './page.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Chrome allows about two captureVisibleTab calls a second for the whole extension;
// captures keep this gap, and one refused for going over is tried again.
const CAPTURE_GAP = 550;
let lastCapture = 0;
export async function captureTab(windowId) {
  for (let i = 0; ; i += 1) {
    const gap = CAPTURE_GAP - (Date.now() - lastCapture);
    if (gap > 0) await sleep(gap);
    lastCapture = Date.now();
    try {
      return await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
    } catch (err) {
      if (i < 2 && /MAX_CAPTURE|quota|rate/i.test(err?.message || '')) continue;
      throw err;
    }
  }
}

export async function inTab(tabId, func, args = []) {
  const [res] = await chrome.scripting.executeScript({ target: { tabId }, func, args });
  return res?.result;
}

// Cookie and consent banners and scrollbars are hidden (with CSS, nothing is clicked)
// while `run` captures, and come back after the last capture in the page ends.
export async function withoutConsent(tabId, run) {
  await inTab(tabId, holdClean).catch(() => {});
  await inTab(tabId, hideConsent).catch(() => {});
  await inTab(tabId, hideScrollbars).catch(() => {});
  try {
    return await run();
  } finally {
    const left = await inTab(tabId, releaseClean).catch(() => 0);
    if (!left) {
      await inTab(tabId, showConsent).catch(() => {});
      await inTab(tabId, showScrollbars).catch(() => {});
    }
  }
}

// At most this much page (CSS px) is taken to fill the picture after cuts.
const MAX_SOURCE = 3;

// One tall picture of the tab. `progress({ k, n })` is told each frame (it throws to
// stop the capture). Resolves to the stitchTall result, or throws.
export async function takeTall(tab, { pace = 1, progress = () => {}, hide = null } = {}) {
  const run = (func, args) => inTab(tab.id, func, args);
  const page = await run(findScroller);
  if (!page) throw new Error('The page could not be read.');
  const box = await run(scrollerBox);
  const viewW = await run(() => window.innerWidth);
  const viewH = page.h;
  const frameH = box ? box.h : viewH;
  const at = () => run(() => document.querySelector('[data-trove-scroller]')?.scrollTop ?? window.scrollY);
  const plan = tallFrames(page.H, frameH, viewW);
  const frames = [];
  let covered = plan.height;
  let n = plan.targets.length;
  try {
    await run(wakePage, [Math.min(page.H, plan.height + viewH), pace]);
    const shoot = async (y) => {
      progress({ k: frames.length + 1, n });
      // After the first frame: hide what is fixed or sticky, every time, before and after
      // the scroll (a header that turns fixed further down, a section pinned only lower
      // on the page), so it shows once.
      if (frames.length >= 1) await run(hideFixed);
      if (frames.length === 1 && hide?.length) await run(hideAt, [hide]);
      await run(scrollPage, [y]);
      await sleep(300 * pace); // lazy images and scroll animations
      if (frames.length >= 1) await run(hideFixed);
      await run(hideConsent).catch(() => {}); // a banner that came in on scroll
      frames.push({ y: await at(), png: await captureTab(tab.windowId) });
    };
    for (const y of plan.targets) {
      const last = frames.at(-1)?.y;
      await shoot(y);
      // The page did not move (it scrolls on wheel events only, or not at all): the
      // picture is what has been taken so far.
      if (frames.length > 1 && frames.at(-1).y <= last) {
        frames.pop();
        covered = Math.min(covered, frames.at(-1).y + frameH);
        break;
      }
    }
    let res = await stitchTall(frames, { viewW, viewH, box, height: covered });
    // Bands were cut: take the page further down to fill the picture.
    const scale = TALL.width / viewW; // picture rows per CSS px
    for (let round = 0; round < 4 && res.more && covered < page.H && covered < MAX_SOURCE * plan.height; round += 1) {
      const need = Math.ceil((TALL.height - res.h) / scale) + 60;
      const target = Math.min(page.H, covered + need, MAX_SOURCE * plan.height);
      const maxScroll = Math.max(0, page.H - frameH);
      const more = [];
      const step = frameStep(frameH);
      for (let y = frames.at(-1).y + step; y - step + frameH < target; y += step) more.push(Math.min(y, maxScroll));
      if (target > frames.at(-1).y + frameH && !more.length) more.push(maxScroll);
      const fresh = [...new Set(more)].filter((y) => y > frames.at(-1).y);
      if (!fresh.length) break;
      n += fresh.length;
      let moved = true;
      for (const y of fresh) {
        const last = frames.at(-1).y;
        await shoot(y);
        // A page that doesn't scroll this far (or at all): drop the frame and stop.
        if (frames.at(-1).y <= last) {
          frames.pop();
          moved = false;
          break;
        }
      }
      covered = Math.min(target, frames.at(-1).y + frameH);
      if (!moved && covered <= plan.height) break;
      res = await stitchTall(frames, { viewW, viewH, box, height: covered });
    }
    return res;
  } finally {
    await run(showFixed).catch(() => {});
    await run(scrollPage, [page.y]).catch(() => {});
  }
}

// The tall picture, with the backfill's second tries: something that stayed put in the
// window while the page scrolled (stuckTiles) is hidden and the page taken again, and
// one that still holds a large empty band (content that had not drawn yet) is taken
// again slower; the take with fewer faults at the joins is kept. Resolves to
// { status: 'ok' | 'failed', webp?, error? }.
export async function shootTall(tab, progress) {
  return withoutConsent(tab.id, async () => {
    try {
      let webp = await takeTall(tab, { pace: 1, progress });
      if (webp.jumpCut != null && !webp.flat) {
        // Ended at a join whose frames agreed nowhere. A page still fading in does that
        // once; a WebGL scene that doesn't scroll does it every time. Retake slower and
        // keep the taller picture.
        const again = await takeTall(tab, { pace: 2, progress }).catch(() => null);
        if (again && !again.flat && again.h > webp.h) webp = again;
      }
      if (webp.seams?.stuck.length && !webp.flat) {
        const again = await takeTall(tab, { pace: 1, progress, hide: webp.seams.stuck }).catch(() => null);
        if (again && !again.flat && again.seams.faults < webp.seams.faults) webp = again;
      }
      if (webp.band.empty && !webp.flat) {
        const again = await takeTall(tab, { pace: 2, progress }).catch(() => null);
        if (again && !again.flat && again.band.share < webp.band.share) webp = again;
      }
      return webp.flat ? { status: 'failed', error: 'The page looked blank.' } : { status: 'ok', webp };
    } catch (err) {
      return { status: 'failed', error: err?.message || String(err) };
    }
  });
}
