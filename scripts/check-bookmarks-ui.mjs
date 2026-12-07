// Browser checks for the Bookmarks tab (v2): `npm run test:site`.
// Starts Vite on a spare port, opens the real data in Chromium (Playwright) and checks:
//   - every selected chip (page type, tag, sort) has a visible label: its text
//     colour passes 4.5:1 on its own background, on desktop and in the phone sheet;
//   - an older ?tag= link becomes ?tags= and Esc turns off the filter added last;
//   - the hover action group stays 8px below the floating nav;
//   - the tall cards: 2:3, the page from its top, nothing on the picture, no Save,
//     and 4, 3, 2 or 1 per row by width;
//   - a picture covering less than 2/3 of its card (by its natural size) is zoomed
//     by at most 1.5x, centred, top at the top, edge colour below, never so far that
//     its logo and nav leave the card; one covering 2/3 or more stays at the top,
//     unzoomed, with the edge colour below: on the real data and on stand-ins;
//   - the page never scrolls sideways at 360 and 390.
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = 5196;
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port, strictPort: true } });
await server.listen();
const base = `http://127.0.0.1:${port}/`;
const browser = await chromium.launch();
let failed = 0;
const check = (ok, name, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || !detail ? '' : `: ${detail}`}`);
  if (!ok) failed += 1;
};

// Contrast of every selected chip inside `scope`, as [{ text, ratio }].
// `arg` is a scope, or [scope, chips] to measure other chips than the selected ones.
const chipContrast = (arg) => {
  const [scope, which] = Array.isArray(arg) ? arg : [arg, '.bm-pill[aria-pressed="true"], SCOPE .bm-chipx'];
  return [...document.querySelectorAll(`${scope} ${which.replaceAll('SCOPE', scope)}`)].map((el) => {
    const rgb = (s) => s.match(/[\d.]+/g).map(Number);
    const lum = ([r, g, b]) => {
      const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const cs = getComputedStyle(el);
    const fg = rgb(cs.color);
    const bg = rgb(cs.backgroundColor);
    const a = fg[3] ?? 1;
    const mixed = [0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a));
    const [l1, l2] = [lum(mixed), lum(bg)].sort((x, y) => y - x);
    return { text: el.textContent.trim(), ratio: (l1 + 0.05) / (l2 + 0.05), lum: lum(mixed) };
  });
};

// Scroll through the grid so every picture loads, then wait for them to decode.
const loadAllPictures = async () => {
  for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
  await Promise.all([...document.querySelectorAll('.bm-pic img')].map((i) => i.decode().catch(() => {})));
  await new Promise((r) => setTimeout(r, 300));
};

// Every card picture: its kind, ratio, how much of the card its pictures cover at
// full width (`cover`, from their natural sizes; null with no picture loaded), its
// zoom, whether it is laid out right for that zoom, and any grey gap.
const readPictures = () =>
  [...document.querySelectorAll('.bm-pic')].map((p) => {
    const b = p.getBoundingClientRect();
    const kind = (p.className.match(/bm-pic--(\w+)/) || [])[1] || (p.classList.contains('is-missing') ? 'missing' : '?');
    const imgs = [...p.querySelectorAll('img')].filter((i) => i.complete && i.naturalWidth);
    const frame = p.querySelector('.bm-pic__frame');
    const zoom = p.classList.contains('is-zoom') ? parseFloat(frame.style.getPropertyValue('--pic-zoom')) : 1;
    const cover = imgs.length ? imgs.reduce((h, i) => h + (b.width * i.naturalHeight) / i.naturalWidth, 0) / b.height : null;
    // Each picture zoom × the card's width, centred, at its own height; the first at the top.
    const ok = zoom >= 1 && zoom <= 1.5001 && (zoom === 1 || imgs.length === 1) && imgs.every((i, k) => {
      const a = i.getBoundingClientRect();
      return Math.abs(a.width - zoom * b.width) < 1.5 && Math.abs(a.left + a.width / 2 - (b.left + b.width / 2)) < 1
        && (k > 0 || Math.abs(a.top - b.top) < 1) && Math.abs(a.height - (a.width * i.naturalHeight) / i.naturalWidth) < 1.5;
    });
    const covered = imgs.reduce((h, i) => h + i.getBoundingClientRect().height, 0);
    const gap = kind !== 'missing' && imgs.length > 0 && covered < b.height - 1 && (!frame || getComputedStyle(frame).backgroundColor === 'rgb(244, 244, 244)');
    const img = imgs[0]?.getBoundingClientRect();
    return { kind, ratio: +(b.width / b.height).toFixed(3), cover: cover === null ? null : +cover.toFixed(3), zoom, ok, gap, box: [b.left, b.width], img: img && [img.left, img.width], name: p.closest('.bm').querySelector('.bm__name').textContent };
  });

try {
  // Desktop: pills and the inline panel.
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${base}?tag=website#bookmarks`);
    await page.waitForSelector('.bm-bar');
    check(page.url().includes('tags=website') && !/[?&]tag=/.test(page.url()), 'old ?tag= link becomes ?tags=', page.url());
    // Page types with bookmarks read in ink, ones with none in grey: both readable, and clearly apart.
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-pills');
    const full = await page.evaluate(chipContrast, ['.bm-types.bm-desk', '.bm-pill:not([aria-pressed="true"]):not(.is-zero)']);
    const zero = await page.evaluate(chipContrast, ['.bm-types.bm-desk', '.bm-pill.is-zero:not([aria-pressed="true"])']);
    const apart = full.length && zero.length ? (Math.max(full[0].lum, zero[0].lum) + 0.05) / (Math.min(full[0].lum, zero[0].lum) + 0.05) : 0;
    check(full.length > 0 && zero.length > 0 && [...full, ...zero].every((c) => c.ratio >= 4.5) && full.every((c) => c.ratio > zero[0].ratio) && apart >= 3,
      'type pills with bookmarks (ink) and without (grey) both pass 4.5:1 and differ by 3:1 or more', JSON.stringify({ full: full.slice(0, 2), zero: zero.slice(0, 2), apart }));
    await page.goto(`${base}?tag=website#bookmarks`);
    await page.waitForSelector('.bm-bar');
    await page.locator('.bm-types .bm-pill', { hasText: 'Other' }).click();
    check(page.url().includes('type=other'), 'page type goes into the URL', page.url());
    await page.locator('.bm-desk .bm-tbtn', { hasText: 'Filters' }).click();
    await page.waitForSelector('.bm-fpanel');
    // Measure the chips at rest: no hover on the pill just clicked, colour fades done.
    await page.mouse.move(5, 5);
    await page.waitForTimeout(300);
    const chips = await page.evaluate(chipContrast, '.bm-view');
    check(chips.length >= 3 && chips.every((c) => c.text && c.ratio >= 4.5), 'selected chips readable on desktop', JSON.stringify(chips));
    await page.locator('.bm-fpanel .bm-tbtn', { hasText: 'Done' }).click();
    await page.keyboard.press('Escape');
    check(page.url().includes('tags=website') && !page.url().includes('type='), 'Esc turns off the filter added last', page.url());

    // A tile half under the nav: the action group stays 8px below it.
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm');
    const tile = page.locator('.bm').nth(4);
    await tile.scrollIntoViewIfNeeded();
    await page.evaluate(() => {
      const r = document.querySelectorAll('.bm')[4].querySelector('.bm__top').getBoundingClientRect();
      window.scrollBy(0, r.top - 20);
    });
    const box = await tile.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height - 60);
    // Wait for the rise-in and the hover fade to finish (a cold Vite start can be slow).
    await page.waitForFunction(() => {
      const t = document.querySelectorAll('.bm')[4].querySelector('.bm__acts').getBoundingClientRect().top;
      return t >= 55.5 && t <= 57;
    }, null, { timeout: 3000 }).catch(() => {});
    const top = await page.evaluate(() => document.querySelectorAll('.bm')[4].querySelector('.bm__acts').getBoundingClientRect().top);
    check(top >= 55.5 && top <= 57, 'action group 8px below the nav', `top ${top}`);

    // Tall cards: every picture is 2:3. One that covers 2/3 of the card's height or
    // more (at full width, by its natural size) shows the page from its top: full
    // width at its own height (never zoomed), the first at the top, and never a grey
    // gap: below it the frame takes the page's bottom-edge colour. A lone picture
    // that covers less is zoomed by at most 1.5x, centred, the top still at the top.
    await page.evaluate(loadAllPictures);
    const pics = await page.evaluate(readPictures);
    const off = pics.filter((p) => Math.abs(p.ratio - 2 / 3) > 0.01 || !p.ok);
    const gaps = pics.filter((p) => p.gap);
    const kinds = [...new Set(pics.map((p) => p.kind))];
    const zoomed = pics.filter((p) => p.zoom > 1);
    check(pics.length > 10 && !off.length, `${pics.length} cards are 2:3 and show the page from the top: ${pics.length - zoomed.length} at full width, ${zoomed.length} short ones zoomed ${zoomed.map((p) => `${p.name} ${p.zoom.toFixed(2)}x`).join(', ') || '(none)'} (${kinds.join(', ')})`, JSON.stringify(off.slice(0, 3)));
    check(!gaps.length, 'no grey gap under a picture shorter than its card (the page\'s edge colour fills it)', JSON.stringify(gaps.slice(0, 3)));
    const wrongZoom = pics.filter((p) => p.cover !== null && p.cover >= 2 / 3 && p.zoom !== 1);
    check(!wrongZoom.length, 'only a lone picture covering less than 2/3 of its card is zoomed', JSON.stringify(wrongZoom.slice(0, 3)));
    // Nothing on the picture (no tags, no New badge), and no Save anywhere.
    const extra = await page.evaluate(() => ({
      onPic: document.querySelectorAll('.bm .bm-tag, .bm .card__new').length,
      save: [...document.querySelectorAll('.bm-view button, .bm-view [role="menuitem"]')].filter((b) => /^\s*(Save|Saved)\s*$/.test(b.textContent)).length,
    }));
    check(extra.onPic === 0 && extra.save === 0, 'no tags, New badge or Save on the cards', JSON.stringify(extra));
    await page.close();
  }

  // Stand-in pictures in the first three cards, whatever the data holds, each white
  // with a dark "nav" bar in its top band:
  //   a. 960 × 600 (covers 0.42), nav from x 180 to 780: zoomed the full 1.5x;
  //   b. 960 × 600, logo at x 12 and nav ending 12px from the right: barely zoomed,
  //      and both stay inside the card;
  //   c. 960 × 1000 (covers 0.69): not zoomed, at the top, the edge colour below.
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const stand = (w, h, bars) => sharp({ create: { width: w, height: h, channels: 3, background: '#ffffff' } })
      .composite(bars.map(([x0, x1]) => ({ input: { create: { width: x1 - x0, height: 24, channels: 3, background: '#222222' } }, left: x0, top: 24 })))
      .webp().toBuffer();
    const bodies = [await stand(960, 600, [[180, 780]]), await stand(960, 600, [[12, 80], [700, 948]]), await stand(960, 1000, [[180, 780]])];
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-pic img');
    const srcs = await page.evaluate(() => [...document.querySelectorAll('.bm-pic')].slice(0, 3).map((p) => p.querySelector('img')?.getAttribute('src')));
    for (const [k, src] of srcs.entries()) await page.route((u) => u.pathname === src, (r) => r.fulfill({ contentType: 'image/webp', body: bodies[k] }));
    await page.reload();
    await page.waitForSelector('.bm-pic img');
    await page.evaluate(loadAllPictures);
    const [a, b, c] = (await page.evaluate(readPictures)).slice(0, 3);
    // Where a picture's x (in its 960 px) lands, against the card's sides.
    const inCard = (p, x) => {
      const at = p.img[0] + (x / 960) * p.img[1];
      return at >= p.box[0] - 0.5 && at <= p.box[0] + p.box[1] + 0.5;
    };
    check(a.ok && !a.gap && Math.abs(a.zoom - 1.5) < 0.001 && inCard(a, 180) && inCard(a, 780), 'a short stand-in with its nav well inside is zoomed 1.5x, centred, nav in view, edge colour below', JSON.stringify(a));
    check(b.ok && !b.gap && b.zoom < 1.06 && inCard(b, 12) && inCard(b, 948), 'a short stand-in with its logo and nav at the edges is barely zoomed and keeps both in view', JSON.stringify(b));
    check(c.ok && !c.gap && c.zoom === 1 && c.cover >= 2 / 3, 'a stand-in covering 0.69 is not zoomed: at the top, the edge colour below', JSON.stringify(c));
    await page.close();
  }

  // Columns: 4 from 1680px, 3 from 1025px, 2 on tablets, 1 on phones.
  for (const [width, cols] of [[1920, 4], [1440, 3], [1100, 3], [768, 2], [390, 1]]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-grid');
    const n = await page.evaluate(() => getComputedStyle(document.querySelector('.bm-grid')).gridTemplateColumns.split(' ').length);
    check(n === cols, `${cols} card${cols > 1 ? 's' : ''} per row at ${width}`, `${n}`);
    await page.close();
  }

  // Phones: the Filters sheet and no sideways scroll.
  for (const width of [360, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`${base}?type=other&tags=website&sort=oldest#bookmarks`);
    await page.waitForSelector('.bm-bar');
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(wide <= 0, `no sideways scroll at ${width}`, `${wide}px too wide`);
    await page.locator('.bm-ptools .bm-tbtn').click();
    await page.waitForSelector('.bsheet');
    await page.waitForTimeout(500);
    const chips = await page.evaluate(chipContrast, '.bsheet');
    check(chips.length >= 3 && chips.every((c) => c.text && c.ratio >= 4.5), `selected chips readable in the sheet at ${width}`, JSON.stringify(chips));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    check((await page.locator('.bsheet').count()) === 0, `Esc closes the sheet at ${width}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  await server.close();
}
if (failed) {
  console.error(`${failed} check(s) failed`);
  process.exit(1);
}
