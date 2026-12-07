// Browser test: loads the extension unpacked in Chromium, opens a real site, opens the
// popup for that tab, and saves against the in-memory fake GitHub (no token, no network
// to GitHub). Writes screenshots and the saved files to the output folder.
//
//   node extension/test/e2e.mjs [--url https://linear.app] [--out <dir>] [--dup https://phantom.com]
//
// Chromium only lets captureVisibleTab run for the tab the toolbar button was clicked
// on (activeTab). A script can't click that button, so the test loads a copy of the
// extension that also has <all_urls>; the shipped manifest keeps activeTab only.

import { chromium } from 'playwright';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fakeGitHub, TOKEN } from './fake-github.mjs';
import { BOOKMARKS_PATH } from '../lib/core.js';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const URL_TO_SAVE = args.url || 'https://linear.app';
const DUP_URL = args.dup || 'https://phantom.com/';
const OUT = resolve(args.out || join(tmpdir(), 'trove-extension-e2e'));
const BRANCH = 'bookmark-test';
mkdirSync(OUT, { recursive: true });

const src = resolve(new URL('..', import.meta.url).pathname);
const work = mkdtempSync(join(tmpdir(), 'trove-ext-'));
const extDir = join(work, 'extension');
cpSync(src, extDir, { recursive: true, filter: (p) => !p.includes(`${'/'}test`) });
const manifest = JSON.parse(readFileSync(join(extDir, 'manifest.json'), 'utf8'));
manifest.host_permissions = [...manifest.host_permissions, '<all_urls>'];
writeFileSync(join(extDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

const gh = fakeGitHub({ branch: BRANCH });
const ok = (cond, msg) => {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  console.log(`✓ ${msg}`);
};

const context = await chromium.launchPersistentContext(join(work, 'profile'), {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1280, height: 800 },
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
});

try {
  // Every GitHub API call goes to the fake.
  await context.route('https://api.github.com/**', async (route) => {
    const req = route.request();
    const res = await gh.fetch(req.url(), { method: req.method(), headers: req.headers().authorization ? { Authorization: req.headers().authorization } : {}, body: req.postData() || undefined });
    await route.fulfill({ status: res.status, contentType: 'application/json', body: JSON.stringify(await res.json()) });
  });

  let [worker] = context.serviceWorkers();
  const extPage = await context.newPage();
  // Without a service worker, find the id from the extensions page.
  await extPage.goto('chrome://extensions');
  const extId = await extPage.evaluate(async () => {
    const items = await new Promise((r) => chrome.developerPrivate.getExtensionsInfo(r));
    return items.find((x) => x.name === 'Save to Trove').id;
  });
  ok(Boolean(extId), `extension loaded (${extId})`);

  // Options: no token yet → the popup says so. Then store a dummy token and the test branch.
  await extPage.goto(`chrome-extension://${extId}/options.html`);
  await extPage.screenshot({ path: join(OUT, 'options.png'), fullPage: true });

  const site = await context.newPage();
  await site.goto(URL_TO_SAVE, { waitUntil: 'load', timeout: 45000 }).catch(() => {});
  await site.waitForTimeout(2500);
  await site.bringToFront();

  const tabIdFor = async (prefix) =>
    extPage.evaluate(async (p) => (await chrome.tabs.query({})).find((t) => (t.url || "").startsWith(p)).id, prefix);

  const openPopup = async (tabId) => {
    const before = context.pages().length;
    await extPage.evaluate(
      ({ id, tabId: t }) => chrome.windows.create({ url: `chrome-extension://${id}/popup.html?tab=${t}`, type: 'popup', width: 360, height: 640, focused: false }),
      { id: extId, tabId },
    );
    let popup;
    for (let i = 0; i < 50 && !popup; i += 1) {
      popup = context.pages().slice(before - 1).find((p) => p.url().includes('popup.html'));
      if (!popup) await new Promise((r) => setTimeout(r, 100));
    }
    await popup.setViewportSize({ width: 360, height: 640 });
    return popup;
  };

  // 1. No token.
  let tabId = await tabIdFor(new URL(URL_TO_SAVE).origin);
  let popup = await openPopup(tabId);
  await popup.waitForSelector('#status[data-kind="warn"]');
  ok(/Add your GitHub token in Options/.test(await popup.textContent('#status')), 'without a token the popup asks for one in Options');
  ok(await popup.isDisabled('#save'), 'Save is disabled without a token');
  await popup.close();

  await extPage.evaluate(({ token, branch }) => chrome.storage.local.set({ token, branch }), { token: TOKEN, branch: BRANCH });

  // 2. A new site: fill the form and save.
  popup = await openPopup(tabId);
  await popup.waitForFunction(() => !document.querySelector('#shot').hasAttribute('aria-busy'));
  await popup.waitForFunction(() => document.querySelectorAll('#folder option').length > 1);
  const bytes = Number(await popup.getAttribute('#shot', 'data-bytes'));
  ok(bytes > 1000, `screenshot converted to WebP (${(bytes / 1024).toFixed(1)} KB)`);
  const dims = await popup.evaluate(async () => {
    const img = document.querySelector('#shot-img');
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  });
  ok(dims[0] === 480 && dims[1] === 300, `preview is 480 × 300 (${dims.join(' × ')})`);
  ok((await popup.inputValue('#name')).length > 0, `name prefilled from the title: "${await popup.inputValue('#name')}"`);
  ok((await popup.inputValue('#folder')) === '0', 'folder defaults to the top level');

  await popup.fill('#name', 'Linear');
  await popup.click('#tag-input');
  await popup.type('#tag-input', 'cle');
  const sugg = await popup.$$eval('#suggest button', (b) => b.map((x) => x.textContent));
  ok(sugg.includes('Clean') || sugg.some((s) => s.startsWith('Cle')), `existing tags suggested for "cle": ${sugg.join(', ')}`);
  await popup.click('#suggest button:first-child');
  await popup.type('#tag-input', 'Product');
  await popup.keyboard.press('Enter');
  const chips = await popup.$$eval('#tags .chip', (c) => c.map((x) => x.firstChild.textContent));
  ok(chips.length === 2, `two tags picked: ${chips.join(', ')}`);
  await popup.screenshot({ path: join(OUT, 'popup.png') });

  const headBefore = gh.refs.get(BRANCH);
  await popup.click('#save');
  await popup.waitForSelector('#status[data-kind="ok"], #status[data-kind="error"]');
  const statusText = await popup.textContent('#status');
  ok(/Saved to Bookmarks/.test(statusText), `saved: "${statusText.trim()}"`);
  await popup.screenshot({ path: join(OUT, 'popup-saved.png') });

  const head = gh.refs.get(BRANCH);
  ok(head !== headBefore && gh.commits.get(head).parents[0] === headBefore, `one new commit on ${BRANCH}`);
  const json = gh.blobs.get(gh.fileAt(head, BOOKMARKS_PATH)).content;
  const entry = JSON.parse(json).at(-1);
  ok(entry.name === 'Linear' && entry.added && entry.tags.length === 2, `entry: ${JSON.stringify(entry)}`);
  const preview = Object.entries(gh.trees.get(gh.commits.get(head).tree).entries).find(([p]) => p.endsWith('.webp'));
  const webp = Buffer.from(gh.blobs.get(preview[1]).content, 'base64');
  ok(webp.subarray(8, 12).toString() === 'WEBP', `${preview[0]} is a WebP (${webp.length} bytes)`);
  writeFileSync(join(OUT, 'bookmarks.json'), json);
  writeFileSync(join(OUT, preview[0].split('/').pop()), webp);
  await popup.close();

  // 3. The same site again: refused.
  popup = await openPopup(tabId);
  await popup.waitForSelector('#status[data-kind="warn"]');
  ok(/Already in Trove: Linear/.test(await popup.textContent('#status')), 'the same site again says it is already in Trove');
  ok(await popup.isDisabled('#save'), 'and Save stays disabled');
  await popup.close();

  // 4. A site already in the data file.
  await site.goto(DUP_URL, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  tabId = await tabIdFor(new URL(DUP_URL).origin);
  popup = await openPopup(tabId);
  await popup.waitForSelector('#status[data-kind="warn"]');
  ok(/Already in Trove/.test(await popup.textContent('#status')), `${DUP_URL}: "${(await popup.textContent('#status')).trim()}"`);
  await popup.screenshot({ path: join(OUT, 'popup-duplicate.png') });
  await popup.close();

  // 5. A wrong token.
  await extPage.evaluate(() => chrome.storage.local.set({ token: 'github_pat_WRONG' }));
  await site.goto('https://example.com', { waitUntil: 'domcontentloaded' }).catch(() => {});
  popup = await openPopup(await tabIdFor('https://example.com'));
  await popup.waitForSelector('#status[data-kind="error"]');
  ok(/rejected the token/.test(await popup.textContent('#status')), `wrong token: "${(await popup.textContent('#status')).trim()}"`);
  await popup.close();

  console.log(`\nAll browser checks passed. Output in ${OUT}`);
} finally {
  await context.close();
  rmSync(work, { recursive: true, force: true });
}
