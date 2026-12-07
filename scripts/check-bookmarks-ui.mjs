// Browser checks for the Bookmarks tab (v2): `npm run test:site`.
// Starts Vite on a spare port, opens the real data in Chromium (Playwright) and checks:
//   - every selected chip (page type, tag, sort) has a visible label: its text
//     colour passes 4.5:1 on its own background, on desktop and in the phone sheet;
//   - an older ?tag= link becomes ?tags= and Esc turns off the filter added last;
//   - the hover action group stays 8px below the floating nav;
//   - the page never scrolls sideways at 360 and 390.
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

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

    // Every loaded capture fills its slot, cropped from the top, whatever its own ratio.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
      await Promise.all([...document.querySelectorAll('.bm-shot img')].map((i) => i.decode().catch(() => {})));
    });
    const fills = await page.evaluate(() =>
      [...document.querySelectorAll('.bm-shot img')].filter((i) => i.complete && i.naturalWidth).map((i) => {
        const a = i.getBoundingClientRect();
        const b = i.closest('.bm-shot').getBoundingClientRect();
        const cs = getComputedStyle(i);
        return { src: i.getAttribute('src'), ratio: +(i.naturalWidth / i.naturalHeight).toFixed(2), fills: Math.abs(a.width - b.width) < 1.5 && Math.abs(a.height - b.height) < 1.5, fit: cs.objectFit, pos: cs.objectPosition };
      }));
    const bad = fills.filter((f) => !f.fills || f.fit !== 'cover' || !f.pos.endsWith(' 0%'));
    const odd = new Set(fills.filter((f) => Math.abs(f.ratio - 1.6) > 0.02).map((f) => f.ratio));
    check(fills.length > 10 && odd.size > 0 && !bad.length, `${fills.length} tile captures fill their slots with cover from the top (ratios other than 16:10 among them: ${[...odd].join(', ')})`, JSON.stringify(bad.slice(0, 3)));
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
