// Browser test: loads the extension unpacked in Chromium, opens real sites and walks
// every popup state against the in-memory fake GitHub (no token, nothing sent to
// GitHub). Screenshots of each state and the saved files go to the output folder.
//
//   npm run test:e2e -- --out <dir>
//
// Chromium only lets captureVisibleTab run for the tab whose toolbar button was
// clicked (activeTab). A script can't click that button, so the test loads a copy of
// the extension that also has <all_urls>; the shipped manifest keeps activeTab only.

import { chromium } from 'playwright';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fakeGitHub, fileText, TOKEN } from './fake-github.mjs';
import { BOOKMARKS_PATH } from '../lib/core.js';

const argv = process.argv.slice(2);
const arg = (name, def) => (argv.includes(`--${name}`) ? argv[argv.indexOf(`--${name}`) + 1] : def);
const OUT = resolve(arg('out', join(tmpdir(), 'trove-extension-e2e')));
const BRANCH = 'bookmark-test';
mkdirSync(OUT, { recursive: true });

const src = resolve(new URL('..', import.meta.url).pathname);
const work = mkdtempSync(join(tmpdir(), 'trove-ext-'));
const extDir = join(work, 'extension');
// Never copy a real config.local.json (the owner's token) into the test extension.
cpSync(src, extDir, { recursive: true, filter: (p) => !p.includes(`${sep}test`) && !p.endsWith('config.local.json') });
const configFile = join(extDir, 'config.local.json');
const manifest = JSON.parse(readFileSync(join(extDir, 'manifest.json'), 'utf8'));
manifest.host_permissions = [...manifest.host_permissions, '<all_urls>'];
writeFileSync(join(extDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

// The real tree, plus one subfolder so stepping into folders can be tested.
const tree = JSON.parse(fileText);
tree.find((n) => n.id === 'website-reference').children.unshift({ type: 'folder', id: 'icons', name: 'Icons', children: [] });
// Two bookmarks already in Trove with a saved screenshot and no tall picture, like Active
// Theory, Cartier and Time Re:imagined were: re-saving them must add the tall picture.
const RESAVE = ['https://resave.test/work', 'https://resave-cut.test/lobby'];
for (const url of RESAVE) tree.push({ type: 'bookmark', id: new URL(url).hostname.split('.')[0], name: `Old ${new URL(url).hostname}`, url, tags: ['3D'], edge: '#000000' });
const oldShot = readFileSync(new URL('../icons/icon-16.png', import.meta.url)).toString('base64');
const gh = fakeGitHub({
  branch: BRANCH,
  text: `${JSON.stringify(tree, null, 2)}\n`,
  files: { 'public/previews/resave-test-work.webp': oldShot, 'public/previews/resave-cut-test-lobby.webp': oldShot },
});
// holdPatch: a promise the commit's last step (moving the branch) waits for; abortPatch drops it.
const net = { offline: false, patchDelay: 0, holdPatch: null, patchSeen: false, abortPatch: false };

let failures = 0;
const ok = (cond, msg) => {
  if (!cond) {
    failures += 1;
    console.log(`✗ ${msg}`);
  } else console.log(`✓ ${msg}`);
};

const context = await chromium.launchPersistentContext(join(work, 'profile'), {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1280, height: 800 },
  // The real window matches the viewport: captureVisibleTab grabs the window, so a
  // smaller default window would hand the popup only the left part of a 1280px page.
  // A tiny disk cache keeps the throwaway profile small.
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, '--disk-cache-size=1', '--window-size=1280,800'],
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  await context.route('https://api.github.com/**', async (route) => {
    const req = route.request();
    if (net.offline) return route.abort('internetdisconnected');
    if (req.method() === 'PATCH') net.patchSeen = true;
    if (req.method() === 'PATCH' && net.holdPatch) await net.holdPatch;
    if (req.method() === 'PATCH' && net.abortPatch) return route.abort('connectionreset').catch(() => {});
    if (req.method() === 'PATCH' && net.patchDelay) await wait(net.patchDelay);
    const auth = req.headers().authorization;
    const res = await gh.fetch(req.url(), { method: req.method(), headers: auth ? { Authorization: auth } : {}, body: req.postData() || undefined });
    return route.fulfill({ status: res.status, contentType: 'application/json', body: JSON.stringify(await res.json()) });
  });

  const extPage = await context.newPage();
  await extPage.goto('chrome://extensions');
  const extId = await extPage.evaluate(async () => {
    const items = await new Promise((r) => chrome.developerPrivate.getExtensionsInfo(r));
    return items.find((x) => x.name === 'Save to Trove').id;
  });
  ok(Boolean(extId), 'extension loaded unpacked');
  await extPage.goto(`chrome-extension://${extId}/options.html`);

  const site = await context.newPage();
  const visit = async (url) => {
    await site.goto(url, { waitUntil: 'load', timeout: 45000 }).catch(() => {});
    await site.waitForTimeout(2000);
    await site.bringToFront();
    return extPage.evaluate(async (p) => (await chrome.tabs.query({})).find((t) => (t.url || '').startsWith(p)).id, new URL(url).origin);
  };

  const openPopup = async (tabId) => {
    const known = new Set(context.pages());
    await extPage.evaluate(
      ({ id, t }) => chrome.windows.create({ url: `chrome-extension://${id}/popup.html?tab=${t}&keep=1`, type: 'popup', width: 360, height: 640, focused: true }),
      { id: extId, t: tabId },
    );
    let popup;
    for (let i = 0; i < 80 && !popup; i += 1) {
      popup = context.pages().find((p) => !known.has(p) && p.url().includes('popup.html'));
      if (!popup) await wait(100);
    }
    popup.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`  [popup ${m.type()}] ${m.text()}`); });
    popup.on('pageerror', (e) => console.log(`  [popup error] ${e.message}`));
    await popup.setViewportSize({ width: 360, height: 600 });
    await popup.evaluate(() => document.fonts.ready);
    return popup;
  };
  // The Save pill's label, and the popup's state (data-view).
  const view = (popup) => popup.evaluate(() => document.querySelector('#primary-label').textContent.trim());
  const untilView = (popup, v, timeout = 10000) => popup.waitForFunction((x) => document.querySelector('#popup').dataset.view === x, v, { timeout });
  // The tall picture background.js took for the popup's tab: settled, its size, and as an
  // <img class="e2e-tall"> in the popup (for the pixel checks below).
  const tallSettled = (popup, timeout = 60000) => popup.waitForFunction(() => /^(ok|failed)$/.test(document.querySelector('#media').dataset.tall), null, { timeout });
  const tallImg = (popup) => popup.evaluate(async () => {
    const t = Number(new URLSearchParams(location.search).get('tab'));
    const tab = await chrome.tabs.get(t);
    const st = await chrome.runtime.sendMessage({ type: 'tall-state', tabId: t, url: tab.url });
    document.querySelector('.e2e-tall')?.remove();
    if (!st?.webp?.dataUrl) return '';
    const img = Object.assign(new Image(), { className: 'e2e-tall', hidden: true, src: st.webp.dataUrl });
    document.body.append(img);
    await img.decode();
    return `${img.naturalWidth}x${img.naturalHeight}`;
  });
  const tallSize = tallImg;
  // The tooltip on a tab's Trove icon ("Saved to Trove" when it has the check).
  const iconTitle = (t) => extPage.evaluate((id) => chrome.action.getTitle({ tabId: id }), t);
  const shot = async (popup, name) => {
    await popup.waitForTimeout(250);
    const h = await popup.evaluate(() => Math.ceil(document.querySelector('#popup').getBoundingClientRect().height));
    // The real 360px popup, captured at 2x for a sharp image.
    const cdp = await context.newCDPSession(popup);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 360, height: Math.min(h, 600), scale: 2 } });
    writeFileSync(join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
    await cdp.detach();
    return h;
  };
  // The note's status text as lines of words (each word placed by its own Range).
  const noteLines = (popup) => popup.evaluate(() => {
    const p = document.querySelector('#shot-hint [role=status]');
    const t = p.firstChild;
    const lines = [];
    for (const m of t.textContent.matchAll(/\S+/g)) {
      const r = document.createRange();
      r.setStart(t, m.index);
      r.setEnd(t, m.index + m[0].length);
      const top = Math.round(r.getClientRects()[0].top);
      const line = lines.find((l) => Math.abs(l.top - top) < 4);
      if (line) line.words.push(m[0]);
      else lines.push({ top, words: [m[0]] });
    }
    return lines.map((l) => l.words.join(' '));
  });
  // v3: the note spans the whole 340px card, so one line is fine too.
  const twoLinesNoOrphan = (lines) => lines.length === 1 || (lines.length === 2 && lines[1].split(' ').length > 1);
  // Is a focus ring drawn on this element right now?
  const ringShown = (popup, sel) => popup.evaluate((q) => {
    const st = getComputedStyle(document.querySelector(q));
    return st.outlineStyle !== 'none' && st.outlineWidth !== '0px' && st.outlineColor !== 'rgba(0, 0, 0, 0)';
  }, sel);
  const text = (popup, sel) => popup.evaluate((s) => document.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() || '', sel);

  // ---- 6. First time: no token ----
  let tabId = await visit(arg('url', 'https://linear.app'));
  let popup = await openPopup(tabId);
  await untilView(popup, 'setup');
  ok((await text(popup, '#shot-title')) === 'Connect Trove once' && (await view(popup)) === 'Open setup', 'no token: the popup shows “Connect Trove once” and Open setup');
  ok(await popup.isHidden('#settings'), 'no token: no settings disc, as designed');
  await shot(popup, '07-setup-popup');
  await popup.close();

  // Options page: test and save the (fake) token on the test branch.
  await extPage.fill('#token', TOKEN);
  await extPage.fill('#branch', BRANCH);
  await extPage.click('#test');
  await extPage.waitForSelector('#note.note--ok, #note.note--alert');
  ok(/Connected to fahmiauliya\/Trove\..*found on bookmark-test\./.test(await text(extPage, '#note')), `options: ${await text(extPage, '#note')}`);
  await extPage.setViewportSize({ width: 760, height: 760 });
  {
    const cdp = await context.newCDPSession(extPage);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 760, height: 700, scale: 2 } });
    writeFileSync(join(OUT, '08-setup-options.png'), Buffer.from(data, 'base64'));
    await cdp.detach();
  }
  // Back to a desktop size: headless Chrome sizes the window's capture surface to the
  // last page resized, so a 760px options page would make every capture 760px wide.
  await extPage.setViewportSize({ width: 1280, height: 800 });
  ok((await extPage.evaluate(() => chrome.storage.local.get(['token', 'branch']))).branch === BRANCH, 'options: token and branch stored in chrome.storage.local');

  // ---- 1. Ready ----

  popup = await openPopup(tabId);
  await untilView(popup, 'ready');
  ok(await popup.evaluate(() => document.activeElement.id === 'primary'), 'Save has focus on open');
  const bytes = Number(await popup.getAttribute('#shot', 'data-bytes'));
  const dims = await popup.evaluate(async () => {
    const img = document.querySelector('#shot');
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  });
  ok(bytes > 1000, `screenshot → saved WebP 480 × 300, ${(bytes / 1024).toFixed(1)} KB`);
  ok(dims[0] === 680 && dims[0] / dims[1] > 1.6 && dims[0] / dims[1] < 2, `the popup shows the whole 1280px page width (${dims[0]} × ${dims[1]}), not the 16:10 crop`);
  ok(await popup.$eval('#shot-hint', (h) => h.hidden), 'a normal page gets no blank-screenshot hint');
  ok((await text(popup, '#site')).startsWith('linear.app'), `the address in the top bar: ${await text(popup, '#site')}`);
  ok(await popup.$eval('#favicon', (i) => i.complete && i.naturalWidth > 0), `the site icon shows (${(await popup.getAttribute('#favicon', 'src')).split('?')[0]})`);
  // The whole page width, scaled down from the top (no side crop), inside a visible frame.
  const fit = await popup.$eval('#shot', (i) => {
    const r = i.getBoundingClientRect();
    const card = i.parentElement.getBoundingClientRect();
    const frame = getComputedStyle(i.parentElement, '::after').boxShadow;
    return { w: Math.round(r.width), h: +r.height.toFixed(1), left: Math.round(r.left - card.left), cardW: Math.round(card.width), cardH: Math.round(card.height), ratio: +(i.naturalWidth / i.naturalHeight).toFixed(3), frame };
  });
  ok(fit.w === 340 && fit.cardW === 340 && fit.left === 0 && Math.abs(fit.w / fit.h - fit.ratio) < 0.02 && fit.cardH === 156, `the screenshot shows the full page width scaled down (${fit.w} × ${fit.h} in the 340 × 156 card, from the top)`);
  ok(/inset/.test(fit.frame) && /rgba\(17, 17, 17, 0\.08\)/.test(fit.frame), `the card's frame is drawn over the picture (${fit.frame})`);

  // Save is ready while the tall picture is still being taken in the background.
  const early = await popup.evaluate(() => document.querySelector('#media').dataset.tall);
  ok(early === 'loading' && (await popup.getAttribute('#primary', 'aria-disabled')) === 'false', `Save is ready before the tall picture is in (${early})`);
  await tallSettled(popup);
  ok((await tallSize(popup)) === '960x1440', `the tall picture (960 × 1440) is taken in the background: ${await tallSize(popup)}`);

  const height = await shot(popup, '01-ready');
  ok(height <= 266, `Ready is ${height}px tall (Figma: 264)`);
  ok((await popup.getAttribute('#note-toggle', 'aria-checked')) === 'false' && (await popup.isHidden('#note-input')), 'the note is off by default');

  // The note: Enter on the toggle opens it (no save); 50 characters at most.
  const headB = gh.refs.get(BRANCH);
  await popup.focus('#note-toggle');
  await popup.keyboard.press('Enter');
  ok((await popup.getAttribute('#note-toggle', 'aria-checked')) === 'true' && (await popup.evaluate(() => document.activeElement.id)) === 'note-input' && gh.refs.get(BRANCH) === headB, 'Enter on the Note toggle opens the note box (no save)');
  ok((await popup.getAttribute('#note-input', 'placeholder')) === 'Add a note for this page' && (await text(popup, '#note-count')) === '0/50', 'an empty “Add a note for this page”, 0/50');
  await popup.keyboard.type('The issue list feels instant. Dark, calm, one accent, nice.');
  ok((await popup.inputValue('#note-input')) === 'The issue list feels instant. Dark, calm, one acce' && (await text(popup, '#note-count')) === '50/50', 'the note stops at 50 characters');
  await popup.fill('#note-input', 'The issue list feels instant. Dark, calm.');
  ok((await text(popup, '#note-count')) === '41/50', `the counter: ${await text(popup, '#note-count')}`);
  const noteH = await shot(popup, '01d-ready-note');
  ok(noteH <= 310, `with the note: ${noteH}px tall (Figma: 302)`);

  // ---- 2. Saving → 3. Saved ----
  net.patchDelay = 1500;
  const before = gh.refs.get(BRANCH);
  await popup.click('#primary');
  await untilView(popup, 'saving');
  ok((await view(popup)) === 'Saving' && (await popup.getAttribute('#primary', 'class')).includes('pill--saving'), 'Save (clicked): the pill says Saving and fills');
  ok(await popup.evaluate(() => document.querySelector('#note-input').disabled), 'Saving locks the note');
  await popup.waitForTimeout(600);
  await shot(popup, '02-saving');
  await untilView(popup, 'saved', 15000);
  net.patchDelay = 0;
  ok((await view(popup)) === 'Saved' && !(await popup.isHidden('#badge')) && (await popup.getAttribute('#primary', 'class')).includes('pill--saved'), 'Saved: the badge on the picture and the glass Saved pill');
  ok(await popup.evaluate(() => getComputedStyle(document.querySelector('#badge')).animationName === 'pop-in'), 'the Saved badge pops in');
  ok((await popup.evaluate(() => document.activeElement.id)) === 'primary' && !(await ringShown(popup, '#primary')), 'after a clicked save, Saved has focus with no ring at rest');
  await shot(popup, '03-saved');
  let head = gh.refs.get(BRANCH);
  ok(gh.commits.get(head).parents[0] === before, `one commit on ${BRANCH}: “${gh.commits.get(head).message.split('\n')[0]}”`);
  let json = JSON.parse(gh.blobs.get(gh.fileAt(head, BOOKMARKS_PATH)).content);
  const entry = json.at(-1);
  ok(entry.name === 'Linear' && entry.url === 'https://linear.app' && /^\d{4}-\d{2}-\d{2}$/.test(entry.added) && !entry.tags?.length, `entry, at the top level (no folder used yet): ${JSON.stringify(entry)}`);
  ok(entry.notes?.length === 1 && entry.notes[0].text === 'The issue list feels instant. Dark, calm.' && entry.notes[0].date === entry.added && !('x' in entry.notes[0]), `the note is saved with the bookmark, without a spot: ${JSON.stringify(entry.notes)}`);
  const webp = Buffer.from(gh.blobs.get(gh.fileAt(head, 'public/previews/linear-app.webp')).content, 'base64');
  ok(webp.subarray(8, 12).toString() === 'WEBP', `public/previews/linear-app.webp is a WebP (${webp.length} bytes)`);
  writeFileSync(join(OUT, 'linear-app.webp'), webp);
  const tallFile = gh.fileAt(head, 'public/previews/linear-app-tall.webp');
  const tallBytes = tallFile ? Buffer.from(gh.blobs.get(tallFile).content, 'base64') : Buffer.alloc(0);
  ok(entry.pageType === 'landing' && entry.tall === '/previews/linear-app-tall.webp' && !entry.sections && tallBytes.subarray(8, 12).toString() === 'WEBP', `the entry carries the guessed page type and the tall picture, committed as public/previews/linear-app-tall.webp (${Math.round(tallBytes.length / 1024)} KB)`);
  if (tallBytes.length) writeFileSync(join(OUT, 'linear-app-tall.webp'), tallBytes);
  writeFileSync(join(OUT, 'bookmarks.json'), `${JSON.stringify(json, null, 2)}\n`);
  // The check on the icon: this tab's icon and tooltip, and the saved list.
  ok((await iconTitle(tabId)) === 'Saved to Trove', `the tab's Trove icon gets the check, tooltip “${await iconTitle(tabId)}”`);
  ok((await extPage.evaluate(() => chrome.storage.local.get('troveSavedUrls'))).troveSavedUrls.includes('linear.app'), 'the saved list has linear.app');
  // After a save, Enter opens the bookmark in Trove.
  await popup.keyboard.press('Enter').catch(() => {}); // the popup closes itself
  let trovePage;
  for (let i = 0; i < 50 && !trovePage; i += 1) {
    await wait(100);
    trovePage = context.pages().find((p) => p.url().includes('trove-collection'));
  }
  ok(trovePage && trovePage.url() === 'https://trove-collection.vercel.app/bookmarks/linear?new=1', `Open in Trove opens ${trovePage?.url()}`);
  await trovePage?.close();
  // Without ?keep the popup closes itself a second after Saved.
  {
    const known = new Set(context.pages());
    await extPage.evaluate(({ id, t }) => chrome.windows.create({ url: `chrome-extension://${id}/popup.html?tab=${t}`, type: 'popup', width: 360, height: 640 }), { id: extId, t: tabId });
    let p2;
    for (let i = 0; i < 80 && !p2; i += 1) { p2 = context.pages().find((p) => !known.has(p) && p.url().includes('popup.html')); if (!p2) await wait(100); }
    await untilView(p2, 'already', 20000);
    await p2.click('#primary');
    await untilView(p2, 'saved', 15000);
    for (let i = 0; i < 30 && !p2.isClosed(); i += 1) await wait(100);
    ok(p2.isClosed(), 'Update, then the popup closes about a second after Saved');
  }

  // ---- 4. Already saved: Update ----
  popup = await openPopup(tabId);
  await untilView(popup, 'already', 20000);
  const alreadyLine = await text(popup, '#message');
  ok(/^✓ Already in Trove · saved \d{1,2} [A-Z][a-z]{2}( \d{4})? Open in Trove ↗$/.test(alreadyLine) && (await view(popup)) === 'Update', `Already: “${alreadyLine}”, Update`);
  await popup.waitForTimeout(400);
  await shot(popup, '04-already');
  head = gh.refs.get(BRANCH);
  await popup.keyboard.press('Enter');
  await untilView(popup, 'saved', 15000);
  ok(await ringShown(popup, '#primary'), 'Enter saves the update; after a keyboard save the Saved pill shows its ring');
  const headU = gh.refs.get(BRANCH);
  json = JSON.parse(gh.blobs.get(gh.fileAt(headU, BOOKMARKS_PATH)).content);
  ok(headU !== head && gh.commits.get(headU).message.startsWith('Bookmark updated: Linear') && json.filter((n) => n.url === 'https://linear.app').length === 1, 'Update changes the entry in place, not twice');
  ok(Boolean(gh.trees.get(gh.commits.get(headU).tree).entries['public/previews/linear-app.webp']), 'the update commit carries today’s screenshot');
  await popup.close();

  // A site that is already in the data file. Loading another page in the tab took the
  // check off its icon; the popup finding it in Trove puts it back.
  tabId = await visit('https://phantom.com/');
  ok((await iconTitle(tabId)) !== 'Saved to Trove', `another page in that tab: the check goes (“${await iconTitle(tabId)}”)`);
  popup = await openPopup(tabId);
  await untilView(popup, 'already', 20000);
  ok((await view(popup)) === 'Update', 'phantom.com (already in the file) opens as Already in Trove');
  for (let i = 0; i < 20 && (await iconTitle(tabId)) !== 'Saved to Trove'; i += 1) await wait(100);
  ok((await iconTitle(tabId)) === 'Saved to Trove', 'and its icon gets the check');
  await popup.close();

  // A page that stays on its loading screen: retried, then kept with the hint.
  await context.route('https://loading-screen.test/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Loading</title><body style="margin:0;background:#e6e6e6"><div style="position:absolute;left:120px;top:390px;width:90px;height:18px;background:#333"></div>' }),
  );
  tabId = await visit('https://loading-screen.test/');
  popup = await openPopup(tabId);
  const started = Date.now();
  await popup.waitForFunction(() => document.querySelector('#primary').getAttribute('aria-disabled') === 'false', null, { timeout: 20000 });
  const waited = Date.now() - started;
  const flatHint = await popup.evaluate(() => { const h = document.querySelector('#shot-hint'); return h.hidden ? '' : h.textContent.replace(/\s+/g, ' ').trim(); });
  ok(flatHint === 'Looks blank, the page may still be loading. Retake' && waited >= 2500, `a flat loading screen is retaken twice (${(waited / 1000).toFixed(1)} s), then kept with the note and Retake`);
  ok(!(await popup.$eval('#shot', (img) => img.hidden)), 'the last flat capture is still shown');
  ok(!(await ringShown(popup, '#retake')), 'Retake shows no ring at rest');
  ok(await popup.$eval('#retake', (b) => b.getAttribute('aria-disabled') === 'false' && getComputedStyle(b).color === 'rgb(17, 17, 17)' && getComputedStyle(b).backgroundColor === 'rgb(237, 237, 237)'), 'Retake is enabled: dark label on --surface-hover');
  ok(await popup.evaluate(() => document.querySelector('#shot-hint').classList.contains('shot-hint--in')), 'the note rises in (shot-hint--in)');
  const geo = await popup.evaluate(() => {
    const b = document.querySelector('#retake').getBoundingClientRect();
    const n = document.querySelector('#shot-hint').getBoundingClientRect();
    const hit = document.elementFromPoint(b.right + 5, b.top + b.height / 2)?.id;
    return { h: b.height, gap: n.right - b.right, hit, noteH: n.height };
  });
  ok(geo.h === 28 && geo.hit === 'retake', `Retake is 28px tall and still takes a click 5px outside it (hit area via ::before)`);
  ok(geo.gap >= 8, `the focus ring has room inside the note (${geo.gap}px right of Retake)`);
  ok(!/transition:\s*all/.test(readFileSync(join(extDir, 'popup.css'), 'utf8')), 'no transition: all in popup.css');
  const flatLines = await noteLines(popup);
  ok(twoLinesNoOrphan(flatLines), `“Looks blank…” fits in 2 lines at most, no lone last word: ${flatLines.map((l) => `“${l}”`).join(' / ')}`);
  ok((await popup.$eval('#retake', (b) => b.offsetWidth)) <= 68, `Retake is about 64px wide (${await popup.$eval('#retake', (b) => b.offsetWidth)}px)`);
  const flatH = await shot(popup, '01c-ready-flat-hint');
  ok(flatH <= 600, `the popup with the note fits in 600px (${flatH}px)`);
  const commitsBefore = gh.commits.size;
  // Retake while the page is still on its loading screen: the note stays and says so.
  const busy = await popup.evaluate(() => {
    const b = document.querySelector('#retake');
    const w = b.offsetWidth;
    b.click(); // render runs before the capture's first await
    return { w, wBusy: b.offsetWidth, label: b.textContent, busy: b.getAttribute('aria-busy'), disabled: b.getAttribute('aria-disabled') };
  });
  ok(busy.label === 'Retake' && busy.busy === 'true' && busy.disabled === 'true' && busy.w === busy.wBusy, `while retaking: label stays “Retake”, aria-busy and aria-disabled, same width (${busy.w}px)`);
  const busyFade = await popup.$eval('#retake', (b) => [getComputedStyle(b).transitionProperty, getComputedStyle(b).transitionDuration]);
  ok(/opacity/.test(busyFade[0]) && busyFade[1].includes('0.12s') && !/\ball\b/.test(busyFade[0]) && /shot-hint__retake\[aria-disabled="true"\][^}]*opacity: \.6/.test(readFileSync(join(extDir, 'popup.css'), 'utf8')), `the busy chip dims to 0.6 with a 120ms opacity transition (${busyFade.join(' / ')})`);
  await popup.waitForFunction(() => document.querySelector('#retake').textContent === 'Retake' && document.querySelector('#retake').getAttribute('aria-disabled') === 'false');
  ok(!(await popup.$eval('#shot-hint', (h) => h.hidden)), 'Retake on a page that is still flat keeps the note');
  ok(!(await popup.$eval('#retake', (b) => b.hasAttribute('aria-busy'))), 'aria-busy is cleared after the retake');
  ok((await text(popup, '#shot-hint [role=status]')) === 'Still looks blank. Try again in a moment.', 'a still-flat Retake changes the note to “Still looks blank. Try again in a moment.”');
  ok((await popup.evaluate(() => document.querySelector('#shot-hint').getBoundingClientRect().height)) <= geo.noteH + 1, 'the note does not grow with the new text');
  const stillLines = await noteLines(popup);
  ok(twoLinesNoOrphan(stillLines), `“Still looks blank…” fits in 2 lines at most, no lone last word: ${stillLines.map((l) => `“${l}”`).join(' / ')}`);
  await shot(popup, '01f-ready-still-blank');
  // Keyboard: the ring shows on Retake once the keyboard moved focus there.
  await popup.keyboard.press('Shift+Tab');
  await popup.focus('#retake');
  ok(await ringShown(popup, '#retake'), 'Retake shows the focus ring after keyboard input');
  await shot(popup, '01d-ready-flat-retake-focus');
  // The page finishes loading; Enter on the focused Retake retakes instead of saving.
  await site.evaluate(() => {
    document.body.style.background = '#fff';
    document.body.innerHTML = '<header style="height:120px;background:#111;color:#fff;font:48px sans-serif;padding:24px">Loaded</header><main style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;padding:24px">' + ['#e63946', '#2a9d8f', '#e9c46a', '#264653', '#f4a261', '#457b9d', '#8d99ae', '#ffb703'].map((c) => `<div style="height:240px;background:${c}"></div>`).join('') + '</main>';
  });
  // Let the page repaint, and stay under Chrome's two captures a second.
  await site.waitForTimeout(1000);
  const flatSrc = await popup.getAttribute('#shot', 'src');
  await popup.evaluate(() => {
    window.__fades = 0;
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains('shot-fade')) window.__fades += 1; }).observe(document.querySelector('#media'), { childList: true });
  });
  await popup.keyboard.press('Enter');
  await popup.waitForFunction(() => document.querySelector('#shot-hint').hidden, null, { timeout: 10000 });
  ok((await popup.getAttribute('#shot', 'src')) !== flatSrc, 'Retake replaces the screenshot and the note goes');
  ok((await popup.evaluate(() => window.__fades)) === 1, 'the old screenshot crossfades to the new one');
  await popup.waitForFunction(() => !document.querySelector('.shot-fade'), null, { timeout: 3000 });
  ok(gh.commits.size === commitsBefore && (await view(popup)) === 'Save', 'Enter on the focused Retake retakes and does not save');
  ok(await popup.evaluate(() => document.activeElement.id === 'primary'), 'focus moves to Save once the note is gone');
  await shot(popup, '01e-ready-after-retake');
  await popup.close();
  // A new popup on a page that is blank again starts with the original sentence.
  await site.evaluate(() => { document.body.innerHTML = ''; document.body.style.background = '#e6e6e6'; });
  await site.waitForTimeout(500);
  popup = await openPopup(tabId);
  await popup.waitForFunction(() => !document.querySelector('#shot-hint').hidden, null, { timeout: 20000 });
  ok((await text(popup, '#shot-hint [role=status]')) === 'Looks blank, the page may still be loading.', 'a new popup restores “Looks blank, the page may still be loading.”');
  await popup.emulateMedia({ reducedMotion: 'reduce' });
  ok((await popup.$eval('#shot-hint', (n) => getComputedStyle(n).animationName)) === 'fade-in', 'reduced motion: the note fades in without moving');
  await popup.close();

  // Bookmarks v2: a long page that has not drawn anything yet. The tall picture comes out
  // blank, offers Try again, and Save still works; Try again once it has drawn.
  const band = (y, c, t, h = 700) => `<section style="position:absolute;left:0;right:0;top:${y}px;height:${h}px;box-sizing:border-box;background:${c};color:#fff;font:700 64px/1.1 system-ui;padding:80px">${t}<div style="margin-top:40px;display:flex;gap:24px">${'<i style="flex:1;height:220px;background:rgba(255,255,255,.25);border-radius:16px"></i>'.repeat(3)}</div></section>`;
  await context.route('https://tall-page.test/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: `<title>Off the Wall</title><body style="margin:0;height:4200px;background:#f1f1f1;position:relative"><div id="late"></div>` }),
  );
  tabId = await visit('https://tall-page.test/work');
  popup = await openPopup(tabId);
  await popup.waitForFunction(() => document.querySelector('#media').dataset.tall === 'loading' && document.querySelector('#primary').getAttribute('aria-disabled') === 'false', null, { timeout: 20000, polling: 20 });
  ok(true, 'while the tall picture is taken, Save can be pressed');
  await tallSettled(popup, 30000);
  const tallState = await popup.evaluate(() => document.querySelector('#media').dataset.tall);
  ok(tallState === 'failed' && (await view(popup)) === 'Save' && (await popup.getAttribute('#primary', 'aria-disabled')) === 'false', `a blank page: the tall picture fails and Save still works (${tallState})`);
  await site.evaluate((html) => { document.getElementById('late').outerHTML = html; }, `${band(0, '#1d2a6b', 'Independent design and development', 800)}${band(1300, '#7a2f1d', 'Selected work, 2019 to now', 900)}${band(2300, '#164d3a', 'Contact and studio notes', 1900)}`);
  // Taken again (as background.js does for a save) once the page has drawn.
  await popup.evaluate(async () => {
    const t = Number(new URLSearchParams(location.search).get('tab'));
    const tab = await chrome.tabs.get(t);
    await chrome.runtime.sendMessage({ type: 'tall-start', tab: { id: t, windowId: tab.windowId }, url: tab.url, again: true });
  });
  await popup.waitForFunction(() => document.querySelector('#media').dataset.tall === 'ok', null, { timeout: 30000 });
  ok((await tallImg(popup)) === '960x1440', 'taken again, the tall picture comes once the page has drawn');
  await shot(popup, '01i-try-again-done');
  await popup.close();

  // A page that scrolls a container (the window stays put) and has a cookie bar: the
  // tall picture comes from the container (all three bands in it), the bar is in no
  // capture, and the bar and the scroll position are back afterwards.
  await context.route('https://inner-scroll.test/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<title>Inner scroll</title><style>html,body{margin:0;height:100%;overflow:hidden}</style>
        <main id="main" style="height:100%;overflow-y:auto;position:relative"><div style="height:4200px;position:relative;background:#f1f1f1">${band(0, '#1d2a6b', 'Studio', 800)}${band(1000, '#7a2f1d', 'Selected work', 500)}${band(1600, '#164d3a', 'Contact', 2600)}</div></main>
        <div id="cookies" style="position:fixed;left:0;right:0;bottom:0;height:140px;background:#ff0000;color:#fff;font:20px system-ui">We use cookies to improve this site. <button>Reject</button> <button>Accept all</button></div>`,
    }),
  );
  tabId = await visit('https://inner-scroll.test/');
  popup = await openPopup(tabId);
  await tallSettled(popup, 30000);
  const innerState = await popup.evaluate(() => document.querySelector('#media').dataset.tall);
  await tallImg(popup);
  ok(innerState === 'ok', `a page that scrolls a container gets its tall picture (${innerState})`);
  // Share of the cookie bar's red, and of each band's colour, in each capture.
  // In document order: the top (#shot), then the tall picture. At 1280 px wide the tall
  // picture holds 1920 px of page, so the green band (from 1600 px) is in it too.
  const colours = await popup.$$eval('#shot, .e2e-tall', async (imgs) =>
    Promise.all(imgs.map(async (img) => {
      await img.decode().catch(() => {});
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      const near = (r, g, b) => {
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - r) < 24 && Math.abs(d[i + 1] - g) < 24 && Math.abs(d[i + 2] - b) < 24) n += 1;
        return Math.round((n / (d.length / 4)) * 100);
      };
      return { red: near(255, 0, 0), blue: near(0x1d, 0x2a, 0x6b), brown: near(0x7a, 0x2f, 0x1d), green: near(0x16, 0x4d, 0x3a) };
    })),
  );
  const [shotC, tallC] = colours;
  ok(colours.every((c) => c.red < 1), `the cookie bar is in no capture (red: ${colours.map((c) => c.red).join(', ')} %)`);
  ok(tallC.blue > 5 && tallC.brown > 5 && tallC.green > 5, `the tall picture holds all three bands of the container (${JSON.stringify(tallC)}; top: ${JSON.stringify(shotC)})`);
  const after = await site.evaluate(() => ({ shown: getComputedStyle(document.getElementById('cookies')).display !== 'none', top: document.getElementById('main').scrollTop, marks: document.querySelectorAll('[data-trove-hidden], #trove-hide-consent').length }));
  ok(after.shown && after.top === 0 && after.marks === 0, `afterwards the cookie bar is back and the container is where it was (${JSON.stringify(after)})`);
  await shot(popup, '01j-inner-scroll');
  await popup.close();

  // The backfill's join rules. Like Active Theory: the page is drawn in a canvas behind a
  // fixed, full-window scroll container, nav and all ("WORK — CONTACT", magenta here),
  // so hideFixed can't hide the nav and it stays put in every frame. The frames overlap
  // and the joins go under it: it shows once, and the stripes run on across the joins.
  await context.route('https://canvas-nav.test/**', (route) => route.fulfill({ contentType: 'text/html', body: `<title>Canvas nav</title><body style="margin:0;overflow:hidden">
    <canvas id="c" style="position:absolute;top:0;left:0;width:100vw;height:100vh"></canvas>
    <div id="fx" style="position:fixed;inset:0;overflow-y:auto"><div style="height:8000px"></div></div>
    <script>
      const c = document.getElementById('c'); c.width = innerWidth; c.height = innerHeight;
      const g = c.getContext('2d'); const fx = document.getElementById('fx');
      function draw() {
        const t = fx.scrollTop;
        for (let y = -(t % 40); y < innerHeight; y += 40) {
          const row = Math.floor((y + t) / 40);
          g.fillStyle = 'hsl(' + ((row * 47) % 360) + ' 45% ' + (25 + (row % 4) * 12) + '%)';
          g.fillRect(0, y, innerWidth, 40);
          g.fillStyle = '#fff';
          for (let x = (row * 97) % 160; x < innerWidth; x += 160) g.fillRect(x, y + 12, 50, 14);
        }
        g.fillStyle = '#ff00ff'; g.fillRect(innerWidth - 300, 16, 260, 44);
        g.fillStyle = '#000'; g.font = '700 20px sans-serif'; g.fillText('WORK  —  CONTACT', innerWidth - 270, 46);
      }
      fx.addEventListener('scroll', draw); draw();
    </script></body>` }));
  // A scene that doesn't scroll with the page: the canvas redraws its own picture as the
  // container scrolls (here: its colours shift), so no two frames agree anywhere. The
  // picture ends at the first join instead of showing a seam: the first screen, nav once.
  await context.route('https://canvas-scene.test/**', (route) => route.fulfill({ contentType: 'text/html', body: `<title>Canvas scene</title><body style="margin:0;overflow:hidden">
    <canvas id="c" style="position:absolute;top:0;left:0;width:100vw;height:100vh"></canvas>
    <div id="fx" style="position:fixed;inset:0;overflow-y:auto"><div style="height:8000px"></div></div>
    <script>
      const c = document.getElementById('c'); c.width = innerWidth; c.height = innerHeight;
      const g = c.getContext('2d'); const fx = document.getElementById('fx');
      function draw() {
        const t = fx.scrollTop;
        for (let y = 0; y < innerHeight; y += 40) {
          g.fillStyle = 'hsl(' + ((y + t / 3) % 360) + ' 60% ' + (20 + ((y / 40 + Math.floor(t / 97)) % 5) * 12) + '%)';
          g.fillRect(0, y, innerWidth, 40);
        }
        g.fillStyle = '#ff00ff'; g.fillRect(innerWidth - 300, 16, 260, 44);
      }
      fx.addEventListener('scroll', draw); draw();
    </script></body>` }));
  // And a header that sits in the page, then turns fixed 700 px down (blue).
  await context.route('https://late-fixed.test/**', (route) => route.fulfill({ contentType: 'text/html', body: `<title>Late fixed</title><body style="margin:0;background:#fafafa">
    ${band(0, '#1d6b2a', 'Intro', 300).replace('absolute', 'relative')}<header id="hdr" style="height:60px;left:0;right:0;top:0;background:#0050ff"></header>
    ${band(0, '#7a2f1d', 'Work', 900).replace('absolute', 'relative')}${band(0, '#5a1d6b', 'More', 900).replace('absolute', 'relative')}${band(0, '#164d3a', 'Contact', 900).replace('absolute', 'relative')}
    <script>addEventListener('scroll', () => { document.getElementById('hdr').style.position = scrollY > 700 ? 'fixed' : 'static'; });</script></body>` }));
  // The picture rows (of 1440) that hold a colour, from the tall picture in the popup.
  const rowsWith = async (popup, rgb) => (await tallImg(popup), popup.$eval('.e2e-tall', async (img, [r, g, b]) => {
    await img.decode().catch(() => {});
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const rows = [];
    for (let y = 0; y < c.height; y += 1) {
      let n = 0;
      for (let x = 0; x < c.width; x += 1) {
        const i = (y * c.width + x) * 4;
        if (Math.abs(d[i] - r) < 30 && Math.abs(d[i + 1] - g) < 30 && Math.abs(d[i + 2] - b) < 30) n += 1;
      }
      if (n > 20) rows.push(y);
    }
    return { rows, h: c.height };
  }, rgb));
  const bands = (rows) => rows.reduce((acc, y) => (acc.length && y - acc.at(-1).to <= 2 ? (acc.at(-1).to = y, acc) : [...acc, { from: y, to: y }]), []);

  tabId = await visit('https://canvas-nav.test/');
  popup = await openPopup(tabId);
  await tallSettled(popup, 60000);
  {
    const { rows, h } = await rowsWith(popup, [255, 0, 255]);
    const navBands = bands(rows);
    ok(h > 1000 && navBands.length === 1 && navBands[0].from < 30, `a nav drawn in a canvas (stays put while the page scrolls) shows once in the tall picture: ${JSON.stringify(navBands)} of ${h} rows`);
  }
  await shot(popup, '01k-canvas-nav');
  await popup.close();

  tabId = await visit('https://canvas-scene.test/');
  popup = await openPopup(tabId);
  await tallSettled(popup, 90000);
  {
    const { rows, h } = await rowsWith(popup, [255, 0, 255]);
    const navBands = bands(rows);
    ok(h > 300 && h < 1000 && navBands.length === 1 && navBands[0].from < 30, `a scene that doesn't scroll with the page ends at the first join, no seam: ${h} rows, nav ${JSON.stringify(navBands)}`);
  }
  await popup.close();

  tabId = await visit('https://late-fixed.test/');
  popup = await openPopup(tabId);
  await tallSettled(popup, 60000);
  {
    const { rows, h } = await rowsWith(popup, [0, 0x50, 0xff]);
    const hdr = bands(rows);
    ok(h > 1000 && hdr.length === 1 && hdr[0].from > 200 && hdr[0].to < 300, `a header that turns fixed further down shows once, where it sits in the page: ${JSON.stringify(hdr)} of ${h} rows`);
  }
  await popup.close();

  // ---- Notes from the site's bookmark page (content script trove-page.js) ----
  {
    // A stand-in for the site on a local dev server: the content script runs there.
    const SITE_URL = 'http://127.0.0.1:5199/bookmarks/linear';
    await context.route('http://127.0.0.1:5199/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Trove</title><p>Trove</p>' }));
    await context.route('https://not-trove.test/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><p>Other site</p>' }));
    // Says hello, then (with a change) sends it once it knows it is the owner's browser.
    const pageTalk = (pg, op) => pg.evaluate((change) => new Promise((resolve) => {
      const seen = {};
      const id = `w${Math.random().toString(36).slice(2)}`;
      let sent = false;
      const done = () => {
        clearTimeout(timer);
        window.removeEventListener('message', on);
        resolve(seen);
      };
      const timer = setTimeout(done, change ? 15000 : 2500);
      const on = (e) => {
        const d = e.data;
        if (!d || d.source !== 'trove-extension') return;
        if (d.type === 'owner') {
          seen.owner = d.owner;
          if (!change) done();
          else if (!sent) {
            sent = true;
            window.postMessage({ source: 'trove-site', type: 'notes-write', id, op: change }, location.origin);
          }
        }
        if (d.type === 'notes-result' && d.id === id) {
          seen.result = d;
          done();
        }
      };
      window.addEventListener('message', on);
      window.postMessage({ source: 'trove-site', type: 'hello' }, location.origin);
    }), op);
    const sitePage = await context.newPage();
    await sitePage.goto(SITE_URL);
    await sitePage.waitForTimeout(500);
    const hello = await pageTalk(sitePage, null);
    ok(hello.owner === true, 'on the Trove site the page learns “owner” (the token itself never reaches it)');
    const beforeNote = gh.refs.get(BRANCH);
    const added = await pageTalk(sitePage, { action: 'add', bookmarkId: 'linear', note: { id: 'e2e1', text: 'Pinned from the page', date: '2026-12-07', x: 40, y: 20 } });
    const headNote = gh.refs.get(BRANCH);
    const linearNow = JSON.parse(gh.blobs.get(gh.fileAt(headNote, BOOKMARKS_PATH)).content).find((n) => n.id === 'linear');
    ok(added.result?.ok && headNote !== beforeNote && linearNow.notes.some((n) => n.id === 'e2e1' && n.x === 40 && n.y === 20), `a note added on the page is committed: “${gh.commits.get(headNote).message.split('\n')[0]}”`);
    const removed = await pageTalk(sitePage, { action: 'delete', bookmarkId: 'linear', noteId: 'e2e1' });
    const afterDel = JSON.parse(gh.blobs.get(gh.fileAt(gh.refs.get(BRANCH), BOOKMARKS_PATH)).content).find((n) => n.id === 'linear');
    ok(removed.result?.ok && !afterDel.notes.some((n) => n.id === 'e2e1'), 'a note deleted on the page is removed from the repo');
    await sitePage.goto('https://not-trove.test/');
    await sitePage.waitForTimeout(500);
    const other = await pageTalk(sitePage, null);
    ok(other.owner === undefined, 'another site gets no answer (the content script runs on Trove only)');
    await sitePage.close();
  }

  // ---- 5. Errors ----
  tabId = await visit('https://example.com');
  popup = await openPopup(tabId);
  await popup.waitForFunction(() => document.querySelector('#primary').getAttribute('aria-disabled') === 'false');
  await shot(popup, '05a-ready-white-top'); // a page with a white top: the frame still shows
  net.offline = true;
  await popup.click('#primary');
  await popup.waitForSelector('#message.strip--alert:not([hidden])');
  ok((await text(popup, '#message-text')) === 'Couldn’t save. Check your connection and try again.' && (await view(popup)) === 'Try again', `offline: “${await text(popup, '#message-text')}” with Try again`);
  ok((await popup.evaluate(() => document.activeElement.id)) === 'primary' && !(await ringShown(popup, '#primary')), 'the error state focuses Try again with no ring at rest');
  await shot(popup, '05-error-network');
  net.offline = false;
  await popup.click('#primary');
  await popup.waitForFunction(() => document.querySelector('#popup').dataset.view === 'saved', null, { timeout: 15000 });
  ok(true, 'Try again saves once the connection is back');
  await popup.close();

  // Esc while saving: the save carries on in the background.
  tabId = await visit('https://vercel.com');
  popup = await openPopup(tabId);
  await popup.waitForFunction(() => document.querySelector('#primary').getAttribute('aria-disabled') === 'false');
  net.patchDelay = 1500;
  const headBeforeEsc = gh.refs.get(BRANCH);
  await popup.focus('#note-toggle');
  await popup.keyboard.press('Meta+Enter');
  await popup.waitForFunction(() => document.querySelector('#popup').dataset.view === 'saving');
  ok(true, '⌘ Enter saves even with the Note toggle focused');
  await popup.keyboard.press('Escape').catch(() => {});
  await wait(300);
  ok(popup.isClosed(), 'Escape closes the popup while saving');
  // It waits for the tall picture first, then the slow commit.
  for (let i = 0; i < 100 && gh.refs.get(BRANCH) === headBeforeEsc; i += 1) await wait(200);
  net.patchDelay = 0;
  ok(gh.refs.get(BRANCH) !== headBeforeEsc, 'and the save still finished in the background');

  // ---- The tall picture in the background ----
  // Save pressed while the tall picture is still coming, then the popup closed: the
  // capture and the commit finish in the background, tall picture included.
  const longPage = (title) => `<title>${title}</title><body style="margin:0;background:#fafafa">${band(0, '#1d2a6b', title, 900).replace('absolute', 'relative')}${band(0, '#7a2f1d', 'Work', 900).replace('absolute', 'relative')}${band(0, '#164d3a', 'Contact', 900).replace('absolute', 'relative')}</body>`;
  await context.route('https://bg-save.test/**', (route) => route.fulfill({ contentType: 'text/html', body: longPage('Background save') }));
  await context.route('https://bg-fail.test/**', (route) => route.fulfill({ contentType: 'text/html', body: longPage('Background failure') }));
  tabId = await visit('https://bg-save.test/');
  popup = await openPopup(tabId);
  await popup.waitForFunction(() => document.querySelector('#primary').getAttribute('aria-disabled') === 'false' && document.querySelector('#media').dataset.tall === 'loading', null, { timeout: 20000, polling: 20 });
  const headBeforeBg = gh.refs.get(BRANCH);
  await popup.click('#primary');
  await untilView(popup, 'saving', 5000);
  ok((await popup.evaluate(() => document.querySelector('#media').dataset.tall)) === 'loading', 'Save while the tall picture is coming: Saving');
  await shot(popup, '02b-saving-while-capturing');
  await popup.keyboard.press('Escape').catch(() => {});
  await wait(300);
  ok(popup.isClosed(), 'Escape closes the popup while the tall picture is still being taken');
  const lastUrl = () => JSON.parse(gh.blobs.get(gh.fileAt(gh.refs.get(BRANCH), BOOKMARKS_PATH)).content).at(-1).url;
  for (let i = 0; i < 100 && lastUrl() !== 'https://bg-save.test'; i += 1) await wait(200);
  {
    const h = gh.refs.get(BRANCH);
    const e = JSON.parse(gh.blobs.get(gh.fileAt(h, BOOKMARKS_PATH)).content).at(-1);
    const tf = gh.fileAt(h, 'public/previews/bg-save-test-tall.webp');
    ok(h !== headBeforeBg && e.url === 'https://bg-save.test' && e.tall === '/previews/bg-save-test-tall.webp' && Boolean(tf) && /^#[0-9a-f]{6}$/.test(e.edge || ''), `the popup closed mid-capture, and the commit still came with the tall picture and edge ${e.edge} (${gh.commits.get(h).message.split('\n')[0]})`);
    for (let i = 0; i < 20 && (await iconTitle(tabId)) !== 'Saved to Trove'; i += 1) await wait(100);
    ok((await iconTitle(tabId)) === 'Saved to Trove' && (await extPage.evaluate(() => chrome.action.getBadgeText({}))) === '', 'saved with the popup closed: that tab’s icon gets the check (no badge text)');
  }
  // The same with GitHub unreachable: the badge shows !, and the next popup on that page
  // shows the error with Try again, which saves what was sent (tall picture included).
  tabId = await visit('https://bg-fail.test/');
  popup = await openPopup(tabId);
  await popup.waitForFunction(() => document.querySelector('#primary').getAttribute('aria-disabled') === 'false' && document.querySelector('#media').dataset.tall === 'loading', null, { timeout: 20000, polling: 20 });
  net.offline = true;
  await popup.click('#primary');
  await popup.keyboard.press('Escape').catch(() => {});
  for (let i = 0; i < 100 && (await extPage.evaluate(() => chrome.action.getBadgeText({}))) !== '!'; i += 1) await wait(200);
  ok((await extPage.evaluate(() => chrome.action.getBadgeText({}))) === '!', 'a background save that fails shows ! on the toolbar badge');
  net.offline = false;
  popup = await openPopup(tabId);
  await popup.waitForSelector('#message.strip--alert:not([hidden])', { timeout: 15000 });
  ok((await text(popup, '#message-text')) === 'Couldn’t save. Check your connection and try again.' && (await view(popup)) === 'Try again', 'the next popup on that page shows the error, with Try again');
  await shot(popup, '05b-error-after-close');
  const headBeforeRetry = gh.refs.get(BRANCH);
  await popup.click('#primary');
  await popup.waitForFunction(() => document.querySelector('#popup').dataset.view === 'saved', null, { timeout: 15000 });
  {
    const h = gh.refs.get(BRANCH);
    const e = JSON.parse(gh.blobs.get(gh.fileAt(h, BOOKMARKS_PATH)).content).at(-1);
    ok(h !== headBeforeRetry && e.url === 'https://bg-fail.test' && e.pageType === 'landing' && e.tall === '/previews/bg-fail-test-tall.webp' && Boolean(gh.fileAt(h, 'public/previews/bg-fail-test-tall.webp')), 'Try again commits the save as it was sent: its guessed type and tall picture');
  }
  await popup.close();


  // ---- Re-saving a bookmark already in Trove, with a new tall picture ----
  // The owner's case: an old bookmark (saved screenshot, no tall picture), "Use today’s
  // screenshot", Save changes, and the popup closed at once. Chrome stops the extension's
  // service worker when it has been idle for about 30 s, and the tall picture it held
  // went with it, so the save left it out (or, cut off mid-save, nothing reached GitHub
  // and nothing said so).
  const stopWorker = async () => {
    const cdp = await context.newCDPSession(extPage);
    await cdp.send('ServiceWorker.enable');
    await cdp.send('ServiceWorker.stopAllWorkers');
    await cdp.detach();
  };
  const entryAt = (h, url) => {
    const find = (nodes) => { for (const n of nodes) { if (n.url === url) return n; if (n.children) { const f = find(n.children); if (f) return f; } } return null; };
    return find(JSON.parse(gh.blobs.get(gh.fileAt(h, BOOKMARKS_PATH)).content));
  };
  const badgeText = () => extPage.evaluate(() => chrome.action.getBadgeText({}));
  // The tall picture of that tab is taken (background.js says so), ok or failed.
  const tallDone = async (t, url) => {
    for (let i = 0; i < 150; i += 1) {
      const st = await extPage.evaluate(({ t, url }) => chrome.runtime.sendMessage({ type: 'tall-state', tabId: t, url }), { t, url });
      if (st && st.status !== 'loading') return st.status;
      await wait(200);
    }
    return 'loading';
  };
  await context.route('https://resave.test/**', (route) => route.fulfill({ contentType: 'text/html', body: longPage('Resave') }));
  await context.route('https://resave-cut.test/**', (route) => route.fulfill({ contentType: 'text/html', body: longPage('Resave cut') }));

  tabId = await visit(RESAVE[0]);
  popup = await openPopup(tabId);
  await untilView(popup, 'already', 20000);
  ok((await tallDone(tabId, RESAVE[0])) === 'ok', 'its tall picture is taken in the background');
  ok((await view(popup)) === 'Update', 'an old bookmark opens as Already in Trove, with Update');
  // The owner looks at it for a while: Chrome stops the idle worker.
  await stopWorker();
  let headBefore = gh.refs.get(BRANCH);
  await popup.click('#primary');
  await popup.close();
  for (let i = 0; i < 100 && gh.refs.get(BRANCH) === headBefore; i += 1) await wait(200);
  {
    const h = gh.refs.get(BRANCH);
    const e = entryAt(h, RESAVE[0]);
    const tf = gh.fileAt(h, 'public/previews/resave-test-work-tall.webp');
    const tb = tf ? Buffer.from(gh.blobs.get(tf).content, 'base64') : Buffer.alloc(0);
    const shotFile = gh.fileAt(h, 'public/previews/resave-test-work.webp');
    ok(h !== headBefore && e.tall === '/previews/resave-test-work-tall.webp' && tb.subarray(8, 12).toString() === 'WEBP' && gh.blobs.get(shotFile).content !== oldShot && gh.commits.get(h).message.startsWith('Bookmark updated: Old resave.test'),
      `re-saved with the worker stopped first and the popup closed at once: the commit carries the new tall picture (${Math.round(tb.length / 1024)} KB) and today’s screenshot`);
  }

  // Cut off mid-save, popup open: Chrome stops the worker while GitHub is still answering.
  // The popup says it was not saved (no endless Saving), and Try again sends it again.
  tabId = await visit(RESAVE[1]);
  popup = await openPopup(tabId);
  await untilView(popup, 'already', 20000);
  await tallDone(tabId, RESAVE[1]);
  let release;
  net.holdPatch = new Promise((r) => (release = r));
  net.patchSeen = false;
  net.abortPatch = true;
  headBefore = gh.refs.get(BRANCH);
  await popup.click('#primary');
  for (let i = 0; i < 100 && !net.patchSeen; i += 1) await wait(100);
  await stopWorker();
  release();
  net.holdPatch = null;
  await wait(300);
  net.abortPatch = false;
  await popup.waitForSelector('#message.strip--alert:not([hidden])', { timeout: 15000 });
  ok(gh.refs.get(BRANCH) === headBefore && (await text(popup, '#message-text')).startsWith('Not saved to GitHub.') && (await view(popup)) === 'Try again', `cut off mid-save: “${await text(popup, '#message-text')}”, with Try again`);
  ok((await badgeText()) === '!', 'and the toolbar badge shows !');
  await shot(popup, '05c-error-interrupted');
  await popup.click('#primary');
  await popup.waitForFunction(() => document.querySelector('#popup').dataset.view === 'saved', null, { timeout: 30000 });
  {
    const h = gh.refs.get(BRANCH);
    const e = entryAt(h, RESAVE[1]);
    ok(h !== headBefore && e.tall === '/previews/resave-cut-test-lobby-tall.webp' && Boolean(gh.fileAt(h, 'public/previews/resave-cut-test-lobby-tall.webp')), 'Try again commits it, tall picture included');
    ok((await badgeText()) !== '!', 'and the ! goes');
  }
  await shot(popup, '03b-saved-update');
  await popup.close();

  // A background save that fails with the popup closed, then Chrome stops the worker and
  // the owner opens the popup on another page: the ! used to go and the error with it.
  tabId = await visit(RESAVE[0]);
  popup = await openPopup(tabId);
  await untilView(popup, 'already', 20000);
  await popup.click('#note-toggle');
  await popup.keyboard.type('Second look');
  net.holdPatch = new Promise((r) => (release = r));
  net.patchSeen = false;
  await popup.click('#primary');
  for (let i = 0; i < 100 && !net.patchSeen; i += 1) await wait(100);
  await popup.close();
  await wait(300);
  net.abortPatch = true;
  release();
  net.holdPatch = null;
  for (let i = 0; i < 100 && (await badgeText()) !== '!'; i += 1) await wait(200);
  net.abortPatch = false;
  const notes = await extPage.evaluate(() => new Promise((r) => chrome.notifications.getAll(r)));
  ok(Object.keys(notes).includes('trove-failed:https://resave.test/work'), `a notification names the failed save (${Object.keys(notes).join(', ')})`);
  await stopWorker();
  const other = await visit('https://example.com');
  popup = await openPopup(other);
  await popup.waitForFunction(() => document.querySelector('#primary').getAttribute('aria-disabled') === 'false', null, { timeout: 20000 });
  await wait(500);
  const title = await extPage.evaluate(() => chrome.action.getTitle({}));
  ok((await badgeText()) === '!' && /Old resave\.test/.test(title), `the ! stays after a popup on another page and a worker restart (“${title}”)`);
  await popup.close();
  tabId = await visit(RESAVE[0]); // (the one test tab went to example.com)
  popup = await openPopup(tabId);
  await popup.waitForSelector('#message.strip--alert:not([hidden])', { timeout: 15000 });
  ok(/^Couldn’t (save|reach GitHub)/.test(await text(popup, '#message-text')) && (await view(popup)) === 'Try again', `the popup on that page still shows the error after the worker restarted (“${await text(popup, '#message-text')}”)`);
  headBefore = gh.refs.get(BRANCH);
  await popup.click('#primary');
  await popup.waitForFunction(() => document.querySelector('#popup').dataset.view === 'saved', null, { timeout: 30000 });
  ok(gh.refs.get(BRANCH) !== headBefore && (entryAt(gh.refs.get(BRANCH), RESAVE[0]).notes || []).some((n) => n.text === 'Second look') && (await badgeText()) !== '!', 'Try again saves it and the ! goes');
  await popup.close();

  // Wrong token.
  await extPage.evaluate(() => chrome.storage.local.set({ token: 'github_pat_WRONG' }));
  tabId = await visit('https://stripe.com');
  popup = await openPopup(tabId);
  await popup.waitForSelector('#message.strip--alert:not([hidden])');
  ok(/^GitHub didn’t accept the token/.test(await text(popup, '#message-text')) && (await view(popup)) === 'Fix token', `wrong token: “${await text(popup, '#message-text')}” with Fix token`);
  ok(!(await ringShown(popup, '#primary')), 'the token error focuses Fix token with no ring at rest');
  await shot(popup, '06-error-token');
  await popup.close();

  // A page that can't be saved.
  await site.goto('about:blank');
  // (same tab as before: site is one tab that keeps navigating)
  popup = await openPopup(tabId);
  await untilView(popup, 'blocked');
  ok((await text(popup, '#shot-title')) === 'Trove can’t save this page' && (await popup.getAttribute('#primary', 'aria-disabled')) === 'true', 'about:blank: Trove can’t save this page, Save faded');
  await shot(popup, '09-cant-save');
  await popup.close();

  // ---- config.local.json (dummy values only) ----
  // No stored token at all: the file alone connects, no setup screen.
  await extPage.evaluate(() => chrome.storage.local.clear());
  writeFileSync(configFile, JSON.stringify({ token: TOKEN, repo: 'fahmiauliya/Trove', branch: BRANCH }));
  tabId = await visit('https://example.org');
  popup = await openPopup(tabId);
  await popup.waitForFunction(() => document.querySelector('#primary').getAttribute('aria-disabled') === 'false' || document.querySelector('#popup').dataset.view === 'setup');
  ok((await view(popup)) === 'Save' && (await text(popup, '#site')).includes(BRANCH), 'config.local.json present: straight to Ready on its branch, no setup');
  await popup.close();
  // File values win over stored options (a wrong stored token and another branch).
  await extPage.evaluate(() => chrome.storage.local.set({ token: 'github_pat_WRONG', branch: 'stored-branch' }));
  popup = await openPopup(tabId);
  await popup.waitForFunction(() => document.querySelector('#primary').getAttribute('aria-disabled') === 'false' || document.querySelector('#message:not([hidden])'));
  ok((await view(popup)) === 'Save' && (await text(popup, '#site')).includes(BRANCH), 'the file token and branch win over the stored ones');
  await popup.close();
  // A wrong token in the file: Fix token, naming the file.
  writeFileSync(configFile, JSON.stringify({ token: 'github_pat_WRONG_IN_FILE', branch: BRANCH }));
  popup = await openPopup(tabId);
  await popup.waitForSelector('#message.strip--alert:not([hidden])');
  ok((await view(popup)) === 'Fix token' && (await text(popup, '#message-text')).includes('extension/config.local.json'), `wrong token in the file: “${await text(popup, '#message-text')}”`);
  await shot(popup, '06b-error-token-file');
  await popup.close();
  // Bad JSON counts as no file: back to the stored settings (here none, so setup).
  await extPage.evaluate(() => chrome.storage.local.clear());
  writeFileSync(configFile, '{ "token": ');
  popup = await openPopup(tabId);
  await popup.waitForFunction(() => document.querySelector('#popup').dataset.view === 'setup');
  ok(true, 'bad JSON in config.local.json is ignored (setup screen, no crash)');
  await popup.close();
  rmSync(configFile);
  popup = await openPopup(tabId);
  await popup.waitForFunction(() => document.querySelector('#popup').dataset.view === 'setup');
  ok(true, 'no file and no stored token: the setup screen as before');
  await popup.close();

  console.log(failures ? `\n${failures} check(s) failed.` : `\nAll browser checks passed. Screenshots in ${OUT}`);
} finally {
  await context.close();
  rmSync(work, { recursive: true, force: true });
}
process.exit(failures ? 1 : 0);
