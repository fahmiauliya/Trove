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
//   - the page never scrolls sideways at 360 and 390;
//   - the Visuals tab is locked (lock, "Coming soon", a Coming soon page, no board, no search scope)
//     and all four tabs fit at 360 and 390;
//   - Open Source: the Thumbnails / List switch is remembered (and survives blocked storage),
//     a lone card keeps its width, phones get icon-only switch and a tag-free list;
//   - Components: columns within one tile of each other, chips 12px from the edges;
//   - the intro and the footer start at the grid's left edge on every tab;
//   - search (option A): keyboard (Up/Down, Enter, Cmd/Ctrl+Enter, Tab), groups of 3 with
//     "Show all N", the no-results state (top 5 tags, no key hints), no Visuals content, and a
//     full-screen sheet with Cancel at 360 and 390;
//   - the intro shows once: one line with About Trove on later visits, on every tab, and in
//     full every time without storage;
//   - Bookmarks balance: folder tiles in the cards' columns (3, 2, 1) and gaps (24px, 8px on
//     phones), page types with no bookmarks hidden (desktop and phone row), the Filters panel
//     2/3 tags and 1/3 folders with full-width folder rows, and the bar's count hidden but
//     in place while the panel is open;
//   - What's new: the list (chips with counts, newest first, New on recent entries), a chip
//     filter in the URL, one entry on its own page (back link, Older), the empty filter and
//     empty log states, the blue dot on the intro line and in the footer before a visit and
//     gone after it (back when a newer entry is added, always shown without storage), and
//     no sideways scroll at 360 and 390;
//   - Random pick (option A): Random left of Filters, a dice-only round button on phones
//     ("Random bookmark", a Random tip on hover and long press), every pick from what the
//     grid shows (Landing gives only Landing pages, a folder stays in it), never the same
//     twice in a row, "random pick from …" and Another one on the page, a short tumble or,
//     with reduced motion, a dim, disabled with nothing shown, no sideways scroll at 360/390.
import { createServer } from 'vite';
import { chromium, webkit } from 'playwright';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.SITE_PORT) || 5196;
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
    // Page types with bookmarks read in ink and pass 4.5:1.
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-pills');
    const full = await page.evaluate(chipContrast, ['.bm-types.bm-desk', '.bm-pill:not([aria-pressed="true"]):not(.is-zero)']);
    check(full.length > 0 && full.every((c) => c.ratio >= 4.5), 'type pills with bookmarks pass 4.5:1', JSON.stringify(full.slice(0, 2)));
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

  // ---- Hover held still: the actions stay on, the card stays put ----
  // Chromium and WebKit, the pointer still for 5 s on several cards (Wild Week first).
  // Every frame after the fade-in the group is fully shown and the card has not moved;
  // and the stretched name link has no title (its native tooltip took the hover).
  for (const engine of [chromium, webkit]) {
    const b = engine === chromium ? browser : await webkit.launch();
    const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm');
    await page.waitForTimeout(1500);
    for (const name of ['Wild Week', 'Otaku Desu', 'Immersive Garden', 'Bequant']) {
      const card = page.locator('.bm').filter({ has: page.locator('.bm__name', { hasText: name }) }).first();
      // In the middle of the window, so the floating nav is never over the spot.
      await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(400);
      const pic = await card.locator('.bm__top').boundingBox();
      await page.mouse.move(pic.x + pic.width * 0.55, pic.y + 14, { steps: 4 });
      const r = await card.evaluate(async (el) => {
        const acts = el.querySelector('.bm__acts');
        const start = el.getBoundingClientRect();
        let off = 0, moved = 0, frames = 0;
        const t0 = performance.now();
        while (performance.now() - t0 < 5000) {
          await new Promise(requestAnimationFrame);
          if (performance.now() - t0 < 400) continue; // the fade-in
          frames += 1;
          const cs = getComputedStyle(acts);
          if (cs.visibility !== 'visible' || Number(cs.opacity) < 0.99) off += 1;
          const now = el.getBoundingClientRect();
          if (Math.abs(now.top - start.top) > 0.5 || Math.abs(now.left - start.left) > 0.5 || Math.abs(now.width - start.width) > 0.5) moved += 1;
        }
        return { frames, off, moved, title: el.querySelector('.bm__name').hasAttribute('title') };
      });
      check(r.frames > 100 && r.off === 0 && r.moved === 0 && !r.title, `${engine.name()}: pointer still 5 s on ${name}: the actions stay on every frame, the card doesn't move`, JSON.stringify(r));
      await page.mouse.move(2, 400);
      await page.waitForTimeout(500);
    }
    {
      // A hover that drops for a moment (here 60 ms off the card) doesn't blink the group.
      const card = page.locator('.bm').filter({ has: page.locator('.bm__name', { hasText: 'Wild Week' }) }).first();
      await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      const pic = await card.locator('.bm__top').boundingBox();
      await page.mouse.move(pic.x + pic.width * 0.55, pic.y + 14);
      await page.waitForTimeout(600);
      await card.evaluate((el) => {
        const acts = el.querySelector('.bm__acts');
        window.__minOpacity = 1;
        const t0 = performance.now();
        const tick = () => {
          window.__minOpacity = Math.min(window.__minOpacity, Number(getComputedStyle(acts).opacity));
          if (performance.now() - t0 < 900) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.mouse.move(2, 400);
      await page.waitForTimeout(60);
      await page.mouse.move(pic.x + pic.width * 0.55, pic.y + 14);
      await page.waitForTimeout(1000);
      const min = await page.evaluate(() => window.__minOpacity);
      check(min > 0.95, `${engine.name()}: a hover that drops for 60 ms doesn't blink the actions`, `lowest opacity ${min}`);
    }
    await page.close();
    if (b !== browser) await b.close();
  }

  // ---- The bookmark page (/bookmarks/<id>) ----
  // Notes are seeded through the owner's "not yet live" copy in localStorage (the same
  // path a saved note takes), so the real data file stays as it is.
  const seed = (notes) => (n) => {
    localStorage.setItem('trove:notes-pending', JSON.stringify({ linear: { notes: n, at: Date.now() } }));
  };
  const NOTES = [
    { id: 'p1', text: 'Saved from the popup: calm dark hero', date: '2026-12-07' },
    { id: 'a1', text: 'Headline in two tones, first line grey', date: '2026-12-07', x: 8, y: 12 },
    { id: 'a2', text: 'Product screenshot sits right under the fold', date: '2026-12-07', x: 70, y: 30 },
    { id: 'a3', text: 'Logo row in grey under the product picture', date: '2026-12-07', x: 99, y: 0 },
  ];
  {
    // From a card: its page, then Back returns to the same filters and scroll spot.
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${base}?sort=oldest#bookmarks`);
    await page.waitForSelector('.bm-grid');
    const card = page.locator('.bm__name').nth(7);
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const before = await page.evaluate(() => ({ y: window.scrollY, href: location.href }));
    const name = await card.textContent();
    await card.click();
    await page.waitForSelector('.bp-intro h1');
    check(/\/bookmarks\/[^/?#]+$/.test(new URL(page.url()).pathname) && (await page.textContent('.bp-intro h1')) === name, 'a card opens its own page at /bookmarks/<id>', page.url());
    await page.click('.bp-back');
    await page.waitForSelector('.bm-grid');
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => ({ y: window.scrollY, href: location.href }));
    check(after.href === before.href && Math.abs(after.y - before.y) < 4, 'Back returns to the same filters and scroll spot', JSON.stringify({ before, after }));
    await page.close();
  }
  {
    // Visitor: notes to read, nothing to add.
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(seed(), NOTES);
    await page.goto(`${base}bookmarks/linear`);
    await page.waitForSelector('.bp-pin');
    const v = await page.evaluate(() => ({
      pins: document.querySelectorAll('.bp-pin').length,
      add: [...document.querySelectorAll('.bp-dock button')].some((b) => b.textContent.includes('Add note')),
      count: document.querySelector('.bp-dock .bp-count').textContent,
      inside: [...document.querySelectorAll('.bp-pin')].every((p) => {
        const r = p.getBoundingClientRect();
        const s = document.querySelector('.bp-shot').getBoundingClientRect();
        return r.left >= s.left - 0.5 && r.right <= s.right + 0.5 && r.top >= s.top - 0.5;
      }),
    }));
    check(v.pins === 3 && v.count === '4' && !v.add, 'visitor: 3 pins, Notes 4 (one from the extension), no Add note', JSON.stringify(v));
    check(v.inside, 'pins at the picture\'s edge stay inside it');
    await page.click('.bp-pin >> nth=0');
    check(await page.isVisible('.bp-pop .bp-card__text'), 'a pin opens its note in a card next to it');
    check((await page.locator('.bp-pop [aria-label="Note actions"]').count()) === 0, 'visitor: no edit menu on the note');
    const label = async () => (await page.textContent('.bp-pop .bp-card__nav > span:first-child')).replace(/\s+/g, ' ').trim();
    const pinNum = await page.textContent('.bp-pin >> nth=0');
    check(pinNum.trim() === '1' && (await label()) === 'Pin 1 of 3', 'pin 1\'s card says "Pin 1 of 3": the number matches the pin', await label());
    await page.click('[aria-label="Next note"]');
    check((await page.textContent('.bp-pop .bp-card__text')).startsWith('Product screenshot') && (await label()) === 'Pin 2 of 3', 'next goes to the following pin (Pin 2 of 3)', await label());
    await page.click('[aria-label="Next note"]');
    await page.click('[aria-label="Next note"]');
    check((await page.textContent('.bp-pop .bp-card__text')).startsWith('Saved from the popup') && (await label()) === 'Extension note' && (await page.locator('.bp-pop .bp-card__nav svg').count()) >= 3, 'next after the last pin goes to the extension\'s note: pen icon, "Extension note", no number', await label());
    await page.click('[aria-label="Next note"]');
    check((await page.textContent('.bp-pop .bp-card__text')).startsWith('Headline') && (await label()) === 'Pin 1 of 3', 'and on to pin 1 again: previous/next go through all 4 notes in the Notes count');
    await page.keyboard.press('Escape');
    await page.click('text=Notes');
    const rows = await page.locator('.bp-list .bp-row').allTextContents();
    check(rows.length === 4 && rows[0].includes('Saved from the popup') && (await page.locator('.bp-list .bp-row >> nth=0 >> .bp-num--pen').count()) === 1, 'the list shows the extension\'s note first, with a pen icon', JSON.stringify(rows));
    await page.click('.bp-list .bp-row >> nth=3');
    await page.waitForTimeout(700);
    check(await page.evaluate(() => document.querySelector('.bp-pin.is-sel')?.textContent === '3'), 'a note in the list selects its pin');
    await page.close();
  }
  {
    // Owner (dev: ?owner=1): add, edit, delete with Undo.
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(seed(), NOTES);
    await page.goto(`${base}bookmarks/linear?owner=1`);
    await page.waitForSelector('.bp-pin');
    const shot = await page.locator('.bp-shot').boundingBox();
    await page.mouse.click(shot.x + shot.width * 0.5, shot.y + 400);
    await page.waitForSelector('.bp-pop textarea');
    check(await page.evaluate(() => document.activeElement?.tagName === 'TEXTAREA'), 'owner: a click on the picture opens a focused composer');
    await page.keyboard.type('A new note from the check');
    await page.keyboard.press('Meta+Enter');
    await page.waitForTimeout(300);
    check((await page.locator('.bp-pin').count()) === 4 && (await page.textContent('.bp-dock .bp-count')) === '5', 'owner: ⌘↵ saves the note and its pin appears');
    await page.click('.bp-pin >> nth=0');
    await page.click('.bp-pop [aria-label="Note actions"]');
    await page.click('.bp-menu >> text=Delete');
    check((await page.locator('.bp-pin').count()) === 3 && (await page.textContent('.bp-toast')).includes('Note deleted'), 'owner: Delete removes the note at once, with an Undo toast');
    await page.click('.bp-toast__undo');
    check((await page.locator('.bp-pin').count()) === 4, 'Undo brings the note back');
    await page.close();
  }
  {
    // Opened at a note (search's "Open at note"), and a page that is not live yet.
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(seed(), NOTES);
    await page.goto(`${base}bookmarks/linear?note=2`);
    await page.waitForSelector('.bp-pop');
    check((await page.textContent('.bp-pop .bp-card__text')).startsWith('Product screenshot'), '?note=2 opens the page at pin 2');
    await page.goto(`${base}bookmarks/not-there-yet?new=1`);
    await page.waitForSelector('.bp-missing__box');
    check((await page.textContent('.bp-missing__box')).includes('Adding this bookmark'), 'a page opened before it is live says "Adding this bookmark…"');
    await page.close();
  }
  for (const width of [1440, 1920, 2560]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } });
    await page.goto(`${base}bookmarks/linear`);
    await page.waitForSelector('.bp-shot img.is-loaded');
    const r = await page.evaluate(() => {
      const b = document.querySelector('.bp-pic').getBoundingClientRect();
      return { w: b.width, mid: b.left + b.width / 2 - document.body.getBoundingClientRect().width / 2 };
    });
    check(r.w <= 960 && Math.abs(r.mid) < 2, `the picture is at most 960px wide and centred at ${width}`, JSON.stringify(r));
    await page.close();
  }
  const TEN = [NOTES[0], ...Array.from({ length: 10 }, (_, i) => ({ id: `c${i}`, text: `Close pin ${i + 1}`, date: '2026-12-07', x: 30 + (i % 4) * 1.5, y: 18 + Math.floor(i / 4) * 1.2 }))];
  for (const width of [360, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.addInitScript(seed(), NOTES);
    await page.goto(`${base}bookmarks/linear?owner=1`);
    await page.waitForSelector('.bp-pin');
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(wide <= 0, `bookmark page: no sideways scroll at ${width}`, `${wide}px too wide`);
    const small = await page.evaluate(() => [...document.querySelectorAll('.bp-dock a, .bp-dock button, .bp-mbar button')].map((b) => b.getBoundingClientRect()).filter((r) => r.height < 44).length);
    check(small === 0, `bookmark page: bar buttons 44px tall at ${width}`);
    await page.tap('.bp-dock [aria-label^="Notes"]');
    await page.waitForSelector('.bp-sheet .bp-row');
    check((await page.locator('.bp-sheet .bp-row').count()) === 4, `phone: Notes opens the list in a bottom sheet at ${width}`);
    await page.tap('.bp-sheet .bp-row >> nth=1');
    await page.waitForTimeout(700);
    check(await page.isVisible('.bp-mcard'), `phone: a note in the sheet jumps to its pin and shows it above the bar at ${width}`);
    await ctx.close();
  }
  for (const width of [360, 390]) {
    // Ten pins on nearly the same spot: about 28px each, none covering another.
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.addInitScript(seed(), TEN);
    await page.goto(`${base}bookmarks/linear`);
    await page.waitForSelector('.bp-pin');
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const rs = [...document.querySelectorAll('.bp-pin')].map((p) => p.getBoundingClientRect());
      let hit = 0;
      for (let i = 0; i < rs.length; i += 1)
        for (let j = i + 1; j < rs.length; j += 1) {
          const a = rs[i];
          const b = rs[j];
          if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) hit += 1;
        }
      return { n: rs.length, size: Math.round(rs[0].width), hit };
    });
    check(r.n === 10 && r.size === 28 && r.hit === 0, `phone: ten close pins are 28px and none covers another at ${width}`, JSON.stringify(r));
    await page.tap('.bp-pin >> nth=1');
    check((await page.textContent('.bp-mcard .bp-card__text')).startsWith('Close pin 2'), `phone: a close pin opens its own note at ${width}`);
    await ctx.close();
  }
  // The Visuals tab is locked: greyed with a lock, "Coming soon" on hover, never opens.
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-bar');
    const lock = page.locator('.segment.is-locked');
    check((await lock.count()) === 1 && (await lock.getAttribute('aria-disabled')) === 'true' && (await lock.textContent()).includes('Visuals'), 'Visuals tab: greyed, with a lock, aria-disabled');
    await lock.hover({ force: true });
    await page.waitForSelector('.locked-tip');
    check((await page.textContent('.locked-tip')) === 'Coming soon', 'Visuals tab: hover shows "Coming soon"');
    await lock.click({ force: true });
    await page.keyboard.press('4');
    await page.waitForTimeout(150);
    check(page.url().endsWith('#bookmarks') && !(await page.isVisible('[data-canvas]')), 'Visuals tab: a click or the 4 key never opens it', page.url());
    await page.goto(`${base}#visuals`);
    await page.waitForSelector('.soon');
    check((await page.textContent('.soon__title')) === 'Visuals is coming soon' && (await page.locator('[data-canvas]').count()) === 0, 'old #visuals link: a Coming soon page, no board');
    await page.click('.soon >> text=Components');
    await page.waitForSelector('.fgrid');
    check(page.url().endsWith('#components'), 'Coming soon: the Components button goes to Components', page.url());
    await page.goto(`${base}#visuals`);
    await page.click('.soon >> text=Browse Bookmarks');
    await page.waitForSelector('.bm-bar');
    check(page.url().endsWith('#bookmarks'), 'Coming soon: Browse Bookmarks goes to Bookmarks', page.url());
    await page.keyboard.press('ControlOrMeta+k');
    await page.waitForSelector('.swin.is-open');
    const goTo = await page.$$eval('.sgo__name', (els) => els.map((e) => e.textContent));
    check(goTo.length === 3 && !goTo.includes('Visuals'), 'search: no Visuals "Go to" card while it is locked', goTo.join(' | '));
    await page.close();
  }
  for (const width of [360, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`${base}#open-source`);
    await page.waitForSelector('.segment.is-locked');
    const nav = await page.evaluate(() => {
      const t = document.querySelector('.segments__track');
      const label = document.querySelector('.segment.is-locked .segment__label');
      return { fits: t.scrollWidth <= t.clientWidth, iconOnly: getComputedStyle(label).display === 'none', tabs: document.querySelectorAll('.segment').length };
    });
    check(nav.fits && nav.iconOnly && nav.tabs === 4, `phone: all four tabs fit, Visuals as a lock only, at ${width}`, JSON.stringify(nav));
    await page.tap('.segment.is-locked', { force: true });
    await page.waitForSelector('.locked-tip');
    const tip = await page.evaluate(() => { const r = document.querySelector('.locked-tip').getBoundingClientRect(); return { t: document.querySelector('.locked-tip').textContent, in: r.left >= 0 && r.right <= innerWidth }; });
    check(tip.t === 'Coming soon' && tip.in, `phone: a tap on the lock shows "Coming soon" on screen at ${width}`, JSON.stringify(tip));
    await ctx.close();
  }

  // Open Source: the Thumbnails / List switch remembers the choice.
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${base}#open-source`);
    await page.waitForSelector('.os-grid');
    check((await page.locator('.os-list').count()) === 0, 'Open Source: Thumbnails by default');
    // A card alone in its row keeps the column's width, on the left.
    const lone = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.os-section')[0].querySelectorAll('.os-card')].map((c) => c.getBoundingClientRect());
      const last = cards[cards.length - 1];
      return { w: Math.abs(last.width - cards[0].width) < 1, left: Math.abs(last.left - cards[0].left) < 1, alone: last.top > cards[0].top };
    });
    check(lone.w && lone.left && lone.alone, 'Open Source: a card alone in its row keeps its width, on the left', JSON.stringify(lone));
    await page.click('.os-switch [aria-label="List"]');
    await page.waitForSelector('.os-list');
    check((await page.evaluate(() => localStorage.getItem('trove:os-view'))) === 'list', 'Open Source: List is saved');
    await page.reload();
    await page.waitForSelector('.os-section');
    check((await page.locator('.os-list').count()) > 0 && (await page.getAttribute('.os-switch [aria-label="List"]', 'aria-checked')) === 'true', 'Open Source: List is still on after a reload');
    await page.click('.os-switch [aria-label="Thumbnails"]');
    await page.reload();
    await page.waitForSelector('.os-section');
    check((await page.locator('.os-grid').count()) > 0, 'Open Source: Thumbnails is remembered too');
    await page.click('.bm-pill >> text=Icons');
    check((await page.locator('.os-section').count()) === 1 && (await page.textContent('.os-section h3')) === 'Icons', 'Open Source: a category pill shows only that section');
    await ctx.close();
    // Storage that throws: the page still shows, and the switch still works.
    const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p2 = await ctx2.newPage();
    const errors = [];
    p2.on('pageerror', (e) => errors.push(String(e)));
    await p2.addInitScript(() => {
      Storage.prototype.getItem = () => { throw new Error('blocked'); };
      Storage.prototype.setItem = () => { throw new Error('blocked'); };
    });
    await p2.goto(`${base}#open-source`);
    await p2.waitForSelector('.os-grid');
    await p2.click('.os-switch [aria-label="List"]');
    await p2.waitForSelector('.os-list');
    check(errors.length === 0, 'Open Source: blocked storage breaks nothing', errors.join(' | '));
    await ctx2.close();
  }
  for (const width of [360, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.addInitScript(() => localStorage.setItem('trove:os-view', 'list'));
    await page.goto(`${base}#open-source`);
    await page.waitForSelector('.os-list');
    const r = await page.evaluate(() => ({
      labels: [...document.querySelectorAll('.os-switch__label')].every((l) => getComputedStyle(l).display === 'none'),
      tags: [...document.querySelectorAll('.os-row__tags')].every((l) => getComputedStyle(l).display === 'none'),
      wide: document.documentElement.scrollWidth <= innerWidth,
    }));
    check(r.labels && r.tags && r.wide, `phone: the switch shows icons only and the list drops tags, at ${width}`, JSON.stringify(r));
    await ctx.close();
  }

  // Components: balanced columns, chips 12px from the edges, never past the tile.
  for (const width of [1440, 1024, 768]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(`${base}#components`);
    await page.waitForSelector('.ftile');
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll('.ftile')];
      const cols = new Map();
      let chips = true;
      for (const t of tiles) {
        const b = t.getBoundingClientRect();
        cols.set(Math.round(b.left), Math.max(cols.get(Math.round(b.left)) || 0, b.bottom));
        const who = t.querySelector('.ftile__who').getBoundingClientRect();
        const brand = t.querySelector('.ftile__brand').getBoundingClientRect();
        const ok = (v) => Math.abs(v - 12) < 0.6;
        if (!ok(who.left - b.left) || !ok(b.right - brand.right) || !ok(b.bottom - who.bottom) || !ok(b.bottom - brand.bottom) || who.right > brand.left) chips = false;
      }
      const ends = [...cols.values()];
      const tallest = Math.max(...tiles.map((t) => t.getBoundingClientRect().height));
      return { spread: Math.round(Math.max(...ends) - Math.min(...ends)), tallest: Math.round(tallest), chips };
    });
    check(r.spread <= r.tallest && r.chips, `Components: columns within one tile of each other, chips 12px in, at ${width}`, JSON.stringify(r));
    await page.close();
  }

  // ---- Bookmarks balance ----
  // Folder tiles follow the cards' columns: 3 on desktop, 2 on tablets, 1 on phones;
  // the cards' 24px gap between them, 8px on phones.
  for (const [width, cols, gap] of [[1920, 3, 24], [1440, 3, 24], [1100, 3, 24], [768, 2, 24], [390, 1, 8], [360, 1, 8]]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-folders .bm-ftile');
    const r = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll('.bm-folders .bm-ftile')].map((t) => t.getBoundingClientRect());
      const row = tiles.filter((t) => Math.abs(t.top - tiles[0].top) < 1);
      const box = document.querySelector('.bm-folders').getBoundingClientRect();
      const below = tiles.find((t) => t.top > tiles[0].bottom);
      return {
        n: tiles.length,
        perRow: row.length,
        colGap: row.length > 1 ? Math.round(row[1].left - row[0].right) : null,
        rowGap: below ? Math.round(below.top - tiles[0].bottom) : null,
        fill: Math.round(row[row.length - 1].right - box.right),
      };
    });
    const want = Math.min(cols, r.n);
    check(r.perRow === want && (r.colGap === null || r.colGap === gap) && (r.rowGap === null || r.rowGap === gap) && (r.n < cols || r.fill === 0),
      `folder tiles: ${cols} per row, ${gap}px apart at ${width}`, JSON.stringify(r));
    await page.close();
  }

  // Page types with no bookmarks are hidden, on desktop and in the phone row; one chosen
  // from a link stays visible so it can be turned off.
  {
    const { PAGE_TYPES } = await server.ssrLoadModule('/src/lib/bookmarkFilters.js');
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-types .bm-pill');
    const desk = await page.evaluate(() => [...document.querySelectorAll('.bm-types.bm-desk .bm-pill')].map((b) => ({ text: b.textContent.trim(), zero: b.classList.contains('is-zero'), shown: b.getBoundingClientRect().width > 0 })));
    const zeros = desk.filter((c) => c.zero);
    check(zeros.length > 0 && zeros.every((c) => !c.shown) && desk.filter((c) => !c.zero).every((c) => c.shown), 'page types with 0 bookmarks are hidden on desktop', JSON.stringify(desk));
    const id = PAGE_TYPES.find(([, label]) => label === zeros[0]?.text)?.[0];
    await page.goto(`${base}?type=${id}#bookmarks`);
    await page.waitForSelector('.bm-types .bm-pill');
    const chosen = await page.evaluate(() => [...document.querySelectorAll('.bm-types.bm-desk .bm-pill[aria-pressed="true"]')].map((b) => b.getBoundingClientRect().width > 0));
    check(Boolean(id) && chosen.length === 1 && chosen[0], 'a chosen page type with 0 bookmarks stays visible', JSON.stringify({ id, chosen }));
    await page.close();
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
    const phone = await ctx.newPage();
    await phone.goto(`${base}#bookmarks`);
    await phone.waitForSelector('.bm-prow .bm-pill');
    const row = await phone.evaluate(() => [...document.querySelectorAll('.bm-prow .bm-pill')].map((b) => ({ text: b.textContent.trim(), zero: b.classList.contains('is-zero'), shown: b.getBoundingClientRect().width > 0 })));
    check(row.some((c) => c.zero) && row.every((c) => c.shown === !c.zero), 'page types with 0 bookmarks are hidden in the phone row', JSON.stringify(row));
    await ctx.close();
  }

  // Filters panel on desktop: tags two thirds, folders one third, folder rows full width
  // with the count at the right edge; the bar's count is hidden but keeps its room.
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-bar .bm-count');
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    const bar = () => page.evaluate(() => ({
      count: getComputedStyle(document.querySelector('.bm-bar .bm-count')).visibility,
      countBox: JSON.stringify(document.querySelector('.bm-bar .bm-count').getBoundingClientRect()),
      filters: document.querySelector('.bm-bar .bm-tbtn').getBoundingClientRect().left,
      height: document.querySelector('.bm-bar').getBoundingClientRect().height,
    }));
    const before = await bar();
    await page.locator('.bm-desk .bm-tbtn', { hasText: 'Filters' }).click();
    await page.waitForSelector('.bm-fpanel');
    await page.waitForTimeout(300);
    const open = await bar();
    const p = await page.evaluate(() => {
      const [tags, folders] = [...document.querySelectorAll('.bm-fpanel > .bm-fpanel__col')].map((c) => c.getBoundingClientRect());
      const panel = document.querySelector('.bm-fpanel');
      const pad = parseFloat(getComputedStyle(panel).paddingRight);
      const rows = [...panel.querySelectorAll('.bm-radio')].map((b) => {
        const r = b.getBoundingClientRect();
        const n = b.querySelector('.bm-radio__n').getBoundingClientRect();
        return { width: Math.round(r.width - folders.width), edge: Math.round(r.right - parseFloat(getComputedStyle(b).paddingRight) - n.right) };
      });
      return { ratio: +(tags.width / folders.width).toFixed(2), right: Math.round(panel.getBoundingClientRect().right - pad - folders.right), rows, foot: getComputedStyle(panel.querySelector('.bm-fpanel__foot [aria-live]')).visibility };
    });
    check(Math.abs(p.ratio - 2) < 0.02 && p.right === 0, 'Filters panel: tags two thirds, folders one third', JSON.stringify(p));
    check(p.rows.length > 1 && p.rows.every((r) => r.width === 0 && r.edge === 0), 'Filters panel: folder rows fill the column, count at the right edge', JSON.stringify(p.rows));
    check(open.count === 'hidden' && before.count === 'visible' && p.foot === 'visible', 'the bar\'s count is hidden while the panel is open; the panel\'s count shows', JSON.stringify({ before: before.count, open: open.count, foot: p.foot }));
    check(open.countBox === before.countBox && open.filters === before.filters && open.height === before.height, 'the bar does not move when its count hides', JSON.stringify({ before, open }));
    await page.locator('.bm-fpanel .bm-tbtn', { hasText: 'Done' }).click();
    check((await bar()).count === 'visible', 'the bar\'s count is back when the panel closes');
    // The Sort menu does not hide the count.
    await page.locator('.bm-desk .bm-tbtn', { hasText: /Most recent|Oldest|Sort/ }).click();
    check((await bar()).count === 'visible', 'the Sort menu leaves the count in view');
    await page.close();
  }

  // Search, option A ("quiet list"): keyboard, groups, no results, the Visuals lock.
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-bar');
    await page.keyboard.press('ControlOrMeta+k');
    await page.waitForSelector('.swin.is-open');
    await page.waitForFunction(() => document.activeElement?.classList.contains('sq__input'), null, { timeout: 2000 }).catch(() => {});
    const empty = await page.evaluate(() => ({
      focused: document.activeElement?.classList.contains('sq__input'),
      esc: document.querySelector('.sq__esc')?.textContent,
      groups: [...document.querySelectorAll('.sgroup__label > span:first-child')].map((e) => e.textContent),
      active: document.querySelector('.sgo__card.is-active .sgo__name')?.textContent,
      keys: document.querySelector('.skeys')?.textContent || '',
    }));
    check(empty.focused && empty.esc === 'Esc', 'search: opens with the input focused and an Esc hint', JSON.stringify(empty));
    check(empty.groups[0] === 'Go to' && empty.groups.includes('Popular tags') && empty.active === 'Bookmarks', 'search: just opened shows Go to (Bookmarks active) and popular tags', JSON.stringify(empty));
    check(empty.keys.includes('Move') && empty.keys.includes('Open') && empty.keys.includes('Show in Trove'), 'search: key hints show Move, Open and Show in Trove', empty.keys);
    await page.keyboard.type('pa');
    await page.waitForFunction(() => document.querySelector('.sgroup__label span')?.textContent === 'Bookmarks');
    const res = await page.evaluate(() => {
      const groups = [...document.querySelectorAll('.sgroup')].map((g) => ({
        name: g.querySelector('.sgroup__label span').textContent,
        rows: g.querySelectorAll('.srow').length,
        more: g.querySelector('.smore')?.textContent || null,
        thumbs: g.querySelectorAll('.srow .srow__thumb').length,
        hits: g.querySelectorAll('.srow__hit').length,
      }));
      return { groups, active: document.querySelectorAll('.swin .is-active').length, enter: document.querySelectorAll('.srow__enter').length };
    });
    const names = res.groups.map((g) => g.name);
    check(names.join('|') === 'Bookmarks|Components|Open Source', 'search: results grouped Bookmarks, Components, Open Source', names.join('|'));
    check(res.groups.every((g) => g.rows <= 3 && g.thumbs === g.rows && g.hits >= 1), 'search: up to 3 rows per group, each with a picture and the match marked', JSON.stringify(res.groups));
    const bm = res.groups.find((g) => g.name === 'Bookmarks');
    check(bm && bm.rows === 3 && /^Show all \d+ bookmarks/.test(bm.more || ''), 'search: a long group ends in "Show all N"', JSON.stringify(bm));
    check(res.active === 1 && res.enter === 1, 'search: one active row, with the ↵ hint', JSON.stringify(res));
    const activeName = () => page.evaluate(() => document.querySelector('.srow.is-active .srow__name, .smore.is-active')?.textContent);
    const first = await activeName();
    await page.keyboard.press('ArrowDown');
    const second = await activeName();
    await page.keyboard.press('ArrowUp');
    check(second !== first && (await activeName()) === first, 'search: Down and Up move the active row', `${first} → ${second}`);
    await page.keyboard.press('Tab');
    const tabbed = await page.evaluate(() => document.querySelector('.srow.is-active')?.closest('.sgroup').querySelector('.sgroup__label span').textContent);
    check(tabbed === 'Components' && (await page.evaluate(() => document.activeElement?.classList.contains('sq__input'))), 'search: Tab jumps to the next group, focus stays in the input', tabbed);
    await page.keyboard.press('Shift+Tab');
    check((await activeName()) === first, 'search: Shift+Tab goes back a group');
    // Enter opens the site in a new tab and closes search.
    const [popup] = await Promise.all([page.waitForEvent('popup'), page.keyboard.press('Enter')]);
    await popup.close();
    await page.waitForSelector('.swin', { state: 'detached' });
    check(true, 'search: Enter opens the active result and closes search');
    // Cmd/Ctrl+Enter shows it in Trove instead.
    await page.keyboard.press('ControlOrMeta+k');
    await page.waitForSelector('.swin.is-open');
    await page.waitForFunction(() => document.activeElement?.classList.contains('sq__input'));
    await page.keyboard.type('pa');
    await page.waitForFunction(() => document.querySelector('.sgroup__label span')?.textContent === 'Bookmarks');
    await page.keyboard.press('Tab');
    let popups = 0;
    page.on('popup', (p) => { popups += 1; p.close(); });
    await page.keyboard.press('ControlOrMeta+Enter');
    await page.waitForSelector('.swin', { state: 'detached' });
    await page.waitForTimeout(300);
    check(popups === 0 && page.url().includes('#components'), 'search: ⌘/Ctrl+Enter shows the result in Trove', page.url());
    // "Show all" expands the group in place.
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-bar');
    await page.keyboard.press('ControlOrMeta+k');
    await page.waitForSelector('.swin.is-open');
    await page.waitForFunction(() => document.activeElement?.classList.contains('sq__input'));
    await page.keyboard.type('pa');
    await page.waitForSelector('.smore');
    await page.click('.smore');
    const all = await page.evaluate(() => document.querySelector('.sgroup').querySelectorAll('.srow').length);
    check(all > 3 && (await page.locator('.sgroup').first().locator('.smore').count()) === 0, 'search: Show all lists the whole group', String(all));
    await page.fill('.sq__input', 'zzzz-nothing-like-this');
    await page.waitForSelector('.snone');
    const none = await page.evaluate(() => ({
      title: document.querySelector('.snone__title').textContent,
      chips: document.querySelectorAll('.snone .stag').length,
      keys: Boolean(document.querySelector('.skeys')),
      rows: document.querySelectorAll('.srow').length,
    }));
    check(none.title === 'No matches for “zzzz-nothing-like-this”' && none.chips === 5 && none.rows === 0, 'search: no results says "No matches for …" with the top 5 tags', JSON.stringify(none));
    check(!none.keys, 'search: no Move/Open key hints when nothing matches', JSON.stringify(none));
    await page.click('.snone .stag >> nth=0');
    await page.waitForSelector('.sq__chip');
    check((await page.locator('.srow').count()) > 0, 'search: a tag chip in the no-results state shows that tag\'s results');
    // Nothing from the locked Visuals tab.
    const visualNames = await page.evaluate(async () => {
      const { tabs } = await import('/src/data/references.js');
      const v = tabs.find((t) => t.id === 'visuals');
      return (v?.sections || []).flatMap((s) => [s.title, ...s.items.map((i) => i.name)]).slice(0, 6);
    });
    let leaked = [];
    for (const name of visualNames) {
      await page.fill('.sq__input', name);
      await page.waitForTimeout(150);
      const g = await page.$$eval('.sgroup__label span:first-child', (els) => els.map((e) => e.textContent));
      const hit = await page.$$eval('.srow__name', (els, n) => els.some((e) => e.textContent === n), name);
      if (g.includes('Visuals') || hit) leaked.push(name);
    }
    check(visualNames.length > 0 && leaked.length === 0, 'search: Visuals content never shows while it is locked', leaked.join(', '));
    await page.keyboard.press('Escape');
    await page.waitForSelector('.swin', { state: 'detached' });
    check(true, 'search: Esc closes it');
    await page.close();
  }
  for (const width of [360, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-bar');
    await page.tap('.nav-icon');
    await page.waitForSelector('.swin.is-open');
    await page.waitForTimeout(200);
    const sheet = await page.evaluate(() => {
      const r = document.querySelector('.swin').getBoundingClientRect();
      return { full: r.left === 0 && r.top === 0 && Math.round(r.width) === innerWidth && Math.round(r.height) === innerHeight, cancel: document.querySelector('.sq__cancel')?.textContent, keys: Boolean(document.querySelector('.skeys')), wide: document.documentElement.scrollWidth <= innerWidth };
    });
    check(sheet.full && sheet.cancel === 'Cancel' && !sheet.keys && sheet.wide, `phone: search is a full-screen sheet with Cancel at ${width}`, JSON.stringify(sheet));
    await page.tap('.sq__cancel');
    await page.waitForSelector('.swin', { state: 'detached' });
    check(true, `phone: Cancel closes search at ${width}`);
    await ctx.close();
  }

  // The intro shows once: full on the first visit, one line after, About Trove opens it again.
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const intro = () => page.evaluate(() => ({
      text: Boolean(document.querySelector('#intro-text')),
      toggle: document.querySelector('.intro__toggle')?.textContent || null,
      title: document.querySelector('.intro__title')?.firstChild?.textContent,
    }));
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-bar');
    const firstVisit = await intro();
    check(firstVisit.text && firstVisit.toggle === null, 'intro: the full intro on the first visit', JSON.stringify(firstVisit));
    await page.click('.segment >> text=Components');
    await page.waitForSelector('.fgrid');
    check((await intro()).text, 'intro: still full on other tabs during the first visit');
    const top1 = await page.evaluate(() => document.querySelector('.content').getBoundingClientRect().top);
    await page.reload();
    await page.waitForSelector('.fgrid');
    const back = await intro();
    const top2 = await page.evaluate(() => document.querySelector('.content').getBoundingClientRect().top);
    check(!back.text && back.toggle === 'About Trove' && back.title === 'Design references, sorted clearly', 'intro: one line with About Trove on a later visit', JSON.stringify(back));
    check(top1 - top2 > 60, 'intro: the grid moves up on a later visit', `${top1} → ${top2}`);
    for (const hash of ['#bookmarks', '#open-source']) {
      await page.goto(`${base}${hash}`);
      await page.waitForSelector('.bm-bar');
      check((await intro()).toggle === 'About Trove', `intro: one line on ${hash} too`);
    }
    await page.click('.intro__toggle');
    const opened = await intro();
    check(opened.text && opened.toggle === 'Hide' && (await page.getAttribute('.intro__toggle', 'aria-expanded')) === 'true', 'intro: About Trove opens the full intro, with Hide', JSON.stringify(opened));
    await page.click('.intro__toggle');
    check(!(await intro()).text, 'intro: Hide folds it back');
    await ctx.close();
    // Without storage every visit is a first visit, and nothing breaks.
    const blocked = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await blocked.addInitScript(() => {
      Storage.prototype.getItem = () => { throw new Error('blocked'); };
      Storage.prototype.setItem = () => { throw new Error('blocked'); };
    });
    const bp = await blocked.newPage();
    const errors = [];
    bp.on('pageerror', (e) => errors.push(e.message));
    for (let i = 0; i < 2; i += 1) {
      await bp.goto(`${base}#bookmarks`);
      await bp.waitForSelector('.bm-bar');
    }
    const blockedIntro = await bp.evaluate(() => ({ text: Boolean(document.querySelector('#intro-text')), toggle: Boolean(document.querySelector('.intro__toggle')) }));
    check(blockedIntro.text && !blockedIntro.toggle && errors.length === 0, 'intro: without storage it shows in full every time', JSON.stringify({ blockedIntro, errors }));
    await blocked.close();
  }

  // The intro (and the footer) start at the grid's left edge on every tab.
  for (const [hash, grid] of [['#bookmarks', '.bm-bar'], ['#open-source', '.bm-bar'], ['#components', '.bm-bar']]) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 900 } });
    await page.goto(`${base}${hash}`);
    await page.waitForSelector(grid);
    const r = await page.evaluate((sel) => ({
      intro: document.querySelector('.intro__title').getBoundingClientRect().left,
      footer: document.querySelector('.footer__meta').getBoundingClientRect().left,
      grid: document.querySelector(sel).getBoundingClientRect().left,
    }), grid);
    check(Math.abs(r.intro - r.grid) < 1 && Math.abs(r.footer - r.grid) < 1, `intro and footer line up with the grid on ${hash} at 1920`, JSON.stringify(r));
    await page.close();
  }

  // What's new: the page, one entry, the empty states and the dot on its links.
  {
    const updates = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../src/data/updates.json', import.meta.url), 'utf8'));
    const newest = updates.map((u) => u.date).sort().pop();
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('wn-init')) { sessionStorage.setItem('wn-init', '1'); localStorage.setItem('trove:intro-seen', '1'); } } catch { /* */ } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const dots = () => page.evaluate(() => ({
      intro: Boolean(document.querySelector('.intro__links .wn-dot')),
      footer: Boolean(document.querySelector('.footer__meta .wn-dot')),
      link: document.querySelector('.intro__links .wn-link')?.textContent.trim() || null,
      footLink: document.querySelector('.footer__meta .wn-link')?.textContent.trim() || null,
    }));
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-bar');
    const before = await dots();
    check(before.intro && before.footer && before.link === "What's new" && before.footLink === "What's new", "what's new: links with a blue dot on the intro line and in the footer before a visit", JSON.stringify(before));

    await page.click('.intro__links .wn-link');
    await page.waitForSelector('.wn-list');
    const list = await page.evaluate(() => ({
      path: location.pathname,
      title: document.querySelector('.wn-head h1')?.textContent,
      chips: [...document.querySelectorAll('.wn-chip')].map((c) => [c.firstChild.textContent, Number(c.querySelector('.wn-chip__n').textContent), c.getAttribute('aria-pressed')]),
      dates: [...document.querySelectorAll('.wn-entry time')].map((t) => t.getAttribute('datetime')),
      titles: [...document.querySelectorAll('.wn-title')].map((t) => t.textContent),
      fresh: document.querySelectorAll('.wn-entry .wn-new').length,
      active: document.querySelector('.segment[aria-current="page"]') ? 1 : 0,
    }));
    const kinds = ['bookmarks', 'components', 'open-source', 'site'];
    const counts = kinds.map((k) => updates.filter((u) => u.kind === k).length);
    check(list.path === '/whats-new' && list.title === "What's new" && list.active === 0, "what's new: the page opens at /whats-new, no tab active", JSON.stringify(list).slice(0, 200));
    check(JSON.stringify(list.chips.map((c) => c[0])) === JSON.stringify(['All', 'Bookmarks', 'Components', 'Open Source', 'Site'])
      && list.chips[0][1] === updates.length && list.chips.slice(1).every((c, i) => c[1] === counts[i]) && list.chips[0][2] === 'true',
      "what's new: chips All, Bookmarks, Components, Open Source, Site with their counts", JSON.stringify(list.chips));
    check(list.dates.length === updates.length && list.dates.every((d, i) => i === 0 || list.dates[i - 1] >= d), "what's new: every entry, newest first", list.dates.join(','));
    check(list.fresh > 0 && list.fresh < updates.length, "what's new: New on the recent entries only", String(list.fresh));
    const shown = await dots();
    check(!shown.footer, "what's new: the footer dot is gone once the page is open", JSON.stringify(shown));

    await page.click('.wn-chip >> text=Components');
    await page.waitForFunction(() => location.search === '?kind=components');
    const comp = await page.evaluate(() => [...document.querySelectorAll('.wn-kind')].map((k) => k.textContent));
    check(comp.length === counts[1] && comp.every((k) => k.startsWith('Components')), "what's new: a chip filters the list and goes into the URL", JSON.stringify(comp));
    await page.click('.wn-chip >> text=All');

    // One entry on its own page.
    const first = updates.slice().sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1))[0];
    await page.click('.wn-entry:first-child .wn-title a');
    await page.waitForSelector('.wn-one__title');
    const one = await page.evaluate(() => ({
      path: location.pathname,
      title: document.querySelector('.wn-one__title').textContent,
      back: document.querySelector('.wn-back')?.textContent,
      older: document.querySelector('.wn-pager__link--older')?.textContent || null,
      doc: document.title,
    }));
    check(one.path === `/whats-new/${first.id}` && one.title === first.title && one.back.includes("What's new") && one.older?.startsWith('Older'), "what's new: one entry on its own page with a back link and Older", JSON.stringify(one));
    await page.click('.wn-pager__link--older');
    await page.waitForFunction((id) => location.pathname !== `/whats-new/${id}`, first.id);
    check(/^\/whats-new\/[a-z0-9-]+$/.test(await page.evaluate(() => location.pathname)), "what's new: Older opens the next entry");
    await page.click('.wn-back');
    await page.waitForSelector('.wn-list');
    check((await page.evaluate(() => location.pathname)) === '/whats-new', "what's new: the back link returns to the list");
    await page.goto(`${base}whats-new/${first.id}`);
    await page.waitForSelector('.wn-one__title');
    check(true, "what's new: an entry's address opens it directly");

    // After the visit: no dot, also after a reload.
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-bar');
    const after = await dots();
    check(!after.intro && !after.footer && after.link === "What's new", "what's new: no dot after a visit", JSON.stringify(after));
    check((await page.evaluate(() => localStorage.getItem('trove:whats-new-seen'))) === newest, "what's new: the newest date seen is remembered", newest);
    // A newer entry brings the dot back.
    await page.evaluate(() => localStorage.setItem('trove:whats-new-seen', '2000-01-01'));
    await page.reload();
    await page.waitForSelector('.bm-bar');
    const again = await dots();
    check(again.intro && again.footer, "what's new: the dot comes back when a newer entry is added", JSON.stringify(again));
    check(errors.length === 0, "what's new: no page errors", errors.join(' | '));
    await ctx.close();

    // First visit: a quiet "See what's new" without the dot.
    const fresh = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await fresh.goto(`${base}#bookmarks`);
    await fresh.waitForSelector('.bm-bar');
    const firstLink = await fresh.evaluate(() => ({ text: document.querySelector('.intro__first .wn-link')?.textContent.trim(), dot: Boolean(document.querySelector('.intro .wn-dot')) }));
    check(firstLink.text === "See what's new" && !firstLink.dot, "what's new: the first visit gets a quiet link without the dot", JSON.stringify(firstLink));
    await fresh.close();

    // Without storage: the dot shows, nothing breaks.
    const blocked = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await blocked.addInitScript(() => {
      Storage.prototype.getItem = () => { throw new Error('blocked'); };
      Storage.prototype.setItem = () => { throw new Error('blocked'); };
    });
    const bp = await blocked.newPage();
    const berr = [];
    bp.on('pageerror', (e) => berr.push(e.message));
    await bp.goto(`${base}#bookmarks`);
    await bp.waitForSelector('.bm-bar');
    const bdot = await bp.evaluate(() => Boolean(document.querySelector('.footer__meta .wn-dot')));
    await bp.goto(`${base}whats-new`);
    await bp.waitForSelector('.wn-list');
    check(bdot && berr.length === 0, "what's new: without storage the dot shows and the page works", JSON.stringify({ bdot, berr }));
    await blocked.close();

    // Empty filter (no Open Source entries) and an empty log, from stand-in data.
    const stand = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await stand.addInitScript((list) => { window.__TROVE_UPDATES__ = list; }, updates.filter((u) => u.kind !== 'open-source'));
    const sp = await stand.newPage();
    await sp.goto(`${base}whats-new?kind=open-source`);
    await sp.waitForSelector('.wn-empty');
    const empty = await sp.evaluate(() => ({
      title: document.querySelector('.wn-empty__title')?.textContent,
      chip: document.querySelector('.wn-chip[aria-pressed="true"]')?.textContent,
      btn: document.querySelector('.wn-empty__btn')?.textContent,
      entries: document.querySelectorAll('.wn-entry').length,
    }));
    check(empty.title === 'No Open Source updates yet' && empty.chip === 'Open Source0' && empty.btn === 'Show all updates' && empty.entries === 0, "what's new: a chip with no entries shows the empty state", JSON.stringify(empty));
    await sp.click('.wn-empty__btn');
    await sp.waitForSelector('.wn-list');
    check((await sp.evaluate(() => location.search)) === '', "what's new: Show all updates goes back to All");
    await stand.close();
    const none = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await none.addInitScript(() => { window.__TROVE_UPDATES__ = []; });
    const np = await none.newPage();
    await np.goto(`${base}whats-new`);
    await np.waitForSelector('.wn-empty');
    const nothing = await np.evaluate(() => ({ title: document.querySelector('.wn-empty__title')?.textContent, chips: document.querySelectorAll('.wn-chip').length }));
    await np.goto(`${base}#bookmarks`);
    await np.waitForSelector('.bm-bar');
    const noDot = await np.evaluate(() => document.querySelectorAll('.wn-dot').length);
    check(nothing.title === 'Nothing here yet' && nothing.chips === 0 && noDot === 0, "what's new: an empty log says so, with no chips and no dot", JSON.stringify({ nothing, noDot }));
    await none.close();

    // No sideways scroll on phones: the list, one entry, the empty filter and the intro line.
    for (const width of [360, 390]) {
      const pc = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2 });
      await pc.addInitScript((list) => { window.__TROVE_UPDATES__ = list; try { localStorage.setItem('trove:intro-seen', '1'); } catch { /* */ } }, updates.filter((u) => u.kind !== 'open-source'));
      const pp = await pc.newPage();
      const wide = [];
      for (const path of ['whats-new', `whats-new/${updates.find((u) => u.bookmarks?.length > 1).id}`, 'whats-new?kind=open-source', '#bookmarks']) {
        await pp.goto(`${base}${path}`);
        await pp.waitForSelector(path.startsWith('#') ? '.bm-bar' : '.wn');
        await pp.waitForTimeout(200);
        const over = await pp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (over > 0) wide.push(`${path}: ${over}px`);
      }
      const line = await pp.evaluate(() => {
        const t = document.querySelector('.intro__name').getBoundingClientRect();
        const l = document.querySelector('.intro__links').getBoundingClientRect();
        return { own: l.top >= t.bottom - 1, right: l.right <= innerWidth };
      });
      check(wide.length === 0, `what's new: no sideways scroll at ${width}`, wide.join(', '));
      check(line.own && line.right, `what's new: the intro links take their own line at ${width}`, JSON.stringify(line));
      await pc.close();
    }
  }

  // ---- Random pick (option A) ----
  // The Random button left of Filters (a round dice-only button between Filters and the
  // page types on phones); a pick always from what the grid shows, never the same twice
  // in a row; "random pick from …" and Another one on the page; reduced motion; the
  // phone button's label and tip; no sideways scroll at 360 and 390.
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('trove:intro-seen', '1'); } catch { /* */ } });
    const page = await ctx.newPage();
    const pageFacts = () => page.evaluate(() => ({ id: decodeURIComponent(location.pathname.split('/').pop()), facts: document.querySelector('.bp-facts')?.textContent.replace(/\s+/g, ' ').trim(), search: location.search }));
    const shown = () => page.evaluate(() => [...document.querySelectorAll('.bm[data-key]')].map((el) => el.dataset.key.split('/').pop()));
    // One roll from the grid; `ms` is from the press to the page's address (the trove:navigate event).
    const rollOnce = async () => {
      await page.evaluate(() => {
        window.__rp = {};
        document.querySelector('[data-random="desk"]').addEventListener('pointerdown', () => { window.__rp.down = performance.now(); }, { once: true });
        window.addEventListener('trove:navigate', () => { window.__rp.nav = performance.now(); }, { once: true });
      });
      await page.locator('[data-random="desk"]').click();
      const rolling = await page.evaluate(() => document.querySelector('[data-random="desk"]')?.className || '');
      await page.waitForURL(/\/bookmarks\/[^/]+\?random=1/);
      const ms = await page.evaluate(() => window.__rp.nav - window.__rp.down);
      await page.waitForSelector('.bp-facts');
      return { ms, rolling };
    };

    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('[data-random="desk"]');
    const place = await page.evaluate(() => {
      const r = document.querySelector('[data-random="desk"]').getBoundingClientRect();
      const f = [...document.querySelectorAll('.bm-desk .bm-tbtn')].find((b) => b.textContent.includes('Filters')).getBoundingClientRect();
      return { left: r.right <= f.left, row: Math.abs(r.top - f.top) < 2, text: document.querySelector('[data-random="desk"]').textContent };
    });
    check(place.left && place.row && place.text === 'Random', 'random: the Random button sits left of Filters', JSON.stringify(place));
    await page.hover('[data-random="desk"]');
    await page.waitForTimeout(250);
    const tip = await page.evaluate(() => { const t = document.querySelector('.rp:not(.rp--compact) .rp-tip'); return { text: t.textContent, on: getComputedStyle(t).opacity === '1' }; });
    check(tip.on && tip.text === 'Random from all bookmarks', 'random: hover tip says what it picks from', JSON.stringify(tip));

    // From the top with no filter: picks come from every bookmark (inside folders too),
    // never the same twice in a row.
    const top = await page.evaluate(async () => {
      const { tabs } = await import('/src/data/references.js');
      const { bookmarksUnder } = await import('/src/lib/bookmarkFilters.js');
      return bookmarksUnder(tabs.find((t) => t.id === 'bookmarks')).map((it) => it.id);
    });
    const picks = [];
    const slow = [];
    let rolled = true;
    for (let k = 0; k < 8; k += 1) {
      await page.goto(`${base}#bookmarks`);
      await page.waitForSelector('[data-random="desk"]');
      const r = await rollOnce();
      if (!(r.ms >= 250 && r.ms <= 450)) slow.push(Math.round(r.ms));
      if (!/is-roll/.test(r.rolling)) rolled = false;
      picks.push((await pageFacts()).id);
    }
    check(picks.every((id) => top.includes(id)), 'random: every pick with no filter is a bookmark in Trove', JSON.stringify(picks.filter((id) => !top.includes(id))));
    check(picks.every((id, k) => k === 0 || id !== picks[k - 1]), 'random: never the same bookmark twice in a row', picks.join(' → '));
    check(rolled && slow.length === 0, 'random: the dice rolls, then the page opens about 300ms after the press', JSON.stringify({ rolled, slow }));
    const plain = await pageFacts();
    check(/ · random pick from all bookmarks$/.test(plain.facts), 'random: the page says "random pick from all bookmarks"', plain.facts);
    // With no filter a pick can land inside a folder: the pool lists the folders'
    // bookmarks last, so a random value near 1 picks one of them.
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('[data-random="desk"]');
    await page.evaluate(() => { try { sessionStorage.removeItem('trove:last-pick'); } catch { /* */ } window.__realRandom = Math.random; Math.random = () => 0.9999; });
    await rollOnce();
    const deep = await page.evaluate(() => ({ facts: document.querySelector('.bp-facts').textContent.replace(/\s+/g, ' ').trim()}));
    check(/ · in [^·]+ · /.test(deep.facts) && deep.facts.endsWith('random pick from all bookmarks'), 'random: a pick with no filter can be a bookmark inside a folder', deep.facts);
    await page.evaluate(() => { Math.random = window.__realRandom; });
    const motion = await page.evaluate(() => [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules]; } catch { return []; } }).find((r) => r.name === 'rp-tumble') ? 'found' : 'missing');
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('[data-random="desk"]');
    await page.locator('[data-random="desk"]').click();
    await page.waitForTimeout(60);
    const anim = await page.evaluate(() => { const d = document.querySelector('[data-random="desk"] .rp-dice'); const cs = getComputedStyle(d); return { name: cs.animationName, ms: parseFloat(cs.animationDuration) * 1000 }; });
    check(motion === 'found' && anim.name === 'rp-tumble' && anim.ms <= 300, 'random: one tumble of 300ms or less', JSON.stringify(anim));
    await page.waitForURL(/\/bookmarks\//);

    // A filter: Landing on (from the pill). Every pick and every Another one is a Landing page.
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-types');
    await page.locator('.bm-types .bm-pill', { hasText: /^Landing$/ }).click();
    await page.waitForTimeout(400);
    const landing = await shown();
    await page.hover('[data-random="desk"]');
    await page.waitForTimeout(250);
    const ltip = await page.evaluate(() => document.querySelector('.rp:not(.rp--compact) .rp-tip').textContent);
    check(ltip === 'Random from Landing', 'random: with Landing on, the tip says Random from Landing', ltip);
    const bad = [];
    const seq = [];
    for (let k = 0; k < 4; k += 1) {
      await page.goto(`${base}?type=landing#bookmarks`);
      await page.waitForSelector('[data-random="desk"]');
      await rollOnce();
      const f = await pageFacts();
      seq.push(f.id);
      if (!landing.includes(f.id) || !/^Landing · /.test(f.facts) || !/random pick from Landing$/.test(f.facts)) bad.push(f);
    }
    // Another one: the same set, a different bookmark each time, Back still goes to the grid.
    for (let k = 0; k < 8; k += 1) {
      const before = await pageFacts();
      await page.locator('.bp-another').click();
      await page.waitForFunction((id) => decodeURIComponent(location.pathname.split('/').pop()) !== id, before.id);
      await page.waitForSelector('.bp-facts');
      const f = await pageFacts();
      seq.push(f.id);
      if (!landing.includes(f.id) || !/^Landing · /.test(f.facts) || !/random pick from Landing$/.test(f.facts) || !/type=landing/.test(f.search)) bad.push(f);
    }
    check(bad.length === 0, 'random: every pick from Landing is a Landing page (grid and Another one)', JSON.stringify(bad));
    check(seq.every((id, k) => k === 0 || id !== seq[k - 1]), 'random: Another one never repeats the page it is on', seq.join(' → '));
    const another = await page.evaluate(() => { const b = document.querySelector('.bp-another').getBoundingClientRect(); const back = document.querySelector('.bp-back').getBoundingClientRect(); return { right: b.left > back.right + 200, top: Math.abs(b.top + b.height / 2 - (back.top + back.height / 2)) < 2, text: document.querySelector('.bp-another').textContent }; });
    check(another.right && another.top && another.text === 'Another one', 'random: Another one sits at the top right, level with Back', JSON.stringify(another));
    await page.locator('.bp-back').click();
    await page.waitForSelector('.bm-bar');
    check(/type=landing/.test(page.url()) && !page.url().includes('/bookmarks/'), 'random: Back from a pick returns to the filtered grid', page.url());

    // A folder: picks stay in it.
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-ftile');
    await page.locator('.bm-ftile').first().click();
    await page.waitForTimeout(400);
    const inFolder = await shown();
    const folderName = await page.evaluate(() => document.querySelector('.bm-crumbs__part.is-current').textContent);
    await rollOnce();
    const ff = await pageFacts();
    check(inFolder.includes(ff.id) && ff.facts.endsWith(`random pick from ${folderName}`) && /folder=/.test(ff.search), 'random: a pick inside a folder stays in that folder', JSON.stringify({ ff, folderName }));

    // Nothing shown: the button is off and says why.
    await page.goto(`${base}?tags=no-such-tag#bookmarks`);
    await page.waitForSelector('[data-random="desk"]');
    await page.hover('.rp:not(.rp--compact)');
    await page.waitForTimeout(250);
    const off = await page.evaluate(() => ({ disabled: document.querySelector('[data-random="desk"]').disabled, phone: document.querySelector('[data-random="phone"]').disabled, tip: document.querySelector('.rp:not(.rp--compact) .rp-tip').textContent }));
    check(off.disabled && off.phone && off.tip === 'Nothing to pick. Clear a filter.', 'random: with nothing shown the button is disabled', JSON.stringify(off));
    await ctx.close();

    // Reduced motion: no tumble, the button dims, and the page still opens.
    const rctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const rp = await rctx.newPage();
    await rp.goto(`${base}#bookmarks`);
    await rp.waitForSelector('[data-random="desk"]');
    await rp.locator('[data-random="desk"]').click();
    await rp.waitForTimeout(40);
    const reduced = await rp.evaluate(() => { const b = document.querySelector('[data-random="desk"]'); return { cls: b.className, anim: getComputedStyle(b.querySelector('.rp-dice')).animationName, opacity: +getComputedStyle(b).opacity, label: b.textContent }; });
    await rp.waitForURL(/\/bookmarks\/[^/]+\?random=1/, { timeout: 2000 });
    check(/is-dim/.test(reduced.cls) && reduced.anim === 'none' && reduced.opacity < 1, 'random: with reduced motion, no tumble, the button dims', JSON.stringify(reduced));
    await rp.waitForSelector('.bp-another');
    await rp.locator('.bp-another').click();
    await rp.waitForTimeout(40);
    const ranim = await rp.evaluate(() => getComputedStyle(document.querySelector('.bp-another .rp-dice')).animationName);
    check(ranim === 'none', 'random: with reduced motion, Another one does not tumble either', ranim);
    await rctx.close();

    // Phones: a round dice-only button between Filters and the page types, labelled
    // "Random bookmark", with a "Random" tip on hover and on a long press.
    for (const width of [360, 390]) {
      const mouse = await browser.newContext({ viewport: { width, height: 800 } });
      const mp = await mouse.newPage();
      await mp.goto(`${base}#bookmarks`);
      await mp.waitForSelector('[data-random="phone"]');
      const shape = await mp.evaluate(() => {
        const b = document.querySelector('[data-random="phone"]');
        const r = b.getBoundingClientRect();
        const f = [...document.querySelectorAll('.bm-ptools .bm-tbtn')].find((x) => x.textContent.includes('Filters')).getBoundingClientRect();
        const row = document.querySelector('.bm-prow').getBoundingClientRect();
        return { label: b.getAttribute('aria-label'), text: b.textContent.trim(), round: Math.abs(r.width - r.height) < 1 && parseFloat(getComputedStyle(b).borderRadius) >= r.height / 2, between: r.left >= f.right && r.right <= row.left, desk: getComputedStyle(document.querySelector('[data-random="desk"]').closest('.bm-desk')).display };
      });
      check(shape.label === 'Random bookmark' && shape.text === '' && shape.round && shape.between && shape.desk === 'none', `random: a round dice-only button between Filters and the page types at ${width}`, JSON.stringify(shape));
      await mp.hover('[data-random="phone"]');
      await mp.waitForTimeout(250);
      const htip = await mp.evaluate(() => { const b = document.querySelector('[data-random="phone"]'); const t = document.getElementById(b.getAttribute('aria-describedby')); const r = t.getBoundingClientRect(); return { text: t.textContent, role: t.getAttribute('role'), on: getComputedStyle(t).opacity === '1', inside: r.left >= 0 && r.right <= innerWidth }; });
      check(htip.text === 'Random' && htip.role === 'tooltip' && htip.on && htip.inside, `random: the phone button shows a Random tip on hover at ${width}`, JSON.stringify(htip));
      await mouse.close();

      const touch = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      const tp = await touch.newPage();
      await tp.goto(`${base}?type=landing#bookmarks`);
      await tp.waitForSelector('[data-random="phone"]');
      const wideGrid = await tp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      await tp.dispatchEvent('[data-random="phone"]', 'pointerdown', { pointerType: 'touch', isPrimary: true });
      await tp.waitForFunction(() => document.querySelector('.rp--compact')?.classList.contains('is-tip'), null, { timeout: 2000 }).catch(() => {});
      await tp.waitForTimeout(200);
      const ltipOn = await tp.evaluate(() => { const t = document.querySelector('.rp--compact .rp-tip'); return { on: getComputedStyle(t).opacity === '1', text: t.textContent }; });
      await tp.dispatchEvent('[data-random="phone"]', 'pointerup', { pointerType: 'touch', isPrimary: true });
      await tp.dispatchEvent('[data-random="phone"]', 'click');
      await tp.waitForTimeout(500);
      const stayed = !tp.url().includes('/bookmarks/');
      check(ltipOn.on && ltipOn.text === 'Random' && stayed, `random: a long press shows the Random tip and does not pick at ${width}`, JSON.stringify({ ...ltipOn, stayed }));
      await tp.locator('[data-random="phone"]').tap();
      await tp.waitForURL(/\/bookmarks\/[^/]+\?random=1/);
      await tp.waitForSelector('.bp-another--compact');
      await tp.waitForTimeout(300);
      const pg = await tp.evaluate(() => ({ label: document.querySelector('.bp-another--compact').getAttribute('aria-label'), facts: document.querySelector('.bp-facts').textContent.replace(/\s+/g, ' ').trim(), wide: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
      check(pg.label === 'Another one' && /^Landing · .*random pick from Landing$/.test(pg.facts), `random: phone pick from Landing with Another one in the top bar at ${width}`, JSON.stringify(pg));
      check(wideGrid <= 0 && pg.wide <= 0, `random: no sideways scroll at ${width} (grid and picked page)`, JSON.stringify({ wideGrid, page: pg.wide }));
      await touch.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
if (failed) {
  console.error(`${failed} check(s) failed`);
  process.exit(1);
}
