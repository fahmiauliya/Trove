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
//   - the Visuals board opens (top bar on top, 1px selection, a section from a tag pulls in
//     only loose matching images) and all four tabs fit at 360 and 390;
//   - Open Source: one list of white raised cards, categories in the sidebar or the phone menu,
//     a lone card keeps its width;
//   - Components: columns within one tile of each other, chips 12px from the edges;
//   - the footer starts at the grid's left edge on every tab;
//   - search (option A): keyboard (Up/Down, Enter, Cmd/Ctrl+Enter, Tab), groups of 3 with
//     "Show all N", the no-results state (top 5 tags, no key hints), and a
//     full-screen sheet with Cancel at 360 and 390;
//   - no intro on any tab, and the header row at the same height on every tab;
//   - Bookmarks balance: folder tiles in the cards' columns (3, 2, 1) and gaps (24px, 8px on
//     phones), page types with no bookmarks hidden (desktop and phone row), the Filters panel
//     2/3 tags and 1/3 folders with full-width folder rows, and the bar's count hidden but
//     in place while the panel is open;
//   - What's new: the list (chips with counts, newest first, New on recent entries), a chip
//     filter in the URL, one entry on its own page (back link, Older), the empty filter and
//     empty log states, the blue dot on the footer link before a visit and
//     gone after it (back when a newer entry is added, always shown without storage), and
//     no sideways scroll at 360 and 390.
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
    return { kind, ratio: +(b.width / b.height).toFixed(3), cover: cover === null ? null : +cover.toFixed(3), zoom, ok, gap, box: [b.left, b.width], img: img && [img.left, img.width], name: p.closest('.bm').querySelector('.bm__name-text').textContent };
  });

try {
  // Desktop: pills and the inline panel.
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${base}?tag=website#bookmarks`);
    await page.waitForSelector('.bm-bar');
    check(page.url().includes('tags=website') && !/[?&]tag=/.test(page.url()), 'old ?tag= link becomes ?tags=', page.url());
    // Page types with bookmarks read in ink and pass 4.5:1.
    // The page types in the top bar (below 1024px) read in ink on their grey track and pass 4.5:1.
    await page.setViewportSize({ width: 900, height: 900 });
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.topbar .ptypes');
    const full = await page.evaluate(() => {
      const track = getComputedStyle(document.querySelector('.ptypes__track')).backgroundColor;
      return [...document.querySelectorAll('.ptab')].map((el) => {
        const rgb = (v) => v.match(/[\d.]+/g).map(Number);
        const lum = ([r, g, b]) => {
          const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const cs = getComputedStyle(el);
        const fg = rgb(cs.color);
        const bg = el.getAttribute('aria-pressed') === 'true' ? [255, 255, 255] : rgb(track);
        const a = fg[3] ?? 1;
        const mixed = [0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a));
        const [l1, l2] = [lum(mixed), lum(bg)].sort((x, y) => y - x);
        return { text: el.textContent.trim(), ratio: (l1 + 0.05) / (l2 + 0.05) };
      });
    });
    check(full.length > 0 && full.every((c) => c.ratio >= 4.5), 'page types in the top bar pass 4.5:1', JSON.stringify(full.slice(0, 2)));
    // Desktop: the page types sit in the sidebar, the tabs and search in the top bar.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${base}?tag=website#bookmarks`);
    await page.waitForSelector('.bm-bar');
    const shell = await page.evaluate(() => {
      const vis = (sel) => { const el = document.querySelector(sel); return Boolean(el && el.getBoundingClientRect().width > 0); };
      return { side: vis('.bm-side'), types: vis('.topbar .ptypes'), tabs: vis('.topbar .segments'), search: vis('.topbar__search'), bar: vis('.bbar') };
    });
    check(shell.side && !shell.types && shell.tabs && shell.search && !shell.bar, 'desktop: page types in the sidebar, tabs and search in the top bar, no bottom bar', JSON.stringify(shell));
    await page.locator('.bm-side__item', { hasText: 'Other' }).click();
    check(page.url().includes('type=other'), 'page type goes into the URL', page.url());
    await page.locator('.bm-view .bm-tbtn', { hasText: 'Filters' }).click();
    await page.waitForSelector('.bm-fpanel');
    // Measure the chips at rest: no hover on the pill just clicked, colour fades done.
    await page.mouse.move(5, 5);
    await page.waitForTimeout(300);
    const chips = await page.evaluate(chipContrast, '.bm-view');
    check(chips.length >= 2 && chips.every((c) => c.text && c.ratio >= 4.5), 'selected chips readable on desktop', JSON.stringify(chips));
    await page.locator('.bm-fpanel .bm-tbtn', { hasText: 'Done' }).click();
    await page.keyboard.press('Escape');
    check(page.url().includes('tags=website') && !page.url().includes('type='), 'Esc turns off the filter added last', page.url());

    // Hover on a card: the shade, "See details" in the middle and Visit site at the top right.
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm');
    const tile = page.locator('.bm').nth(1);
    await tile.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    const rest = await tile.evaluate((el) => Number(getComputedStyle(el.querySelector('.bm__see')).opacity));
    const box = await tile.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(400);
    const hov = await tile.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const see = el.querySelector('.bm__see').getBoundingClientRect();
      const visit = el.querySelector('.bm__visit');
      const v = visit.getBoundingClientRect();
      return {
        see: Number(getComputedStyle(el.querySelector('.bm__see')).opacity),
        text: el.querySelector('.bm__see').textContent.trim(),
        mid: Math.abs(see.left + see.width / 2 - (r.left + r.width / 2)) < 1 && Math.abs(see.top + see.height / 2 - (r.top + r.height / 2)) < 1,
        visit: Number(getComputedStyle(visit).opacity),
        corner: Math.abs(r.right - v.right - 4) < 1 && Math.abs(v.top - r.top - 4) < 1,
        newTab: visit.target === '_blank',
      };
    });
    check(rest === 0 && hov.see === 1 && hov.text === 'See details' && hov.mid && hov.visit === 1 && hov.corner && hov.newTab, 'hover: "See details" in the middle, Visit site (new tab) at the top right', JSON.stringify({ rest, ...hov }));
    await page.mouse.move(5, 5);

    // Cards: every picture is 281:204 (the Figma tile). One that covers 2/3 of the card's height or
    // more (at full width, by its natural size) shows the page from its top: full
    // width at its own height (never zoomed), the first at the top, and never a grey
    // gap: below it the frame takes the page's bottom-edge colour. A lone picture
    // that covers less is zoomed by at most 1.5x, centred, the top still at the top.
    await page.evaluate(loadAllPictures);
    const pics = await page.evaluate(readPictures);
    const off = pics.filter((p) => Math.abs(p.ratio - 281 / 204) > 0.01 || !p.ok);
    const gaps = pics.filter((p) => p.gap);
    const kinds = [...new Set(pics.map((p) => p.kind))];
    const zoomed = pics.filter((p) => p.zoom > 1);
    check(pics.length > 10 && !off.length, `${pics.length} cards are 281:204 and show the page from the top: ${pics.length - zoomed.length} at full width, ${zoomed.length} short ones zoomed ${zoomed.map((p) => `${p.name} ${p.zoom.toFixed(2)}x`).join(', ') || '(none)'} (${kinds.join(', ')})`, JSON.stringify(off.slice(0, 3)));
    check(!gaps.length, 'no grey gap under a picture shorter than its card (the page\'s edge colour fills it)', JSON.stringify(gaps.slice(0, 3)));
    const wrongZoom = pics.filter((p) => p.cover !== null && p.cover >= 2 / 3 && p.zoom !== 1);
    check(!wrongZoom.length, 'only a lone picture covering less than 2/3 of its card is zoomed', JSON.stringify(wrongZoom.slice(0, 3)));
    // On the picture: the site's name at the top left and its page type at the bottom
    // left, 4px in; no New badge and no Save anywhere.
    const extra = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.bm')];
      const placed = cards.filter((c) => {
        const r = c.getBoundingClientRect();
        const n = c.querySelector('.bm__name-text')?.getBoundingClientRect();
        const t = c.querySelectorAll('.bm-tag');
        const tr = t[0]?.getBoundingClientRect();
        return n && tr && t.length === 1 && Math.abs(n.left - r.left - 4) < 1 && Math.abs(n.top - r.top - 4) < 1 && Math.abs(tr.left - r.left - 4) < 1 && Math.abs(r.bottom - tr.bottom - 4) < 1;
      }).length;
      return {
        cards: cards.length,
        placed,
        badge: document.querySelectorAll('.bm .card__new').length,
        save: [...document.querySelectorAll('.bm-view button, .bm-view [role="menuitem"]')].filter((b) => /^\s*(Save|Saved)\s*$/.test(b.textContent)).length,
      };
    });
    check(extra.cards === 32 && extra.placed === 32 && extra.badge === 0 && extra.save === 0, 'each card: name top left, page type bottom left; no New badge or Save; 32 on the page', JSON.stringify(extra));
    await page.close();
  }

  // Stand-in pictures in the first three cards, whatever the data holds, each white
  // with a dark "nav" bar in its top band:
  //   a. 960 × 400 (covers 0.56), nav from x 180 to 780: zoomed the full 1.5x;
  //   b. 960 × 400, logo at x 12 and nav ending 12px from the right: barely zoomed,
  //      and both stay inside the card;
  //   c. 960 × 500 (covers 0.70): not zoomed, at the top, the edge colour below.
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const stand = (w, h, bars) => sharp({ create: { width: w, height: h, channels: 3, background: '#ffffff' } })
      .composite(bars.map(([x0, x1]) => ({ input: { create: { width: x1 - x0, height: 24, channels: 3, background: '#222222' } }, left: x0, top: 24 })))
      .webp().toBuffer();
    const bodies = [await stand(960, 400, [[180, 780]]), await stand(960, 400, [[12, 80], [700, 948]]), await stand(960, 500, [[180, 780]])];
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
    check(c.ok && !c.gap && c.zoom === 1 && c.cover >= 2 / 3, 'a stand-in covering 0.70 is not zoomed: at the top, the edge colour below', JSON.stringify(c));
    await page.close();
  }

  // Columns: 3 from 1025px (also on wide screens, as in the design), 2 on tablets, 1 on phones.
  for (const [width, cols] of [[1920, 4], [1440, 4], [1100, 3], [768, 2], [390, 1]]) {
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
    await page.locator('.bm-view .bm-tbtn', { hasText: 'Filters' }).click();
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
      const card = page.locator('.bm').filter({ has: page.locator('.bm__name-text', { hasText: name }) }).first();
      // In the middle of the window, so the floating nav is never over the spot.
      await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(400);
      const pic = await card.locator('.bm__top').boundingBox();
      await page.mouse.move(pic.x + pic.width * 0.55, pic.y + 14, { steps: 4 });
      const r = await card.evaluate(async (el) => {
        const acts = el.querySelector('.bm__see');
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
      check(r.frames > 100 && r.off === 0 && r.moved === 0 && !r.title, `${engine.name()}: pointer still 5 s on ${name}: "See details" stays on every frame, the card doesn't move`, JSON.stringify(r));
      await page.mouse.move(2, 400);
      await page.waitForTimeout(500);
    }
    {
      // A hover that drops for a moment (here 60 ms off the card) doesn't blink the group.
      const card = page.locator('.bm').filter({ has: page.locator('.bm__name-text', { hasText: 'Wild Week' }) }).first();
      await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      const pic = await card.locator('.bm__top').boundingBox();
      await page.mouse.move(pic.x + pic.width * 0.55, pic.y + 14);
      await page.waitForTimeout(600);
      await card.evaluate((el) => {
        const acts = el.querySelector('.bm__see');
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
      check(min > 0.95, `${engine.name()}: a hover that drops for 60 ms doesn't blink "See details"`, `lowest opacity ${min}`);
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
    const name = await page.locator('.bm__name-text').nth(7).textContent();
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const before = await page.evaluate(() => ({ y: window.scrollY, href: location.href }));
    await card.click();
    await page.waitForSelector('.bp-intro h1');
    check(/\/bookmarks\/[^/?#]+$/.test(new URL(page.url()).pathname) && (await page.textContent('.bp-intro h1')) === name, 'a card opens its own page at /bookmarks/<id>', page.url());
    await page.click(':is(.bp-back) >> visible=true');
    await page.waitForSelector('.bm-grid');
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => ({ y: window.scrollY, href: location.href }));
    check(after.href === before.href && Math.abs(after.y - before.y) < 4, 'Back returns to the same filters and scroll spot', JSON.stringify({ before, after }));
    await page.close();
  }
  {
    // v2 head: Back, Donate + Submit, the name and site, Copy link, Visit site, the page
    // type and tags; no tabs or search in the top bar; the picture shows the top at 4:5.
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(`${base}bookmarks/linear`);
    await page.waitForSelector('.bp-shot img.is-loaded');
    const h = await page.evaluate(() => {
      const visit = document.querySelector('.bp-visit');
      const pic = document.querySelector('.bp-pic').getBoundingClientRect();
      return {
        top: [...document.querySelectorAll('.bp-top .v2-btn')].map((b) => b.textContent.trim()),
        visit: visit && { href: visit.getAttribute('href'), target: visit.target, rel: visit.rel, text: visit.textContent.trim() },
        copy: document.querySelector('.bp-copy')?.textContent.trim(),
        bar: !document.querySelector('.topbar .segments') && !document.querySelector('.topbar__search') && !document.querySelector('.bbar'),
        chips: [...document.querySelectorAll('.bp-chip')].map((c) => c.textContent),
        ratio: Math.round((pic.height / pic.width) * 100) / 100,
        width: Math.round(pic.width),
        seeFull: Boolean(document.querySelector('.bp-seefull')),
        switch: Boolean(document.querySelector('.bp-switch')),
        old: Boolean(document.querySelector('.bp-dock, .header')),
      };
    });
    check(h.top.join() === 'Back,Donate,Submit' && h.bar && !h.old, 'bookmark page v2: the top bar (Back, Donate, Submit; no tabs or search) and no old dock or header', JSON.stringify(h));
    check(Boolean(h.visit?.href?.startsWith('https://linear.app')), 'Visit site links to the site', JSON.stringify(h.visit));
    check(h.visit?.target === '_blank' && /noopener/.test(h.visit.rel) && h.visit.text === 'Visit site', 'Visit site opens in a new tab (noopener)', JSON.stringify(h.visit));
    check(h.chips[0] === 'Other' && h.chips.includes('Product'), 'the page type chip comes first, then the tags', JSON.stringify(h.chips));
    check(h.width === 800 && h.ratio === 1.25 && h.seeFull, 'the picture shows the top of the page in an 800px 4:5 box with "See full page"', JSON.stringify(h));
    check(!h.switch, 'no Note switch on a bookmark without notes (visitor)');
    await page.click('.bp-copy');
    await page.waitForSelector('.bp-toast');
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    check(clip === `${base}bookmarks/linear` && (await page.textContent('.bp-toast')).includes('Link copied'), 'Copy link copies the page link and says "Link copied"', clip);
    // The full-page view: opens from the button, Esc closes it (and stays on the page).
    await page.click('.bp-seefull');
    await page.waitForSelector('.bp-full');
    const f = await page.evaluate(() => {
      const r = document.querySelector('.bp-full__shot').getBoundingClientRect();
      return { w: Math.round(r.width), top: Math.round(r.top), focus: document.activeElement?.getAttribute('aria-label'), visit: document.querySelector('.bp-full a')?.getAttribute('href'), name: document.querySelector('.bp-full__name b')?.textContent, locked: document.documentElement.style.overflow };
    });
    check(f.w === 960 && f.top === 72 && f.visit?.startsWith('https://linear.app') && f.name === 'Linear' && f.locked === 'hidden', 'See full page opens the full view: the 960px capture under the site, Visit site and Close', JSON.stringify(f));
    check(/^Close/.test(f.focus || ''), 'the full view takes the focus on its Close button', f.focus);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    check((await page.locator('.bp-full').count()) === 0 && /\/bookmarks\/linear$/.test(new URL(page.url()).pathname), 'Esc closes the full view and stays on the page');
    check(await page.evaluate(() => document.activeElement?.classList.contains('bp-seefull')), 'the focus returns to "See full page"');
    await page.click('.bp-shot');
    await page.waitForSelector('.bp-full');
    await page.click('.bp-full__close');
    check((await page.locator('.bp-full').count()) === 0, 'a click on the picture opens the full view; Close closes it');
    await page.close();
  }
  {
    // Visitor with notes: the Note switch shows the note cards and the pins.
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(seed(), NOTES);
    await page.goto(`${base}bookmarks/linear`);
    await page.waitForSelector('.bp-shot img.is-loaded');
    const off = await page.evaluate(() => ({ sw: document.querySelector('.bp-switch')?.getAttribute('aria-checked'), cards: document.querySelectorAll('.bp-note').length, pins: document.querySelectorAll('.bp-pin').length }));
    check(off.sw === 'false' && off.cards === 0 && off.pins === 0, 'Note switch: off at first, no note card and no pins', JSON.stringify(off));
    await page.click('.bp-switch');
    await page.waitForSelector('.bp-pin');
    const v = await page.evaluate(() => ({
      sw: document.querySelector('.bp-switch').getAttribute('aria-checked'),
      cards: [...document.querySelectorAll('.bp-note')].map((n) => n.textContent),
      pins: document.querySelectorAll('.bp-pin').length,
      inside: [...document.querySelectorAll('.bp-pin')].every((p) => {
        const r = p.getBoundingClientRect();
        const s = document.querySelector('.bp-shot').getBoundingClientRect();
        return r.left >= s.left - 0.5 && r.right <= s.right + 0.5 && r.top >= s.top - 0.5;
      }),
      menus: document.querySelectorAll('[aria-label="Note actions"]').length,
    }));
    check(v.sw === 'true' && v.cards.length === 4 && v.cards[0].includes('Saved from the popup') && v.pins === 3, 'Note switch on: the note cards (the extension\'s note first) and 3 pins', JSON.stringify(v));
    check(v.inside, 'pins at the picture\'s edge stay inside it');
    check(v.menus === 0, 'visitor: no edit menu on the notes');
    await page.click('.bp-pin >> nth=0');
    check(await page.isVisible('.bp-pop .bp-card__text'), 'a pin opens its note in a card next to it');
    const label = async () => (await page.textContent('.bp-pop .bp-card__nav > span:first-child')).replace(/\s+/g, ' ').trim();
    check((await label()) === 'Pin 1 of 3', 'pin 1\'s card says "Pin 1 of 3"', await label());
    await page.click('[aria-label="Next note"]');
    check((await page.textContent('.bp-pop .bp-card__text')).startsWith('Product screenshot') && (await label()) === 'Pin 2 of 3', 'next goes to the following pin (Pin 2 of 3)', await label());
    await page.click('[aria-label="Next note"]');
    await page.click('[aria-label="Next note"]');
    check((await label()) === 'Pin 1 of 3', 'previous/next go round the pins');
    await page.keyboard.press('Escape');
    await page.click('.bp-note >> nth=3 >> .bp-note__pin');
    await page.waitForTimeout(700);
    check(await page.evaluate(() => document.querySelector('.bp-pin.is-sel')?.textContent === '3'), 'a pinned note\'s number selects its pin');
    await page.keyboard.press('Escape');
    await page.click('.bp-switch');
    check((await page.locator('.bp-note').count()) === 0 && (await page.locator('.bp-pin').count()) === 0, 'Note switch off again hides the cards and the pins');
    await page.close();
  }
  {
    // Owner (dev: ?owner=1): add, delete with Undo (the switch on).
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(seed(), NOTES);
    await page.goto(`${base}bookmarks/linear?owner=1`);
    await page.waitForSelector('.bp-shot img.is-loaded');
    await page.click('.bp-switch');
    await page.waitForSelector('.bp-pin');
    await page.evaluate(() => window.scrollTo(0, document.querySelector('.bp-shot').getBoundingClientRect().top + window.scrollY - 100));
    const shot = await page.locator('.bp-shot').boundingBox();
    await page.mouse.click(shot.x + shot.width * 0.5, shot.y + 400);
    await page.waitForSelector('.bp-pop textarea');
    check(await page.evaluate(() => document.activeElement?.tagName === 'TEXTAREA'), 'owner: a click on the picture opens a focused composer');
    await page.keyboard.type('A new note from the check');
    await page.keyboard.press('Meta+Enter');
    await page.waitForTimeout(300);
    check((await page.locator('.bp-pin').count()) === 4 && (await page.locator('.bp-note').count()) === 5, 'owner: ⌘↵ saves the note, its pin and its card appear');
    await page.click('.bp-pin >> nth=0');
    await page.click('.bp-pop [aria-label="Note actions"]');
    await page.click('.bp-menu >> text=Delete');
    check((await page.locator('.bp-pin').count()) === 3 && (await page.textContent('.bp-toast')).includes('Note deleted'), 'owner: Delete removes the note at once, with an Undo toast');
    await page.click('.bp-toast__undo');
    check((await page.locator('.bp-pin').count()) === 4, 'Undo brings the note back');
    await page.close();
  }
  {
    // Opened at a note (search's "Open at note"), a picture that fails, and a page that is not live yet.
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(seed(), NOTES);
    await page.goto(`${base}bookmarks/linear?note=2`);
    await page.waitForSelector('.bp-pop');
    check((await page.getAttribute('.bp-switch', 'aria-checked')) === 'true' && (await page.textContent('.bp-pop .bp-card__text')).startsWith('Product screenshot'), '?note=2 turns the Note switch on and opens pin 2');
    await page.route('**/previews/**', (r) => r.abort());
    await page.goto(`${base}bookmarks/linear`);
    await page.waitForSelector('.bp-pic.is-missing');
    check((await page.textContent('.bp-pic')).includes('Preview not available') && (await page.locator('.bp-seefull').count()) === 0, 'a picture that fails says "Preview not available", no See full page');
    await page.unroute('**/previews/**');
    await page.goto(`${base}bookmarks/not-there-yet?new=1`);
    await page.waitForSelector('.bp-missing__box');
    check((await page.textContent('.bp-missing__box')).includes('Adding this bookmark') && (await page.locator('.bp-back:visible').count()) === 1, 'a page opened before it is live says "Adding this bookmark…", with Back');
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
    await page.waitForSelector('.bp-shot img.is-loaded');
    const wide = async () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check((await wide()) <= 0, `bookmark page: no sideways scroll at ${width}`, `${await wide()}px too wide`);
    const lay = await page.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      return { col: Math.round(r('.bp-col').width), h1: Math.round(r('.bp-intro h1').top), stacked: r('.bp-actions').top > r('.bp-name').bottom - 1, tags: r('.bp-tags').top > r('.bp-switch').bottom - 1 };
    });
    check(lay.col === width - 32 && lay.h1 === 68 && lay.stacked && lay.tags, `phone: the 16px gutters, the name 68px down, the buttons under it and the tags under the switch at ${width}`, JSON.stringify(lay));
    await page.tap('.bp-switch');
    await page.waitForSelector('.bp-pin');
    check((await wide()) <= 0, `bookmark page with the Note switch on: no sideways scroll at ${width}`, `${await wide()}px too wide`);
    await page.tap('.bp-pin >> nth=1');
    await page.waitForTimeout(300);
    check(await page.isVisible('.bp-mcard'), `phone: a pin shows its note above the bar at ${width}`);
    await page.tap('.bp-mcard [aria-label="Close note"]');
    await page.tap('.bp-switch');
    await page.tap('.bp-seefull');
    await page.waitForSelector('.bp-full');
    const f = await page.evaluate(() => ({ w: Math.round(document.querySelector('.bp-full__shot').getBoundingClientRect().width), sw: document.querySelector('.bp-full').scrollWidth - window.innerWidth }));
    check(f.w === width && f.sw <= 0, `phone: the full view is edge to edge, no sideways scroll at ${width}`, JSON.stringify(f));
    await page.tap('.bp-full__close');
    check((await page.locator('.bp-full').count()) === 0, `phone: Close closes the full view at ${width}`);
    await ctx.close();
  }
  for (const width of [360, 390]) {
    // Ten pins on nearly the same spot: about 28px each, none covering another.
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.addInitScript(seed(), TEN);
    await page.goto(`${base}bookmarks/linear?note=c0`);
    await page.waitForSelector('.bp-pin');
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => {
      const rs = [...document.querySelectorAll('.bp-pin')].map((p) => p.getBoundingClientRect());
      let hit = 0;
      for (let i = 0; i < rs.length; i += 1)
        for (let j = i + 1; j < rs.length; j += 1) {
          const a = rs[i];
          const b = rs[j];
          if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) hit += 1;
        }
      return { n: rs.length, size: document.querySelector('.bp-pin:not(.is-sel)').offsetWidth, hit };
    });
    check(r.n === 10 && r.size === 28 && r.hit === 0, `phone: ten close pins are 28px and none covers another at ${width}`, JSON.stringify(r));
    await page.tap('[aria-label="Close note"]');
    await page.tap('.bp-pin >> nth=1');
    check((await page.textContent('.bp-mcard .bp-card__text')).startsWith('Close pin 2'), `phone: a close pin opens its own note at ${width}`);
    await ctx.close();
  }
  // The Visuals board is open (Figma "1 · Visuals board"): the tab opens it, the top bar
  // floats over it, selection lines are 1px with 6px handles, and a new section made
  // from a tag pulls in only the loose images that match (Figma flow H).
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-bar');
    check((await page.locator('.segment.is-locked').count()) === 0, 'Visuals tab: not locked');
    await page.keyboard.press('4');
    await page.waitForSelector('[data-canvas]');
    check(page.url().endsWith('#visuals') && (await page.isVisible('.topbar')), 'Visuals tab: the 4 key opens the board, top bar on top', page.url());
    await page.waitForTimeout(800);
    await page.getByText('Section', { exact: true }).first().click();
    await page.waitForSelector('.section__edit');
    check((await page.getAttribute('.section__edit', 'data-placeholder')) === 'Type a tag…', 'board: a new section asks "Type a tag…"');
    await page.keyboard.type('sky');
    await page.waitForTimeout(200);
    const match = await page.evaluate(() => ({ join: document.querySelectorAll('.is-tag-join').length, stay: document.querySelectorAll('.is-tag-stay').length, badge: document.querySelector('.tag-stay')?.textContent || '', note: document.querySelector('.tag-note')?.textContent || '' }));
    check(match.join >= 1 && match.stay >= 1 && /stays$/.test(match.badge) && /Enter to add$/.test(match.note), 'board: typing a tag rings loose matches and badges images that stay', JSON.stringify(match));
    const stayId = await page.getAttribute('.is-tag-stay', 'data-item-id');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(900);
    const after = await page.evaluate((stay) => {
      const sec = [...document.querySelectorAll('.citem--section')].find((s) => s.querySelector('.section__title')?.textContent.toLowerCase().includes('sky'));
      return { kids: sec ? sec.querySelectorAll('.citem--image').length : -1, stayMoved: sec ? !!sec.querySelector(`[data-item-id="${stay}"]`) : true, note: document.querySelector('.tag-note')?.textContent || '' };
    }, stayId);
    check(after.kids === match.join && !after.stayMoved && /joined .*⌘Z undo$/.test(after.note), 'board: Enter joins only the loose matches, the others stay', JSON.stringify(after));
    const sel = await page.evaluate(() => {
      const o = document.querySelector('.citem--section.is-selected .section__outline');
      const h = document.querySelector('.handle');
      return { line: o && getComputedStyle(o).strokeWidth, handle: h && getComputedStyle(h).width };
    });
    check(sel.line === '1px' && sel.handle === '6px', 'board: 1px selection line and 6px handles', JSON.stringify(sel));
    await page.close();
  }
  for (const width of [360, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`${base}#open-source`);
    await page.waitForSelector('.segments__track');
    const nav = await page.evaluate(() => {
      const t = document.querySelector('.segments__track');
      return { fits: t.scrollWidth <= t.clientWidth, tabs: document.querySelectorAll('.segment').length };
    });
    check(nav.fits && nav.tabs === 4, `phone: all four tabs fit at ${width}`, JSON.stringify(nav));
    await ctx.close();
  }

  // Open Source (Figma "Open Source — Desktop 1440" / "— Phone 390"): one list of
  // white raised cards on a #f9f9f9 page, 2 per row on desktop; categories in the
  // sidebar there and in a plain-text "All ⌄" menu on phones; no Thumbnails switch.
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    // The build writes /github-stars.json; here it is stood in for, and GitHub's API is not asked.
    await page.route('**/github-stars.json', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ stars: { 'radix-ui/primitives': 18432 } }) }));
    await page.route('https://api.github.com/**', (route) => route.fulfill({ status: 404, body: '{}' }));
    await page.goto(`${base}#open-source`);
    await page.waitForSelector('.os-items .os-item');
    const r = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.os-section')[0].querySelectorAll('.os-item')].map((c) => c.getBoundingClientRect());
      const card = getComputedStyle(document.querySelector('.os-item'));
      const desc = getComputedStyle(document.querySelector('.os-item__desc'));
      return {
        perRow: cards.filter((b) => Math.abs(b.top - cards[0].top) < 1).length,
        page: getComputedStyle(document.body).backgroundColor,
        card: card.backgroundColor,
        radius: card.borderRadius,
        raised: card.boxShadow !== 'none',
        oneLine: desc.whiteSpace === 'nowrap' && desc.textOverflow === 'ellipsis',
        src: document.querySelector('.os-item__meta')?.textContent,
        switch: document.querySelectorAll('.os-switch').length,
        side: document.querySelectorAll('.side-list .bm-side__item').length,
        menu: getComputedStyle(document.querySelector('.open-source .side-menu')).display,
      };
    });
    check(r.perRow === 2 && r.page === 'rgb(249, 249, 249)' && r.card === 'rgb(255, 255, 255)' && r.radius === '8px' && r.raised && r.oneLine && Boolean(r.src) && r.switch === 0 && r.side >= 3 && r.menu === 'none', 'Open Source: white raised cards 2 across on a #f9f9f9 page, one-line descriptions, no view switch, categories in the sidebar', JSON.stringify(r));
    await page.waitForTimeout(300);
    const meta = await page.evaluate(() => [...document.querySelectorAll('.os-item')].map((c) => ({ name: c.querySelector('.os-item__name').textContent, meta: c.querySelector('.os-item__meta').textContent, icons: c.querySelectorAll('.os-item__meta svg').length })));
    const radix = meta.find((m) => m.name === 'Radix Primitives');
    const shadcn = meta.find((m) => m.name === 'shadcn/ui');
    const craft = meta.find((m) => m.name === 'Crafting Apps');
    check(radix?.meta === 'radix-ui18.4k' && radix.icons === 2 && shadcn?.meta === 'shadcn-ui' && shadcn.icons === 1 && craft?.meta === 'getartcraft.com' && craft.icons === 0, 'Open Source: GitHub cards show the logo and owner, and the star icon with the count when it is known; other sites show the domain', JSON.stringify({ radix, shadcn, craft }));
    // While the counts load, a soft skeleton sits where they go; then they fade in.
    {
      const p2 = await ctx.newPage();
      await p2.route('**/github-stars.json', async (route) => {
        await new Promise((r) => setTimeout(r, 900));
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ stars: { 'radix-ui/primitives': 18432 } }) });
      });
      await p2.route('https://api.github.com/**', (route) => route.fulfill({ status: 404, body: '{}' }));
      await p2.goto(`${base}#open-source`);
      await p2.waitForSelector('.os-items .os-item');
      const early = await p2.locator('.os-item__skel').count();
      await p2.waitForTimeout(1400);
      const late = await p2.locator('.os-item__skel').count();
      const stars = await p2.locator('.os-item__stars').count();
      check(early > 0 && late === 0 && stars === 1, 'Open Source: a soft skeleton shows while star counts load, then the counts replace it', JSON.stringify({ early, late, stars }));
      await p2.close();
    }
    await page.click('.side-list .bm-side__item >> text=Icons');
    check((await page.locator('.os-section').count()) === 1 && (await page.textContent('.os-section h3')) === 'Icons', 'Open Source: a category in the sidebar shows only that section');
    await page.click('.side-list .bm-side__item >> text=All');
    check((await page.locator('.os-section').count()) > 1, 'Open Source: All shows every section again');
    const bgOf = () => page.evaluate(() => ({ body: getComputedStyle(document.body).backgroundColor, row: (() => { const on = document.querySelector('.bm-side__item[aria-pressed="true"]'); const t = document.querySelector('.bm-side__thumb'); const r = on?.getBoundingClientRect(); const q = t?.getBoundingClientRect(); return t && r && Math.abs(r.top - q.top) < 1 && Math.abs(r.height - q.height) < 1 ? getComputedStyle(t).boxShadow : 'none'; })() }));
    await page.click('.segment >> text=Components');
    await page.waitForSelector('.fgrid');
    const comp = await bgOf();
    await page.click('.segment >> text=Bookmarks');
    await page.waitForSelector('.bm-view .bm');
    const bm = await bgOf();
    const tile = await page.evaluate(() => getComputedStyle(document.querySelector('.bm-view .bm')).boxShadow);
    check([comp, bm].every((x) => x.body === 'rgb(249, 249, 249)' && x.row !== 'none') && tile !== 'none', 'Bookmarks and Components: the same #f9f9f9 page, the chosen sidebar row raised white, raised tiles', JSON.stringify({ comp, bm, tile }));
    // The sidebar's white row slides: halfway through, it sits between the old row and the new one.
    await page.mouse.move(0, 0);
    const from = await page.evaluate(() => document.querySelector('.bm-side__thumb').getBoundingClientRect().top);
    await page.click('.bm-side .bm-side__item >> nth=2');
    await page.waitForTimeout(90);
    const mid = await page.evaluate(() => document.querySelector('.bm-side__thumb').getBoundingClientRect().top);
    await page.waitForTimeout(500);
    const to = await page.evaluate(() => document.querySelector('.bm-side__item[aria-pressed="true"]').getBoundingClientRect().top);
    check(mid > from + 1 && mid < to - 1, 'sidebar: the chosen row slides to the new choice', JSON.stringify({ from, mid, to }));
    // Components tags work like Bookmarks' page types: one at a time, the whole list
    // always showing, a click on another tag switches, a click on the chosen one shows
    // all again, and no tag leads to an empty page.
    {
      await page.click('.segment >> text=Components');
      await page.waitForSelector('.fgrid .ftile');
      const rowsOf = () => page.evaluate(() => [...document.querySelectorAll('.side-list .bm-side__item')].map((b) => ({ label: b.querySelector('.bm-side__label').textContent, n: +b.querySelector('.bm-side__count').textContent, on: b.getAttribute('aria-pressed') === 'true' })));
      const all = await rowsOf();
      const label = (l) => page.locator('.side-list .bm-side__label').filter({ hasText: new RegExp(`^${l}$`) }).first();
      let wrong = [];
      for (const r of all.slice(1)) {
        await label(r.label).click();
        await page.waitForTimeout(150);
        const now = await rowsOf();
        const on = now.filter((x) => x.on).map((x) => x.label);
        const tiles = await page.locator('.fgrid .ftile').count();
        const empty = await page.locator('.content__empty').count();
        if (now.length !== all.length || on.length !== 1 || on[0] !== r.label || tiles !== r.n || empty) wrong.push(r.label);
      }
      const last = all[all.length - 1].label;
      await label(last).click();
      await page.waitForTimeout(150);
      const back = (await rowsOf()).filter((x) => x.on).map((x) => x.label);
      check(wrong.length === 0 && back.length === 1 && back[0] === 'All', 'Components: one tag at a time, the full list stays, another tag switches, the chosen one again shows all', JSON.stringify({ wrong, back }));
      await page.click('.segment >> text=Bookmarks');
      await page.waitForSelector('.bm-view .bm');
    }
    // Components cards look like Bookmark tiles: raised, white pills, the author's photo
    // only at rest and the name on hover.
    await page.click('.segment >> text=Components');
    await page.waitForSelector('.fgrid .ftile');
    await page.mouse.move(0, 0);
    await page.waitForTimeout(400);
    const rest = await page.evaluate(() => { const w = document.querySelector('.ftile__who'); return { w: Math.round(w.getBoundingClientRect().width), raised: getComputedStyle(document.querySelector('.ftile')).boxShadow !== 'none', name: getComputedStyle(w.querySelector('.ftile__chip-text')).opacity }; });
    await page.hover('.ftile >> nth=0');
    await page.waitForTimeout(450);
    const open = await page.evaluate(() => { const w = document.querySelector('.ftile__who'); return { w: Math.round(w.getBoundingClientRect().width), name: getComputedStyle(w.querySelector('.ftile__chip-text')).opacity }; });
    check(rest.raised && rest.w <= 22 && rest.name === '0' && open.w > 40 && open.name === '1', 'Components: raised cards; the author pill shows only the photo at rest and the name on hover', JSON.stringify({ rest, open }));
    await page.click('.segment >> text=Visuals');
    await page.waitForTimeout(300);
    check((await page.evaluate(() => getComputedStyle(document.body).backgroundColor)) !== 'rgb(249, 249, 249)', 'Visuals keeps its own board colour, not the grey page');
    await ctx.close();
  }
  for (const width of [360, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`${base}#open-source`);
    await page.waitForSelector('.os-items');
    const r = await page.evaluate(() => {
      const c = [...document.querySelectorAll('.os-item')].map((x) => x.getBoundingClientRect());
      return {
        cols: c.filter((b) => Math.abs(b.top - c[0].top) < 1).length,
        menu: getComputedStyle(document.querySelector('.open-source .side-menu')).display !== 'none',
        title: getComputedStyle(document.querySelector('.open-source .tab-head__title')).display === 'none',
        side: getComputedStyle(document.querySelector('.side-list')).display === 'none',
        wide: document.documentElement.scrollWidth <= innerWidth,
      };
    });
    check(r.cols === 1 && r.menu && r.title && r.side && r.wide, `phone: Open Source cards 1 per row, "All ⌄" in place of the title, no sideways scroll, at ${width}`, JSON.stringify(r));
    await page.click('.open-source .side-menu .bm-tbtn');
    await page.waitForSelector('.side-menu__pop');
    const items = await page.locator('.side-menu__pop .bm-menu__item').count();
    await page.click('.side-menu__pop .bm-menu__item >> text=Icons');
    const after = await page.evaluate(() => ({ btn: document.querySelector('.side-menu .bm-tbtn').textContent, n: document.querySelectorAll('.os-section').length, open: Boolean(document.querySelector('.side-menu__pop')) }));
    check(items >= 4 && after.btn === 'Icons' && after.n === 1 && !after.open, `phone: the category menu lists All and each category and picks one, at ${width}`, JSON.stringify({ items, after }));
    await ctx.close();
  }

  // Components: balanced columns, pills 4px from the edges, never past the tile; the right one is the logo only.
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
        const ok = (v) => Math.abs(v - 4) < 0.6;
        const bEl = t.querySelector('.ftile__brand');
        const nEl = t.querySelector('.ftile__new');
        // No creator: the left pill is already the site, so no second logo on the right.
        if (!bEl !== !('creator' in t.dataset)) chips = false;
        if (nEl) { const n = nEl.getBoundingClientRect(); if (!ok(n.left - b.left) || !ok(n.top - b.top) || Math.round(n.height) !== 22) chips = false; }
        if (!ok(who.left - b.left) || !ok(b.bottom - who.bottom)) chips = false;
        if (bEl) {
          const brand = bEl.getBoundingClientRect();
          if (!ok(b.right - brand.right) || !ok(b.bottom - brand.bottom) || who.right > brand.left || Math.round(brand.width) !== 22 || t.querySelector('.ftile__brand .ftile__chip-text')) chips = false;
        }
      }
      const ends = [...cols.values()];
      const tallest = Math.max(...tiles.map((t) => t.getBoundingClientRect().height));
      return { spread: Math.round(Math.max(...ends) - Math.min(...ends)), tallest: Math.round(tallest), chips };
    });
    check(r.spread <= r.tallest && r.chips, `Components: columns within one tile of each other, pills and New 4px in, logo-only on the right only with a creator, at ${width}`, JSON.stringify(r));
    await page.close();
  }

  // ---- Bookmarks balance ----
  // Folder cards: 220px wide, 16px apart on desktop and tablets; 2 per row, 12px apart,
  // on phones, where a long name ends in "…" on one line.
  for (const [width, per, gap] of [[1440, 0, 16], [768, 0, 16], [390, 2, 12], [360, 2, 12]]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-folders .bm-ftile');
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll('.bm-folders .bm-ftile')].map((t) => t.getBoundingClientRect());
      const row = tiles.filter((t) => Math.abs(t.top - tiles[0].top) < 1);
      const names = [...document.querySelectorAll('.bm-ftile__name')].map((n) => ({
        text: n.textContent,
        cut: n.scrollWidth > n.clientWidth + 0.5,
        ellipsis: getComputedStyle(n).textOverflow === 'ellipsis' && getComputedStyle(n).whiteSpace === 'nowrap',
        lines: Math.round(n.getBoundingClientRect().height / parseFloat(getComputedStyle(n).lineHeight)),
      }));
      return { n: tiles.length, perRow: row.length, width: Math.round(tiles[0].width), height: Math.round(tiles[0].height), colGap: row.length > 1 ? Math.round(row[1].left - row[0].right) : null, names };
    });
    const sizeOk = per ? r.perRow === Math.min(per, r.n) : r.width >= 180 && r.width <= 280;
    check(sizeOk && r.height === 64 && (r.colGap === null || r.colGap === gap) && r.names.every((n) => n.ellipsis && n.lines === 1),
      `folder cards: ${per ? `${per} per row` : '180px or wider'}, ${gap}px apart, names on one line at ${width}`, JSON.stringify(r));
    if (width === 360) check(r.names.some((n) => n.cut), 'folder cards at 360: a long folder name ends in "…"', JSON.stringify(r.names));
    await page.close();
  }

  // Page types in the top bar: All and the design's seven always (Ecommerce shows even
  // with no bookmarks, for its empty state); any other type only once it has
  // bookmarks; one chosen from a link always shows, so it can be turned off. On phones
  // the row scrolls sideways on its own; the page does not.
  {
    const { PAGE_TYPES } = await server.ssrLoadModule('/src/lib/bookmarkFilters.js');
    const core = ['Landing', 'Portfolio', 'Blog', 'Ecommerce', 'About Us', 'Career', 'Sign Up'];
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-side__item');
    const desk = await page.evaluate(() => [...document.querySelectorAll('.bm-side__item')].map((b) => ({ text: b.querySelector('.bm-side__label').textContent.trim(), zero: b.classList.contains('is-empty') })));
    const names = desk.map((d) => d.text);
    const extraZero = desk.filter((d) => d.zero && !core.includes(d.text));
    check(names[0] === 'All' && core.every((c) => names.includes(c)) && !extraZero.length, 'page types (desktop sidebar): All and the seven from the design, others only with bookmarks', JSON.stringify(desk));
    const hidden = PAGE_TYPES.find(([, label]) => !names.includes(label));
    if (hidden) {
      await page.goto(`${base}?type=${hidden[0]}#bookmarks`);
      await page.waitForSelector('.bm-side__item');
      const chosen = await page.evaluate(() => [...document.querySelectorAll('.bm-side__item[aria-pressed="true"] .bm-side__label')].map((b) => b.textContent.trim()));
      check(chosen.length === 1 && chosen[0] === hidden[1], 'a chosen page type with 0 bookmarks shows, so it can be turned off', JSON.stringify({ hidden, chosen }));
    }
    // One type at a time: a click picks it, a second click shows all again.
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-side__item');
    await page.locator('.bm-side__item', { hasText: 'Landing' }).click();
    await page.locator('.bm-side__item', { hasText: 'Portfolio' }).click();
    const one = new URL(page.url()).searchParams.get('type');
    await page.locator('.bm-side__item', { hasText: 'Portfolio' }).click();
    const none = new URL(page.url()).searchParams.get('type');
    check(one === 'portfolio' && none === null, 'page types: one at a time; clicking the chosen one again shows all', JSON.stringify({ one, none }));
    await page.close();
    for (const width of [360, 390]) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });
      const phone = await ctx.newPage();
      await phone.goto(`${base}#bookmarks`);
      await phone.waitForSelector('.ptypes .ptab');
      const row = await phone.evaluate(() => {
        const el = document.querySelector('.ptypes');
        const r = el.getBoundingClientRect();
        const top = document.querySelector('.topbar__right').getBoundingClientRect();
        return { scrolls: el.scrollWidth > el.clientWidth, edge: Math.round(r.left) === 0 && Math.round(r.right) === innerWidth, below: r.top >= top.bottom, wide: document.documentElement.scrollWidth - innerWidth };
      });
      check(row.scrolls && row.edge && row.below && row.wide <= 0, `phone: page types in their own row under the buttons, scrolling sideways edge to edge, at ${width}`, JSON.stringify(row));
      await ctx.close();
    }
  }

  // Filters panel on desktop: tags two thirds, folders one third, folder rows full width
  // with the count at the right edge; the bar's count is hidden but keeps its room.
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${base}?type=landing#bookmarks`);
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
    await page.locator('.bm-view .bm-tbtn', { hasText: 'Filters' }).click();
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
    await page.locator('.bm-view .bm-tbtn', { hasText: /Most recent|Oldest|Sort/ }).click();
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
    await page.tap('.bbar__search');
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

  // No intro on any tab (Figma, 16 Dec): the sidebar and the list come first, so
  // switching tabs never moves the page.
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const seen = [];
    for (const hash of ['#bookmarks', '#components', '#open-source']) {
      await page.goto(`${base}${hash}`);
      await page.waitForSelector('.bm-bar');
      seen.push([hash, await page.locator('.intro').count(), Math.round(await page.evaluate(() => document.querySelector('.bm-bar').getBoundingClientRect().top))]);
    }
    check(seen.every(([, n]) => n === 0), 'intro: none on Bookmarks, Components or Open Source', JSON.stringify(seen));
    check(new Set(seen.map(([, , t]) => t)).size === 1, 'intro: the header row sits at the same height on every tab', JSON.stringify(seen));
    await page.close();
  }

  // The intro (and the footer) start at the layout's left edge on every tab (Bookmarks has no intro).
  for (const [hash, grid] of [['#bookmarks', '.bm-bar'], ['#open-source', '.bm-layout'], ['#components', '.bm-layout']]) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 900 } });
    await page.goto(`${base}${hash}`);
    await page.waitForSelector(grid);
    const r = await page.evaluate((sel) => ({
      intro: document.querySelector('.intro__title')?.getBoundingClientRect().left ?? document.querySelector(sel).getBoundingClientRect().left,
      // With a sidebar (Bookmarks, Components, Open Source) the footer sits in it on desktop, so there is none under the grid.
      footer: document.querySelector('.footer__meta').getClientRects().length ? document.querySelector('.footer__meta').getBoundingClientRect().left : null,
      grid: document.querySelector(sel).getBoundingClientRect().left,
    }), grid);
    check(Math.abs(r.intro - r.grid) < 1 && (r.footer === null || Math.abs(r.footer - r.grid) < 1), `intro and footer line up with the grid on ${hash} at 1920`, JSON.stringify(r));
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
      footer: Boolean(document.querySelector('.footer__meta .wn-dot')),
      footLink: document.querySelector('.footer__meta .wn-link')?.textContent.trim() || null,
    }));
    await page.goto(`${base}#components`);
    await page.waitForSelector('.bm-bar');
    const before = await dots();
    check(before.footer && before.footLink === "What's new", "what's new: the footer link has a blue dot before a visit", JSON.stringify(before));

    await page.click('.bm-side__meta .wn-link');
    await page.waitForSelector('.wn-list');
    const list = await page.evaluate(() => ({
      path: location.pathname,
      title: document.querySelector('.wn-head h1')?.textContent,
      chips: [...document.querySelectorAll('.wn-layout .side-list .bm-side__item')].map((c) => [c.querySelector('.bm-side__label').textContent, Number(c.querySelector('.bm-side__count').textContent), c.getAttribute('aria-pressed')]),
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
      "what's new: the sidebar lists All, Bookmarks, Components, Open Source, Site with their counts", JSON.stringify(list.chips));
    check(list.dates.length === updates.length && list.dates.every((d, i) => i === 0 || list.dates[i - 1] >= d), "what's new: every entry, newest first", list.dates.join(','));
    check(list.fresh > 0 && list.fresh < updates.length, "what's new: New on the recent entries only", String(list.fresh));
    const shown = await dots();
    check(!shown.footer, "what's new: the footer dot is gone once the page is open", JSON.stringify(shown));

    await page.click('.wn-layout .side-list .bm-side__item >> text=Components');
    await page.waitForFunction(() => location.search === '?kind=components');
    const comp = await page.evaluate(() => [...document.querySelectorAll('.wn-kind')].map((k) => k.textContent));
    check(comp.length === counts[1] && comp.every((k) => k.startsWith('Components')), "what's new: a chip filters the list and goes into the URL", JSON.stringify(comp));
    await page.click('.wn-layout .side-list .bm-side__item >> text=All');

    // One entry on its own page.
    const first = updates.slice().sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1))[0];
    await page.click('.wn-entry:first-child .wn-title a');
    await page.waitForSelector('.wn-one__title');
    const one = await page.evaluate(() => ({
      path: location.pathname,
      title: document.querySelector('.wn-one__title').textContent,
      back: document.querySelector('.topbar__back')?.textContent,
      shell: [...document.querySelectorAll('.topbar .v2-btn')].map((b) => b.textContent.trim()).join() + (document.querySelector('.topbar .segments') ? '+tabs' : '') + (document.querySelector('.topbar__search') ? '+search' : '') + (document.querySelector('.header') ? '+old' : ''),
      older: document.querySelector('.wn-pager__link--older')?.textContent || null,
      doc: document.title,
    }));
    check(one.path === `/whats-new/${first.id}` && one.title === first.title && one.back === 'Back' && one.shell === 'Back,Donate,Submit' && one.older?.startsWith('Older'), "what's new: one entry on its own page in the v2 shell (Back, Donate, Submit in the top bar, no tabs or search) with Older", JSON.stringify(one));
    await page.click('.wn-pager__link--older');
    await page.waitForFunction((id) => location.pathname !== `/whats-new/${id}`, first.id);
    check(/^\/whats-new\/[a-z0-9-]+$/.test(await page.evaluate(() => location.pathname)), "what's new: Older opens the next entry");
    await page.click('.topbar__back');
    await page.waitForSelector('.wn-list');
    check((await page.evaluate(() => location.pathname)) === '/whats-new', "what's new: Back returns to the list");
    const listShell = await page.evaluate(() => ({ top: [...document.querySelectorAll('.topbar .v2-btn')].map((b) => b.textContent.trim()), bar: Boolean(document.querySelector('.topbar .segments')), search: Boolean(document.querySelector('.topbar__search')), old: Boolean(document.querySelector('.header')), footer: Boolean(document.querySelector('.footer')) }));
    check(listShell.top.join() === 'Back,Donate,Submit' && !listShell.bar && !listShell.search && !listShell.old && listShell.footer, "what's new: the list in the v2 shell (no tabs or search in the top bar), no old header", JSON.stringify(listShell));
    // On desktop the list has the sidebar, and Back in the top bar in place of the mark
    // with no second Back in the page; Back goes home.
    const deskBack = await page.evaluate(() => ({
      backs: [...document.querySelectorAll('a, button')].filter((e) => e.textContent.trim() === 'Back' && e.getClientRects().length).map((e) => e.className),
      logo: Boolean(document.querySelector('.topbar__logo')?.getClientRects().length),
    }));
    check(deskBack.backs.length === 1 && deskBack.backs[0].includes('topbar__back') && !deskBack.logo, "what's new: on desktop the list has one Back, in the top bar in place of the mark", JSON.stringify(deskBack));
    await page.click('.topbar__back');
    await page.waitForFunction(() => location.hash === '#bookmarks');
    check((await page.evaluate(() => location.pathname)) === '/', "what's new: Back on the list goes to the Bookmarks home");
    // A path with no page: the 404 page in the same shell; Browse Bookmarks goes home.
    await page.goto(`${base}no-such-page`);
    await page.waitForSelector('.soon--missing');
    const nf = await page.evaluate(() => ({ title: document.querySelector('.soon__title')?.textContent, top: [...document.querySelectorAll('.topbar .v2-btn')].map((b) => b.textContent.trim()).join(), bar: Boolean(document.querySelector('.topbar .segments')), footer: Boolean(document.querySelector('.footer')), doc: document.title }));
    check(nf.title === 'This page isn’t in Trove' && nf.top === 'Back,Donate,Submit' && !nf.bar && nf.footer && nf.doc === 'Page not found · Trove', '404: a missing path shows the 404 page in the v2 shell', JSON.stringify(nf));
    await page.click('.soon--missing >> text=Browse Bookmarks');
    await page.waitForSelector('.bm-bar');
    check((await page.evaluate(() => location.pathname + location.hash)) === '/#bookmarks', '404: Browse Bookmarks goes to the Bookmarks home');
    await page.goto(`${base}whats-new/${first.id}`);
    await page.waitForSelector('.wn-one__title');
    check(true, "what's new: an entry's address opens it directly");

    // After the visit: no dot, also after a reload.
    await page.goto(`${base}#components`);
    await page.waitForSelector('.bm-bar');
    const after = await dots();
    check(!after.footer && after.footLink === "What's new", "what's new: no dot after a visit", JSON.stringify(after));
    check((await page.evaluate(() => localStorage.getItem('trove:whats-new-seen'))) === newest, "what's new: the newest date seen is remembered", newest);
    // A newer entry brings the dot back.
    await page.evaluate(() => localStorage.setItem('trove:whats-new-seen', '2000-01-01'));
    await page.reload();
    await page.waitForSelector('.bm-bar');
    const again = await dots();
    check(again.footer, "what's new: the dot comes back when a newer entry is added", JSON.stringify(again));
    check(errors.length === 0, "what's new: no page errors", errors.join(' | '));
    await ctx.close();

    // Without storage: the dot shows, nothing breaks.
    const blocked = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await blocked.addInitScript(() => {
      Storage.prototype.getItem = () => { throw new Error('blocked'); };
      Storage.prototype.setItem = () => { throw new Error('blocked'); };
    });
    const bp = await blocked.newPage();
    const berr = [];
    bp.on('pageerror', (e) => berr.push(e.message));
    await bp.goto(`${base}#components`);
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
      chip: document.querySelector('.wn-layout .side-list .bm-side__item[aria-pressed="true"]')?.textContent,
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
    const nothing = await np.evaluate(() => ({ title: document.querySelector('.wn-empty__title')?.textContent, chips: document.querySelectorAll('.wn-layout .side-list, .wn-layout .side-tabs').length }));
    await np.goto(`${base}#components`);
    await np.waitForSelector('.bm-bar');
    const noDot = await np.evaluate(() => document.querySelectorAll('.wn-dot').length);
    check(nothing.title === 'Nothing here yet' && nothing.chips === 0 && noDot === 0, "what's new: an empty log says so, with no chips and no dot", JSON.stringify({ nothing, noDot }));
    await none.close();

    // No sideways scroll on phones: the list, one entry, and the empty filter.
    for (const width of [360, 390]) {
      const pc = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2 });
      await pc.addInitScript((list) => { window.__TROVE_UPDATES__ = list; try { localStorage.setItem('trove:intro-seen', '1'); } catch { /* */ } }, updates.filter((u) => u.kind !== 'open-source'));
      const pp = await pc.newPage();
      const wide = [];
      for (const path of ['whats-new', `whats-new/${updates.find((u) => u.bookmarks?.length > 1).id}`, 'whats-new?kind=open-source', '#components']) {
        await pp.goto(`${base}${path}`);
        await pp.waitForSelector(path.startsWith('#') ? '.bm-bar' : '.wn');
        await pp.waitForTimeout(200);
        const over = await pp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (over > 0) wide.push(`${path}: ${over}px`);
      }
      check(wide.length === 0, `what's new: no sideways scroll at ${width}`, wide.join(', '));
      await pc.close();
    }
  }

  // ---- v2 home: the top bar on desktop, the bottom bar below 1024px ----
  // Desktop: the tabs and search sit in the top bar, which stays at the top while the
  // page scrolls; every tab can be reached from it and search opens.
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.topbar .segment');
    await page.mouse.wheel(0, 1200);
    await page.waitForTimeout(300);
    const top = await page.evaluate(() => ({ pos: getComputedStyle(document.querySelector('.topbar')).position, y: Math.round(document.querySelector('.topbar .segments').getBoundingClientRect().top), side: getComputedStyle(document.querySelector('.bm-side')).position }));
    check(top.pos === 'fixed' && top.y >= 0 && top.y <= 20 && top.side === 'sticky', 'desktop: the top bar stays at the top and the sidebar stays in view while scrolling', JSON.stringify(top));
    for (const [name, hash] of [['Components', '#components'], ['Open Source', '#open-source'], ['Bookmarks', '#bookmarks']]) {
      await page.locator('.topbar .segment').getByText(name, { exact: false }).first().click();
      await page.waitForTimeout(250);
      check(page.url().endsWith(hash), `top bar: ${name} is reachable at 1440`, page.url());
    }
    await page.click('.topbar__search');
    await page.waitForSelector('.swin.is-open');
    check(true, 'top bar: the search button opens search at 1440');
    await page.keyboard.press('Escape');
    await page.close();
  }
  // Below 1024px the bar is fixed at the bottom with no box behind it, at least 12px
  // from each side on phones, and every tab can be reached from it at every width.
  for (const width of [900, 390, 360]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: width < 641 ? 2 : 1 });
    await ctx.addInitScript(() => { try { localStorage.setItem('trove:intro-seen', '1'); } catch { /* */ } });
    const page = await ctx.newPage();
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bbar .segment');
    await page.waitForTimeout(300);
    const bar = await page.evaluate(() => {
      const row = document.querySelector('.bbar__row').getBoundingClientRect();
      const bbar = document.querySelector('.bbar');
      const kids = [...document.querySelectorAll('.bbar__row > *')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
      const left = Math.min(...kids.map((r) => r.left));
      const right = Math.max(...kids.map((r) => r.right));
      const tabs = [...document.querySelectorAll('.bbar .segment')]
        .filter((e) => e.getBoundingClientRect().width > 0)
        .map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: (e.textContent || e.getAttribute('aria-label') || '').trim() }; });
      return {
        position: getComputedStyle(bbar).position,
        bg: getComputedStyle(bbar).backgroundColor,
        bottomGap: innerHeight - row.bottom,
        left, right: innerWidth - right,
        tabs,
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    check(bar.position === 'fixed' && bar.bottomGap >= 8 && bar.bottomGap <= 32, `bar: fixed at the bottom at ${width}`, JSON.stringify({ p: bar.position, g: bar.bottomGap }));
    check(bar.bg === 'rgba(0, 0, 0, 0)' || bar.bg === 'transparent', `bar: no box behind it at ${width}`, bar.bg);
    check(bar.left >= 12 && bar.right >= 12, `bar: at least 12px each side at ${width}`, JSON.stringify({ l: bar.left, r: bar.right }));
    check(bar.tabs.length >= 4 && bar.tabs.every((t) => t.l >= 0 && t.r <= width), `bar: all four tabs on screen at ${width}`, JSON.stringify(bar.tabs));
    check(bar.over <= 0, `bar: no sideways scroll at ${width}`, String(bar.over));
    for (const [name, hash] of [['Components', '#components'], ['Open Source', '#open-source'], ['Bookmarks', '#bookmarks']]) {
      await page.locator('.bbar .segment').getByText(name, { exact: false }).first().click();
      await page.waitForTimeout(250);
      check(page.url().endsWith(hash), `bar: ${name} is reachable at ${width}`, page.url());
    }
    await page.click('.bbar__search');
    await page.waitForTimeout(400);
    const searching = await page.evaluate(() => !!document.querySelector('[role="dialog"], .search, .search-panel'));
    check(searching, `bar: the search button opens search at ${width}`);
    await page.keyboard.press('Escape');
    await ctx.close();
  }

  // Pagination: 32 a page, the page in the link, Previous and Next off at the ends,
  // back to page 1 when the filters change.
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('trove:intro-seen', '1'); } catch { /* */ } });
    const page = await ctx.newPage();
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm');
    const first = await page.evaluate(() => ({
      cards: document.querySelectorAll('.bm-view .bm').length,
      total: parseInt(document.querySelector('.ptypes .ptab .ptab__count, .ptypes .ptab span:last-child')?.textContent || '0', 10),
      pager: !!document.querySelector('nav.pager'),
      prev: document.querySelector('.pager__step')?.disabled,
      current: document.querySelector('.pager__num[aria-current="page"]')?.textContent,
      nums: [...document.querySelectorAll('.pager__num, .pager__gap')].map((e) => e.textContent.trim()),
    }));
    check(first.cards === 32, 'pager: 32 bookmarks on a page', String(first.cards));
    check(first.pager && first.prev === true && first.current === '1', 'pager: at the end of the list, on page 1, Previous off', JSON.stringify(first));
    const last = first.nums.filter((n) => /^\d+$/.test(n)).map(Number).pop();
    await page.click('.pager__step:last-child');
    await page.waitForTimeout(1000); // smooth scroll back up a 32-card page
    check(new URL(page.url()).searchParams.get('page') === '2', 'pager: Next goes to ?page=2', page.url());
    const topNow = await page.evaluate(() => document.querySelector('.bm-view').getBoundingClientRect().top);
    check(topNow > -200, 'pager: a new page starts at the top of the list', String(topNow));
    await page.goto(`${base}?page=${last}#bookmarks`);
    await page.waitForSelector('.pager');
    const end = await page.evaluate(() => ({
      cards: document.querySelectorAll('.bm-view .bm').length,
      next: [...document.querySelectorAll('.pager__step')].pop().disabled,
      current: document.querySelector('.pager__num[aria-current="page"]')?.textContent,
      footer: !!document.querySelector('.footer, footer'),
    }));
    check(end.next === true && end.current === String(last) && end.cards >= 1 && end.cards <= 32 && end.footer, 'pager: the last page has Next off and the footer below', JSON.stringify(end));
    await page.goto(`${base}?page=999#bookmarks`);
    await page.waitForSelector('.pager');
    const clamp = await page.evaluate(() => document.querySelector('.pager__num[aria-current="page"]')?.textContent);
    check(clamp === String(last), 'pager: a page past the end shows the last page', clamp);
    await page.goto(`${base}?page=2#bookmarks`);
    await page.waitForSelector('.pager');
    await page.locator('.bm-side__item').nth(1).click();
    await page.waitForTimeout(300);
    check(!new URL(page.url()).searchParams.get('page'), 'pager: a new filter goes back to page 1', page.url());
    await ctx.close();
  }

  // An empty filter: says so and offers all bookmarks.
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${base}?type=ecommerce#bookmarks`);
    await page.waitForSelector('.bm-bar');
    await page.waitForTimeout(300);
    const empty = await page.evaluate(() => ({
      text: document.querySelector('.bm-empty2')?.textContent || '',
      pager: !!document.querySelector('nav.pager'),
    }));
    if (empty.text) {
      check(/No Ecommerce pages yet/.test(empty.text) && !empty.pager, 'empty: "No Ecommerce pages yet", no pages', JSON.stringify(empty));
      await page.getByRole('button', { name: 'Show all bookmarks' }).click();
      await page.waitForSelector('.bm-view .bm');
      check(!new URL(page.url()).searchParams.get('type'), 'empty: Show all bookmarks clears the filter', page.url());
    } else {
      check(true, 'empty: Ecommerce has bookmarks now, skipped');
    }
    await page.close();
  }

  // The Donate window: a centred window on desktop, a sheet on phones; Esc, a click
  // outside, X and Maybe later each close it; focus stays inside and goes back.
  for (const width of [1440, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('trove:intro-seen', '1'); } catch { /* */ } });
    const page = await ctx.newPage();
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.topbar');
    const open = async () => {
      await page.getByRole('button', { name: 'Donate' }).click();
      await page.waitForSelector('.win[role="dialog"]');
      await page.waitForTimeout(600);
    };
    const isOpen = () => page.evaluate(() => !!document.querySelector('.win[role="dialog"]'));
    await open();
    const shape = await page.evaluate(() => {
      const w = document.querySelector('.win').getBoundingClientRect();
      const box = document.querySelector('.win-root').getBoundingClientRect();
      const btn = [...document.querySelectorAll('.win button, .win a')].find((e) => /Buy me a coffee/.test(e.textContent));
      return {
        left: w.left - box.left, right: box.right - w.right, bottom: box.bottom - w.bottom, width: w.width,
        title: document.querySelector('.win h2')?.textContent,
        modal: document.querySelector('.win').getAttribute('aria-modal'),
        coffee: btn ? (btn.tagName === 'A' ? 'link' : btn.disabled ? 'disabled' : 'enabled') : 'none',
      };
    });
    check(shape.title === 'Support Trove' && shape.modal === 'true', `donate: opens with its title at ${width}`, JSON.stringify(shape));
    check(shape.coffee === 'disabled' || shape.coffee === 'link', `donate: Buy me a coffee is off until its link is set at ${width}`, shape.coffee);
    if (width > 640) check(Math.abs(shape.left - shape.right) <= 2 && Math.round(shape.width) === 400, 'donate: a centred 400px window on desktop', JSON.stringify(shape));
    else check(Math.abs(shape.bottom) <= 1 && shape.left <= 1 && shape.right <= 1, 'donate: a bottom sheet on phones', JSON.stringify(shape));
    // Focus stays inside.
    for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
    check(await page.evaluate(() => !!document.activeElement.closest('.win')), `donate: focus stays inside at ${width}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    const back = await page.evaluate(() => document.activeElement?.textContent?.trim());
    check(!(await isOpen()) && back === 'Donate', `donate: Esc closes it and focus goes back to Donate at ${width}`, back);
    await open();
    await page.mouse.click(5, 5);
    await page.waitForTimeout(250);
    check(!(await isOpen()), `donate: a click outside closes it at ${width}`);
    await open();
    await page.getByRole('button', { name: 'Close' }).click();
    await page.waitForTimeout(250);
    check(!(await isOpen()), `donate: X closes it at ${width}`);
    await open();
    await page.getByRole('button', { name: 'Maybe later' }).click();
    await page.waitForTimeout(250);
    check(!(await isOpen()), `donate: Maybe later closes it at ${width}`);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `donate: no sideways scroll at ${width}`);
    await ctx.close();
  }

  // The Submit window: the empty form, a missing name and a wrong link, sending, thanks.
  for (const width of [1440, 360]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('trove:intro-seen', '1'); } catch { /* */ } });
    const page = await ctx.newPage();
    let fetched = 0;
    page.on('request', (r) => { if (['POST', 'PUT'].includes(r.method())) fetched++; });
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.topbar');
    await page.getByRole('button', { name: 'Submit' }).click();
    await page.waitForSelector('#suggest-name');
    await page.waitForTimeout(250);
    check(await page.evaluate(() => document.activeElement?.id === 'suggest-name'), `submit: opens with the name field focused at ${width}`);
    const send = () => page.locator('.win').getByRole('button', { name: /^Send/ }).click();
    await send();
    const blank = await page.evaluate(() => ({
      text: document.querySelector('.win').textContent,
      nameBad: document.querySelector('#suggest-name').getAttribute('aria-invalid'),
      linkBad: document.querySelector('#suggest-link').getAttribute('aria-invalid'),
    }));
    check(blank.nameBad === 'true' && blank.linkBad === 'true' && /site’s name/.test(blank.text), `submit: an empty form shows what is missing at ${width}`, JSON.stringify({ n: blank.nameBad, l: blank.linkBad }));
    await page.fill('#suggest-name', 'Linear');
    await page.fill('#suggest-link', 'linear.app');
    await send();
    const wrong = await page.evaluate(() => ({
      text: document.querySelector('.win').textContent,
      nameBad: document.querySelector('#suggest-name').getAttribute('aria-invalid'),
      linkBad: document.querySelector('#suggest-link').getAttribute('aria-invalid'),
    }));
    check(wrong.linkBad === 'true' && wrong.nameBad !== 'true' && wrong.text.includes('Please add a full link, like https://linear.app'), `submit: a wrong link says how to fix it at ${width}`, JSON.stringify({ n: wrong.nameBad, l: wrong.linkBad }));
    await page.fill('#suggest-link', 'https://linear.app');
    await page.fill('#suggest-note', 'Nice motion on the home page.');
    await send();
    await page.waitForTimeout(100);
    const sending = await page.evaluate(() => document.querySelector('.win .is-busy')?.textContent?.trim());
    check(sending === 'Sending…', `submit: shows Sending… at ${width}`, sending);
    await page.waitForSelector('text=Thanks!', { timeout: 5000 });
    const thanks = await page.evaluate(() => document.querySelector('.win').textContent);
    check(/Your suggestion is in/.test(thanks), `submit: thanks once sent at ${width}`);
    check(fetched === 0, `submit: nothing is sent anywhere yet at ${width}`, String(fetched));
    check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `submit: no sideways scroll at ${width}`);
    await page.locator('.win').getByRole('button', { name: 'Done' }).click();
    await page.waitForTimeout(250);
    check(!(await page.evaluate(() => !!document.querySelector('.win'))), `submit: Done closes it at ${width}`);
    await page.getByRole('button', { name: 'Submit' }).click();
    await page.waitForSelector('#suggest-name');
    check((await page.inputValue('#suggest-name')) === '' && (await page.inputValue('#suggest-link')) === '', `submit: opens empty again after thanks at ${width}`);
    await page.keyboard.press('Escape');
    await ctx.close();
  }

  // No sideways scroll at 360 on the home, a filter and the last page.
  {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const wide = [];
    for (const path of ['#bookmarks', '?type=landing#bookmarks', '?page=999#bookmarks', '?type=ecommerce#bookmarks']) {
      await page.goto(`${base}${path}`);
      await page.waitForSelector('.bm-bar');
      await page.waitForTimeout(250);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (over > 0) wide.push(`${path}: ${over}px`);
    }
    check(wide.length === 0, 'v2 home: no sideways scroll at 360', wide.join(', '));
    await ctx.close();
  }
  // Per page: a dropdown beside the page numbers, 32 by default; picking 48 shows that
  // many cards, writes ?per, and is remembered on the next visit; phones have it too.
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-view .bm');
    const count = () => page.evaluate(() => document.querySelectorAll('.bm-view .bm').length);
    const first = await count();
    await page.selectOption('.bm-pagerow .perpage__select', '48');
    await page.waitForTimeout(250);
    const after = await count();
    const url = await page.evaluate(() => new URL(location.href).searchParams.get('per'));
    const checked = await page.locator('.bm-pagerow .perpage__select').inputValue();
    const side = await page.locator('.bm-side .perpage').count();
    await page.goto(`${base}#bookmarks`);
    await page.waitForSelector('.bm-view .bm');
    const kept = await count();
    check(first === 32 && after === 48 && url === '48' && checked === '48' && kept === 48 && side === 0,
      'Per page: 32 by default, 48 after picking it, in ?per, kept on the next visit, not in the sidebar', JSON.stringify({ first, after, url, checked, kept, side }));
    const phone = await ctx.newPage();
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.goto(`${base}?per=64#bookmarks`);
    await phone.waitForSelector('.bm-view .bm');
    const p = await phone.evaluate(() => ({ cards: document.querySelectorAll('.bm-view .bm').length, row: !!document.querySelector('.bm-pagerow .perpage') }));
    check(p.cards === 64 && p.row, 'Per page: ?per=64 shows 64 cards and the control sits by the page numbers on phones', JSON.stringify(p));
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
