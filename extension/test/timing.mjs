// How long a save takes: loads the extension (or the one at --ext <dir>), opens the
// popup on a few real sites and saves each against the in-memory fake GitHub, the way
// the owner does: as soon as the form is there, about 4 s of typing a tag, then Save.
// Prints, per site and as medians: open → form ready, Save pressed → saved (the wait
// the owner sees, including any wait for Save to be enabled), and open → saved.
//
//   npm run test:timing
//   npm run test:timing -- --ext /path/to/another/extension --sites https://stripe.com,https://vercel.com
//
// Uses the same <all_urls> copy as the browser test (see e2e.mjs).

import { chromium } from 'playwright';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fakeGitHub, TOKEN } from './fake-github.mjs';

const argv = process.argv.slice(2);
const arg = (name, def) => (argv.includes(`--${name}`) ? argv[argv.indexOf(`--${name}`) + 1] : def);
const SITES = arg('sites', 'https://stripe.com,https://vercel.com,https://www.raycast.com,https://www.notion.com,https://resend.com').split(',');
const BRANCH = 'bookmark-test';

const src = resolve(arg('ext', new URL('..', import.meta.url).pathname));
const work = mkdtempSync(join(tmpdir(), 'trove-timing-'));
const extDir = join(work, 'extension');
cpSync(src, extDir, { recursive: true, filter: (p) => !p.includes(`${sep}test`) && !p.endsWith('config.local.json') });
const manifest = JSON.parse(readFileSync(join(extDir, 'manifest.json'), 'utf8'));
manifest.host_permissions = [...manifest.host_permissions, '<all_urls>'];
writeFileSync(join(extDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

const context = await chromium.launchPersistentContext(join(work, 'profile'), {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1440, height: 900 },
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, '--disk-cache-size=1'],
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const rows = [];

try {
  let gh = fakeGitHub({ branch: BRANCH });
  await context.route('https://api.github.com/**', async (route) => {
    const req = route.request();
    const auth = req.headers().authorization;
    const res = await gh.fetch(req.url(), { method: req.method(), headers: auth ? { Authorization: auth } : {}, body: req.postData() || undefined });
    return route.fulfill({ status: res.status, contentType: 'application/json', body: JSON.stringify(await res.json()) });
  });
  const extPage = await context.newPage();
  await extPage.goto('chrome://extensions');
  const extId = await extPage.evaluate(async () => (await new Promise((r) => chrome.developerPrivate.getExtensionsInfo(r))).find((x) => x.name === 'Save to Trove').id);
  await extPage.goto(`chrome-extension://${extId}/options.html`);
  await extPage.evaluate((t) => chrome.storage.local.set({ token: t, repo: 'fahmiauliya/Trove', branch: 'bookmark-test' }), TOKEN);

  const site = await context.newPage();
  for (const url of SITES) {
    gh = fakeGitHub({ branch: BRANCH }); // a fresh repo, so every save is a new bookmark
    await site.goto(url, { waitUntil: 'load', timeout: 45000 }).catch(() => {});
    await site.waitForTimeout(3000);
    await site.bringToFront();
    const tabId = await extPage.evaluate(async (o) => (await chrome.tabs.query({})).find((t) => (t.url || '').startsWith(o)).id, new URL(site.url()).origin);
    const known = new Set(context.pages());
    const t0 = Date.now();
    await extPage.evaluate(({ id, t }) => chrome.windows.create({ url: `chrome-extension://${id}/popup.html?tab=${t}`, type: 'popup', width: 360, height: 640 }), { id: extId, t: tabId });
    let popup;
    for (let i = 0; i < 100 && !popup; i += 1) {
      popup = context.pages().find((p) => !known.has(p) && p.url().includes('popup.html'));
      if (!popup) await wait(50);
    }
    try {
      // The form is there (GitHub loaded): the owner starts picking tags.
      await popup.waitForFunction(() => !document.querySelector('#tags-field').hidden && document.querySelector('#popup').getAttribute('aria-busy') === 'false', null, { timeout: 60000, polling: 50 });
      const ready = Date.now() - t0;
      // About 4 s of typing: 22 letters 170 ms apart, then Enter adds the tag.
      await popup.type('#tag-input', 'Interaction reference', { delay: 170 });
      await popup.press('#tag-input', 'Enter');
      // Save pressed: an older build keeps Save disabled while it captures, so the
      // owner waits for it first; that wait counts.
      const pressed = Date.now();
      await popup.waitForFunction(() => document.querySelector('#primary').getAttribute('aria-disabled') === 'false', null, { timeout: 60000, polling: 50 });
      await popup.click('#primary');
      await popup.waitForFunction(() => document.querySelector('#primary').textContent.includes('See it in Trove'), null, { timeout: 60000, polling: 50 });
      const done = Date.now();
      const wait = done - pressed;
      const total = done - t0;
      const typing = pressed - t0 - ready;
      rows.push({ url, ready, wait, total });
      console.log(`${url.padEnd(28)} form ${(ready / 1000).toFixed(1)} s, typing ${(typing / 1000).toFixed(1)} s, Save → saved ${(wait / 1000).toFixed(1)} s, open → saved ${(total / 1000).toFixed(1)} s`);
    } catch (err) {
      console.log(`${url.padEnd(28)} failed: ${err.message.split('\n')[0]}`);
    }
    await popup?.close().catch(() => {});
  }
  const m = (k) => (median(rows.map((r) => r[k])) / 1000).toFixed(1);
  if (rows.length) console.log(`\nMedian over ${rows.length}: form ${m('ready')} s, Save → saved ${m('wait')} s, open → saved ${m('total')} s`);
} finally {
  await context.close();
  rmSync(work, { recursive: true, force: true });
}
