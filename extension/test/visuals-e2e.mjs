// Browser test for the Trove button on images (Figma "5 · Visuals · add an image from anywhere").
// Loads the extension unpacked in Chromium, opens a test page with a big image, a blocked image
// and a small one, and walks every state against the in-memory fake GitHub (nothing is sent to
// GitHub). Screenshots of each state go to the output folder.
//
//   npm run test:visuals -- --out <dir>
//
// The test copy opens the button's shadow root (closed in the real extension) so the test can
// reach inside it.

import { chromium } from 'playwright';
import sharp from 'sharp';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fakeGitHub, TOKEN } from './fake-github.mjs';
import { VISUALS_PATH } from '../lib/visuals.js';

const argv = process.argv.slice(2);
const arg = (name, def) => (argv.includes(`--${name}`) ? argv[argv.indexOf(`--${name}`) + 1] : def);
const OUT = resolve(arg('out', join(tmpdir(), 'trove-visuals-e2e')));
const BRANCH = 'visuals-test';
mkdirSync(OUT, { recursive: true });

const src = resolve(new URL('..', import.meta.url).pathname);
const work = mkdtempSync(join(tmpdir(), 'trove-vis-'));
const extDir = join(work, 'extension');
cpSync(src, extDir, { recursive: true, filter: (p) => !p.includes(`${sep}test`) && !p.endsWith('config.local.json') });
writeFileSync(join(extDir, 'config.local.json'), JSON.stringify({ token: TOKEN, repo: 'fahmiauliya/Trove', branch: BRANCH }));
const hover = readFileSync(join(extDir, 'visuals-hover.js'), 'utf8').replace("attachShadow({ mode: 'closed' })", "attachShadow({ mode: 'open' })");
writeFileSync(join(extDir, 'visuals-hover.js'), hover);

const visualsText = readFileSync(new URL('../../src/data/visuals.json', import.meta.url), 'utf8');
const gh = fakeGitHub({ branch: BRANCH, files: { [VISUALS_PATH]: Buffer.from(visualsText).toString('base64') } });
const net = { offline: false };

// Test pictures: a big photo-like gradient, the same for the blocked site, and an icon.
const big = await sharp({ create: { width: 1200, height: 1500, channels: 3, background: '#d9d0f2' } })
  .composite([{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1500"><defs><radialGradient id="g"><stop offset="0" stop-color="#ff7a59"/><stop offset="1" stop-color="#1f1f1f"/></radialGradient></defs><rect width="1200" height="1500" fill="url(#g)"/><circle cx="600" cy="700" r="280" fill="#fff" opacity=".85"/></svg>') }])
  .withMetadata({ exif: { IFD0: { Artist: 'should be stripped' } } })
  .jpeg({ quality: 92 })
  .toBuffer();
const icon = await sharp({ create: { width: 48, height: 48, channels: 3, background: '#111' } }).png().toBuffer();

const PAGE = `<!doctype html><html><head><title>Flower poster · Test pins</title><style>
body { margin: 0; font: 14px system-ui; background: #fff; }
.grid { display: flex; gap: 24px; padding: 40px; align-items: flex-start; }
.card { position: relative; }
.card .overlay { position: absolute; inset: 0; }
img { display: block; border-radius: 16px; }
</style></head><body><div class="grid">
<a class="card" href="https://www.pinterest.com/pin/777/"><img id="big" src="https://images.test/big.jpg" srcset="https://images.test/big.jpg 2x" width="360" height="450" alt="A white flower on a warm gradient poster"><span class="overlay"></span></a>
<div class="card"><img id="blocked" src="https://blocked.test/pic.jpg" width="300" height="375" alt="Blocked picture"></div>
<div class="card"><img id="small" src="https://images.test/icon.png" width="48" height="48" alt="avatar"></div>
</div></body></html>`;

let failures = 0;
const ok = (cond, msg) => {
  if (!cond) failures += 1;
  console.log(`${cond ? '✓' : '✗'} ${msg}`);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const context = await chromium.launchPersistentContext(join(work, 'profile'), {
  channel: 'chromium',
  // In the cloud the browser lives elsewhere: TROVE_CHROMIUM=/opt/pw-browsers/chromium.
  ...(process.env.TROVE_CHROMIUM ? { executablePath: process.env.TROVE_CHROMIUM } : {}),
  headless: true,
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, '--disk-cache-size=1', '--window-size=1280,800'],
});

try {
  await context.route('https://api.github.com/**', async (route) => {
    const req = route.request();
    if (net.offline) return route.abort('internetdisconnected');
    const auth = req.headers().authorization;
    const res = await gh.fetch(req.url(), { method: req.method(), headers: auth ? { Authorization: auth } : {}, body: req.postData() || undefined });
    return route.fulfill({ status: res.status, contentType: 'application/json', body: JSON.stringify(await res.json()) });
  });
  await context.route('https://images.test/**', (route) => {
    const u = route.request().url();
    if (u.endsWith('big.jpg')) return route.fulfill({ status: 200, contentType: 'image/jpeg', body: big });
    if (u.endsWith('icon.png')) return route.fulfill({ status: 200, contentType: 'image/png', body: icon });
    return route.fulfill({ status: 404, body: '' });
  });
  // The page loads the picture; a download from anywhere else is refused (hotlink protection).
  await context.route('https://blocked.test/**', (route) => {
    const req = route.request();
    if (!req.serviceWorker() && req.resourceType() === 'image') return route.fulfill({ status: 200, contentType: 'image/jpeg', body: big });
    return route.fulfill({ status: 403, body: 'Forbidden' });
  });
  await context.route('https://pins.test/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: PAGE }));

  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker');

  const page = await context.newPage();
  await page.goto('https://pins.test/board');
  await page.waitForFunction(() => document.querySelector('trove-visuals') || true);
  await wait(400);

  const shadow = (sel) => page.locator(`trove-visuals >> css=${sel}`);
  const pillText = async () => (await shadow('.pill > .row:not(.out)').last().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  const shot = async (name, clip) => {
    await wait(450); // after the change has eased in
    const box = await page.locator('#big').boundingBox();
    await page.screenshot({ path: join(OUT, `${name}.png`), clip: clip || { x: box.x + box.width - 300, y: box.y - 8, width: 316, height: 230 } });
  };
  const dataNow = () => {
    const sha = gh.fileAt(BRANCH, VISUALS_PATH);
    const b = gh.blobs.get(sha);
    return JSON.parse(b.encoding === 'base64' ? Buffer.from(b.content, 'base64').toString() : b.content);
  };

  // 5A.1 hover a big image: the disc shows in its corner.
  const bigBox = await page.locator('#big').boundingBox();
  await page.mouse.move(bigBox.x + 120, bigBox.y + 200);
  await wait(400);
  ok(await shadow('.pill.disc').isVisible(), '5A.1 hovering a big image shows the disc');
  const pillBox = await shadow('.pill').boundingBox();
  ok(Math.abs(bigBox.x + bigBox.width - 12 - (pillBox.x + pillBox.width)) < 1.5 && Math.abs(pillBox.y + pillBox.height / 2 - (bigBox.y + 28)) < 1.5, `the disc sits 12 px inside the top-right corner (${Math.round(pillBox.x)},${Math.round(pillBox.y)})`);
  ok(pillBox.width === 24 && pillBox.height === 24, `the disc is 24 px (${pillBox.width}×${pillBox.height})`);
  await shot('5A.1-disc');

  // 5C.3 small images get no disc.
  const smallBox = await page.locator('#small').boundingBox();
  await page.mouse.move(smallBox.x + 20, smallBox.y + 20);
  await wait(500);
  ok(!(await shadow('.anchor.on').count()), '5C.3 a 48 px image gets no disc');

  // 5A.2 hover the disc: it opens.
  await page.mouse.move(bigBox.x + 120, bigBox.y + 200);
  await wait(300);
  const disc = await shadow('.pill').boundingBox();
  await page.mouse.move(disc.x + 12, disc.y + 12);
  await wait(450);
  ok((await pillText()).includes('Visuals · Inbox'), `5A.2 hovering the disc opens it: "${await pillText()}"`);
  const open = await shadow('.pill').boundingBox();
  ok(open.height === 32, `the open pill is 32 px high (${open.height})`);
  await shot('5A.2-open');

  // 5A.3 the chip menu: Section → Inbox ✓, Classic, …, New…
  await shadow('.chip').click();
  await wait(400);
  const items = await shadow('.menu .item').allInnerTexts();
  ok(items[0] === 'Inbox' && items.includes('Classic') && items.at(-1) === 'New…', `5A.3 the menu lists the sections: ${items.join(', ')}`);
  await shot('5A.3-menu', { x: open.x - 40, y: open.y - 8, width: 320, height: 240 });
  await shadow('.menu .item[data-id="classic"]').click();
  await wait(300);
  ok((await pillText()).includes('Visuals · Classic'), 'picking Classic changes the chip');
  await shadow('.chip').click();
  await wait(200);
  await shadow('.menu .item[data-id="inbox"]').click();
  await wait(300);

  // 5A.4 → 5A.5 save: one commit with the small WebP and the Inbox line.
  const commitsBefore = gh.commits.size;
  await shadow('.save').click();
  await wait(60);
  const during = await pillText();
  await page.waitForFunction(() => {
    const t = document.querySelector('trove-visuals')?.shadowRoot?.querySelector('.pill')?.innerText || '';
    return t.includes('Undo');
  }, null, { timeout: 15000 });
  ok(during.includes('Saving') || (await pillText()).includes('Undo'), `5A.4 saving shows "${during}"`);
  await wait(300);
  ok((await pillText()).includes('Visuals · Inbox') && (await pillText()).includes('Tags'), `5A.5 saved: "${await pillText()}"`);
  await shot('5A.5-saved');
  const data = dataNow();
  const entry = data[0].images.at(-1);
  ok(entry?.id === 'pin-777' && entry.url === 'https://www.pinterest.com/pin/777/' && entry.alt.startsWith('A white flower'), `the Inbox has the picture: ${JSON.stringify(entry)}`);
  const fileSha = gh.fileAt(BRANCH, 'public/visuals/pin-777.webp');
  const file = Buffer.from(gh.blobs.get(fileSha).content, 'base64');
  const meta = await sharp(file).metadata();
  ok(meta.format === 'webp' && Math.max(meta.width, meta.height) === 480 && entry.w === meta.width && entry.h === meta.height, `the file is a ${meta.width}×${meta.height} ${meta.format}`);
  ok(!meta.exif && !meta.icc, 'no metadata in the file');
  ok(file.length < 60000, `small: ${Math.round(file.length / 1000)} KB (source ${Math.round(big.length / 1000)} KB)`);
  ok(gh.commits.size === commitsBefore + 1, 'one commit for the picture');

  // 5A.6 Tags: type three tags.
  await shadow('[data-act="tags"]').click();
  await wait(300);
  for (const t of ['dark', 'flower', 'poster']) {
    await page.keyboard.type(t);
    await page.keyboard.press('Enter');
    await wait(120);
  }
  const chips = await shadow('.row:not(.out) .tag').allInnerTexts();
  ok(chips.join(',') === 'Dark,Flower,Poster', `5A.6 three tag chips: ${chips.join(', ')}`);
  await shot('5A.6-tags', { x: bigBox.x + bigBox.width - 420, y: bigBox.y - 8, width: 436, height: 120 });
  // 5A.7 Enter on the empty field saves them.
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => (document.querySelector('trove-visuals')?.shadowRoot?.querySelector('.pill')?.innerText || '').includes('tags added'), null, { timeout: 10000 });
  ok((await pillText()) === '3 tags added', `5A.7 "${await pillText()}"`);
  await shot('5A.7-tags-added');
  ok(JSON.stringify(dataNow()[0].images.at(-1).tags) === '["Dark","Flower","Poster"]', 'the tags are in the data file');

  // 5A.8 a saved image shows the check.
  await page.mouse.move(10, 700);
  await wait(4000);
  await page.mouse.move(bigBox.x + 100, bigBox.y + 300);
  await wait(500);
  ok(await shadow('.pill.here').isVisible(), '5A.8 hovering a saved image shows the check disc');
  const here = await shadow('.pill').boundingBox();
  ok(here.width === 22, `the check disc is 22 px (${here.width})`);
  await shot('5A.8-saved-here');

  // 5A.9 Edit or Remove.
  await page.mouse.move(here.x + 11, here.y + 11);
  await wait(450);
  ok((await pillText()).includes('Edit') && (await pillText()).includes('Remove'), `5A.9 "${await pillText()}"`);
  await shot('5A.9-edit-remove');
  await shadow('[data-act="remove"]').click();
  await wait(300);
  ok((await pillText()).includes('Remove this save?'), 'Remove asks first');
  await shadow('[data-act="remove-yes"]').click();
  await page.waitForFunction(() => (document.querySelector('trove-visuals')?.shadowRoot?.querySelector('.pill')?.innerText || '').includes('Removed'), null, { timeout: 10000 });
  ok(!gh.fileAt(BRANCH, 'public/visuals/pin-777.webp') && !dataNow()[0].images.some((i) => i.id === 'pin-777'), 'removed: the file and the line are gone');
  await shot('removed');

  // 5C.1 a site that blocks the download: Option-click saves the visible part (crop icon).
  await page.mouse.move(10, 700);
  await wait(3800);
  const blockedBox = await page.locator('#blocked').boundingBox();
  await page.mouse.move(blockedBox.x + 100, blockedBox.y + 200);
  await wait(300);
  await page.keyboard.down('Alt');
  await page.mouse.click(blockedBox.x + 100, blockedBox.y + 200);
  await page.keyboard.up('Alt');
  await page.waitForFunction(() => (document.querySelector('trove-visuals')?.shadowRoot?.querySelector('.pill')?.innerText || '').includes('Undo'), null, { timeout: 15000 });
  const blockedEntry = dataNow()[0].images.at(-1);
  ok(blockedEntry && blockedEntry.alt === 'Blocked picture', `5C.1 Option-click saved the blocked image to the Inbox (${blockedEntry?.id})`);
  const grabbed = await sharp(Buffer.from(gh.blobs.get(gh.fileAt(BRANCH, `public/visuals/${blockedEntry.id}.webp`)).content, 'base64')).metadata();
  // The screen is captured at the display's real pixel size: 1x in headless Chromium, 2x on a Retina Mac.
  ok((grabbed.width === 300 && grabbed.height === 375) || (grabbed.width === 384 && grabbed.height === 480), `taken from the screen at ${grabbed.width}×${grabbed.height}`);
  ok(await shadow('.pill svg[viewBox="0 0 20 20"]').count(), 'the crop icon shows');
  await wait(450);
  await page.screenshot({ path: join(OUT, '5C.1-screen.png'), clip: { x: blockedBox.x + blockedBox.width - 300, y: blockedBox.y - 8, width: 316, height: 120 } });

  // 5C.2 offline: queued with the clock, sent when back online.
  await page.mouse.move(10, 700);
  await wait(3800);
  await shadow('.anchor').evaluate(() => {});
  const before = dataNow()[0].images.length;
  net.offline = true;
  await worker.evaluate(() => chrome.storage.local.remove('trove:visuals-saved'));
  await page.mouse.move(bigBox.x + 120, bigBox.y + 200);
  await wait(300);
  await page.keyboard.down('Alt');
  await page.mouse.click(bigBox.x + 120, bigBox.y + 200);
  await page.keyboard.up('Alt');
  await page.waitForFunction(() => /Saved|Couldn/.test(document.querySelector('trove-visuals')?.shadowRoot?.querySelector('.pill')?.innerText || ''), null, { timeout: 15000 });
  ok((await pillText()) === 'Saved', `5C.2 offline: "${await pillText()}"`);
  await shot('5C.2-queued');
  net.offline = false;
  // The page tells the worker when the connection is back.
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  for (let i = 0; i < 40 && dataNow()[0].images.length === before; i += 1) await wait(150);
  ok(dataNow()[0].images.length === before + 1, 'back online: the waiting picture went up');

  // Right-click → Add to Trove Visuals (the menu item exists).
  const menus = await worker.evaluate(() => new Promise((r) => chrome.contextMenus.update('trove-add-visual', {}, () => r(!chrome.runtime.lastError))));
  ok(menus, 'the right-click item "Add to Trove Visuals" is there');
} finally {
  await context.close();
}

console.log(failures ? `\n${failures} failed. Screenshots in ${OUT}` : `\nAll passed. Screenshots in ${OUT}`);
process.exit(failures ? 1 : 0);
