// The v3 popup in every state, at its real size (360 wide), with the chrome.* APIs
// stubbed: popup.html is served from a local server and loaded in Playwright's
// Chromium, the GitHub API is the in-memory fake, and the "page" is a mock site.
// Checks each state and saves a screenshot of it, plus the toolbar icon before and
// after a save.
//
//   npm run test:popup -- --out <dir> [--jpg] [--scale 1]   (--port to change the server port)
//
// The real extension in a real browser is test/e2e.mjs; this one is quick and covers
// the states that are hard to reach there (loading, a save that hangs, the grey card).
// config.local.json is never served (or read): the stub answers 404 for it.

import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fakeGitHub, fileText, TOKEN } from './fake-github.mjs';

const argv = process.argv.slice(2);
const arg = (name, def) => (argv.includes(`--${name}`) ? argv[argv.indexOf(`--${name}`) + 1] : def);
const OUT = resolve(arg('out', join(tmpdir(), 'trove-popup-states')));
const PORT = Number(arg('port', 5297));
const JPG = argv.includes('--jpg');
const SCALE = Number(arg('scale', 2));
mkdirSync(OUT, { recursive: true });

const root = resolve(new URL('..', import.meta.url).pathname);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '');
  const file = join(root, path);
  if (!file.startsWith(root) || path.endsWith('config.local.json') || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${PORT}`;

let failures = 0;
const ok = (cond, msg) => {
  if (!cond) failures += 1;
  console.log(`${cond ? '✓' : '✗'} ${msg}`);
};

// A tree with Active Theory already saved (for Already in Trove).
const tree = JSON.parse(fileText);
const ALREADY = 'https://already-saved.example/work';
const PAGE = 'https://studio-north.example/work';
tree.push({ type: 'bookmark', id: 'already-saved', name: 'Already Saved', url: ALREADY, tags: ['3D'], added: '2026-12-06' });

const browser = await chromium.launch({ headless: true });
try {
  // The mock site, captured once: it stands in for captureVisibleTab.
  const sitePage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await sitePage.setContent(`<!doctype html><body style="margin:0;background:#0b0b0c;color:#fff;font-family:system-ui,sans-serif">
    <div style="display:flex;justify-content:space-between;padding:28px 32px;font-size:14px"><b style="letter-spacing:.08em">STUDIO NORTH</b><span style="opacity:.7">Work&nbsp;&nbsp;&nbsp;About&nbsp;&nbsp;&nbsp;Contact</span></div>
    <div style="padding:48px 32px 0;font-size:72px;font-weight:500;letter-spacing:-.03em">Work</div>
    <div style="padding:12px 32px 40px;opacity:.5">Selected projects, 2024 to 2026</div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;padding:0 32px">
      <div style="height:300px;border-radius:4px;background:linear-gradient(135deg,#f5f0ff,#9b7bff)"></div>
      <div style="height:300px;border-radius:4px;background:linear-gradient(135deg,#ff6a3d,#2fc4b2)"></div>
      <div style="height:300px;border-radius:4px;background:#e8e6df;display:grid;place-items:center;color:#1d4fd8;font-size:48px;font-weight:700">WILD · WEEK</div>
    </div></body>`);
  const pagePng = `data:image/png;base64,${(await sitePage.screenshot({ type: 'png' })).toString('base64')}`;
  await sitePage.close();

  // scenario: { url, title, token, saved: 'ok' | 'hang' | 'network', github: 'ok' | 'hang' | 'offline', capture: 'ok' | 'hang' }
  async function open(scenario) {
    const gh = fakeGitHub({ branch: 'main', text: `${JSON.stringify(tree, null, 2)}\n` });
    const page = await browser.newPage({ viewport: { width: 360, height: 600 }, deviceScaleFactor: SCALE });
    await page.route('https://api.github.com/**', async (route) => {
      const req = route.request();
      if (scenario.github === 'hang') return; // never answers
      if (scenario.github === 'offline') return route.abort('internetdisconnected');
      const auth = req.headers().authorization;
      const r = await gh.fetch(req.url(), { method: req.method(), headers: auth ? { Authorization: auth } : {}, body: req.postData() || undefined });
      return route.fulfill({ status: r.status, contentType: 'application/json', body: JSON.stringify(await r.json()) });
    });
    await page.addInitScript(({ sc, png, origin }) => {
      const store = { token: sc.token || '', repo: 'fahmiauliya/Trove', branch: 'main' };
      const area = (data) => ({
        get: async (d) => {
          if (typeof d === 'string') return { [d]: data[d] };
          if (Array.isArray(d)) return Object.fromEntries(d.map((k) => [k, data[k]]));
          return { ...(d || {}), ...Object.fromEntries(Object.keys(d || data).filter((k) => k in data).map((k) => [k, data[k]])) };
        },
        set: async (o) => { Object.assign(data, o); },
      });
      const never = () => new Promise(() => {});
      window.__closed = false;
      window.__sent = [];
      window.close = () => { window.__closed = true; };
      const tab = { id: 1, windowId: 1, url: sc.url, title: sc.title || '' };
      window.chrome = {
        runtime: {
          getURL: (p) => `${origin}/${String(p).replace(/^\//, '')}`,
          sendMessage: async (m) => {
            window.__sent.push(m.type);
            if (m.type === 'save') {
              if (sc.saved === 'hang') return never();
              if (sc.saved === 'network') return { ok: false, kind: 'network', message: 'Could not reach GitHub.' };
              return { ok: true, entry: { id: 'studio-north', name: m.req.name }, folderPath: [], branch: 'main' };
            }
            if (m.type === 'tall-start') return { status: 'loading', k: 0, n: 0 };
            if (m.type === 'pending') return false;
            return null;
          },
          onMessage: { addListener() {} },
          connect: () => ({ onDisconnect: { addListener() {} }, postMessage() {} }),
          openOptionsPage: () => { window.__sent.push('options'); },
        },
        tabs: {
          get: async () => tab,
          query: async () => [tab],
          create: async (o) => { window.__sent.push(`open:${o.url}`); },
          captureVisibleTab: async () => (sc.capture === 'hang' ? never() : png),
        },
        scripting: { executeScript: async () => [{ result: 0 }] },
        storage: { local: area(store), session: area({}) },
      };
    }, { sc: scenario, png: pagePng, origin: ORIGIN });
    await page.goto(`${ORIGIN}/popup.html${scenario.keep === false ? '' : '?keep=1'}`);
    await page.evaluate(() => document.fonts.ready);
    return page;
  }

  const state = (page) => page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const shown = (s) => !q(s).hidden;
    return {
      view: q('#popup').dataset.view,
      button: q('#primary-label').textContent,
      disabled: q('#primary').getAttribute('aria-disabled') === 'true',
      cls: q('#primary').className,
      shot: shown('#shot'),
      badge: shown('#badge'),
      card: shown('#shot-msg') ? `${q('#shot-title').textContent} / ${q('#shot-body').textContent}` : '',
      message: shown('#message') ? `${q('#message-text').textContent}${shown('#message-link') ? ` | ${q('#message-link').textContent}` : ''}` : '',
      alert: q('#message').classList.contains('strip--alert'),
      note: shown('#note-input'),
      count: shown('#note-count') ? q('#note-count').textContent : '',
      height: Math.ceil(q('#popup').getBoundingClientRect().height),
    };
  });
  const until = (page, view) => page.waitForFunction((v) => document.querySelector('#popup').dataset.view === v, view, { timeout: 10000 });
  const shots = [];
  async function shot(page, name) {
    await page.waitForTimeout(250);
    const h = await page.evaluate(() => Math.ceil(document.querySelector('#popup').getBoundingClientRect().height));
    const file = join(OUT, `${name}.${JPG ? 'jpg' : 'png'}`);
    await page.screenshot({ path: file, clip: { x: 0, y: 0, width: 360, height: Math.min(h, 600) }, ...(JPG ? { type: 'jpeg', quality: 65 } : {}) });
    shots.push(file);
    return h;
  }

  // Loading: GitHub and the capture have not answered yet.
  let p = await open({ url: PAGE, title: 'Work — Studio North', token: TOKEN, github: 'hang', capture: 'hang' });
  await until(p, 'loading');
  let st = await state(p);
  ok(!st.shot && st.button === 'Save' && st.disabled && st.cls.includes('pill--off'), `loading: grey card, Save faded (${JSON.stringify(st)})`);
  ok((await p.textContent('#site')) === 'studio-north.example/work', 'the address shows in the top bar');
  await shot(p, '01-loading');
  await p.close();

  // Ready.
  p = await open({ url: PAGE, title: 'Work — Studio North', token: TOKEN });
  await until(p, 'ready');
  await p.waitForFunction(() => !document.querySelector('#shot').hidden);
  st = await state(p);
  ok(st.shot && st.button === 'Save' && !st.disabled && !st.note && !st.message, 'ready: the screenshot and Save, the note off');
  ok(st.height <= 600, `ready is ${st.height}px tall (Figma: 264)`);
  const fit = await p.$eval('#shot', (i) => ({ w: Math.round(i.getBoundingClientRect().width), h: Math.round(i.getBoundingClientRect().height), frame: getComputedStyle(i.parentElement, '::after').boxShadow }));
  ok(fit.w === 340 && fit.h === 213 && /inset/.test(fit.frame), `the full page width, scaled down from the top, in a framed card (${fit.w} × ${fit.h}, ${fit.frame})`);
  await shot(p, '02-ready');

  // Note on.
  await p.click('#note-toggle');
  ok((await p.getAttribute('#note-toggle', 'aria-checked')) === 'true' && (await p.evaluate(() => document.activeElement.id)) === 'note-input', 'the Note toggle opens the note box and puts the caret in it');
  await shot(p, '03-note-empty');
  await p.keyboard.type('Nice scroll, check the menu too');
  st = await state(p);
  ok(st.count === '31/50', `the counter counts: ${st.count}`);
  await p.keyboard.type(' and the footer, it has a lovely wave in it');
  ok((await p.inputValue('#note-input')).length === 50 && (await state(p)).count === '50/50', 'the note stops at 50 characters');
  await p.fill('#note-input', 'Nice scroll, check the menu too');
  await p.dispatchEvent('#note-input', 'input');
  await shot(p, '04-note-typed');
  await p.close();

  // Saving (the save never answers), with a note.
  p = await open({ url: PAGE, title: 'Work — Studio North', token: TOKEN, saved: 'hang' });
  await until(p, 'ready');
  await p.waitForFunction(() => !document.querySelector('#shot').hidden);
  await p.click('#note-toggle');
  await p.keyboard.type('Nice scroll, check the menu too');
  await p.keyboard.press('Enter');
  await until(p, 'saving');
  st = await state(p);
  ok(st.button === 'Saving' && st.cls.includes('pill--saving') && st.disabled, 'Enter in the note saves; the pill says Saving and fills');
  ok(await p.$eval('#note-input', (t) => t.disabled), 'the note is locked while saving');
  await p.waitForTimeout(900);
  await shot(p, '05-saving');
  await p.close();

  // Saved: badge on the picture, glass Saved pill, closes after a second.
  p = await open({ url: PAGE, title: 'Work — Studio North', token: TOKEN, keep: false });
  await until(p, 'ready');
  await p.waitForFunction(() => !document.querySelector('#shot').hidden);
  await p.click('#note-toggle');
  await p.keyboard.type('Nice scroll, check the menu too');
  await p.click('#primary');
  await until(p, 'saved');
  st = await state(p);
  ok(st.badge && st.button === 'Saved' && st.cls.includes('pill--saved'), 'saved: Saved badge on the picture and the glass Saved pill');
  await shot(p, '06-saved');
  await p.waitForTimeout(1100);
  ok(await p.evaluate(() => window.__closed), 'the popup closes about a second after Saved');
  await p.close();

  // Already in Trove.
  p = await open({ url: `${ALREADY}?utm_source=x`, title: 'Already Saved', token: TOKEN });
  await until(p, 'already');
  await p.waitForFunction(() => !document.querySelector('#shot').hidden);
  st = await state(p);
  ok(st.button === 'Update' && !st.disabled && st.message === '✓ Already in Trove · saved 6 Dec | Open in Trove ↗', `already: ${st.message}, Update`);
  ok((await p.evaluate(() => window.__sent)).includes('saved-here'), 'already: the popup tells background.js to check the icon');
  await shot(p, '07-already-saved');
  await p.click('#message-link');
  ok((await p.evaluate(() => window.__sent)).some((m) => m === 'open:https://trove-collection.vercel.app/bookmarks/already-saved'), 'Open in Trove opens the bookmark page');
  await p.close();

  // Save failed (no connection).
  p = await open({ url: PAGE, title: 'Work — Studio North', token: TOKEN, saved: 'network' });
  await until(p, 'ready');
  await p.waitForFunction(() => !document.querySelector('#shot').hidden);
  await p.click('#note-toggle');
  await p.keyboard.type('Nice scroll, check the menu too');
  await p.click('#primary');
  await until(p, 'error');
  st = await state(p);
  ok(st.alert && st.message === 'Couldn’t save. Check your connection and try again.' && st.button === 'Try again', 'save failed: the red line and Try again');
  ok((await p.inputValue('#note-input')) === 'Nice scroll, check the menu too', 'the note is kept');
  await shot(p, '08-error-save');
  await p.close();

  // GitHub can't be reached when the popup opens.
  p = await open({ url: PAGE, title: 'Work — Studio North', token: TOKEN, github: 'offline' });
  await until(p, 'error');
  st = await state(p);
  ok(/^Couldn’t reach GitHub/.test(st.message) && st.button === 'Try again', `offline on open: ${st.message}`);
  await p.close();

  // Wrong token.
  p = await open({ url: PAGE, title: 'Work — Studio North', token: 'github_pat_WRONG' });
  await until(p, 'error');
  await p.waitForFunction(() => !document.querySelector('#shot').hidden);
  st = await state(p);
  ok(st.button === 'Fix token' && /didn’t accept the token/.test(st.message), `wrong token: ${st.message}`);
  await shot(p, '09-error-token');
  await p.click('#primary');
  ok((await p.evaluate(() => window.__sent)).includes('options'), 'Fix token opens the settings');
  await p.close();

  // Not signed in: no token and no config file.
  p = await open({ url: PAGE, title: 'Work — Studio North', token: '' });
  await until(p, 'setup');
  st = await state(p);
  ok(st.card === 'Connect Trove once / Saving writes to your Trove repo on GitHub, so it needs a token.' && st.button === 'Open setup' && !st.disabled, 'no token: Connect Trove once and Open setup');
  await shot(p, '10-setup');
  await p.close();

  // A page that can't be saved.
  p = await open({ url: 'chrome://newtab/', title: 'New Tab', token: TOKEN });
  await until(p, 'blocked');
  st = await state(p);
  ok(st.card === 'Trove can’t save this page / Open a website first, then click the icon again.' && st.disabled, 'chrome://newtab: Trove can’t save this page, Save faded');
  ok((await p.textContent('#site')) === 'chrome://newtab/', 'the address shows as it is');
  await shot(p, '11-cant-save');
  await p.close();

  // The toolbar icon before and after a save (the real PNGs at 16px, 2x).
  const bar = await browser.newPage({ viewport: { width: 280, height: 92 }, deviceScaleFactor: SCALE });
  const icon = (f) => `data:image/png;base64,${readFileSync(join(root, 'icons', f)).toString('base64')}`;
  await bar.setContent(`<body style="margin:0;font-family:system-ui;font-size:12px;background:#fff">
    ${[['Before', 'icon-32.png', ''], ['After saving', 'saved-32.png', 'Saved to Trove']].map(([label, f, tip]) => `
    <div style="display:flex;align-items:center;gap:10px;height:44px;padding:0 12px;background:#ededed;border-bottom:1px solid #ddd;position:relative">
      <span style="width:110px;color:#666">${label}</span>
      <span style="display:grid;place-items:center;width:28px;height:28px;border-radius:6px;background:${tip ? '#e2e2e2' : 'transparent'}"><img src="${icon(f)}" width="16" height="16"></span>
      ${tip ? `<span style="padding:6px 10px;border-radius:8px;background:#fff;box-shadow:0 0 0 .5px rgba(17,17,17,.08),0 8px 24px rgba(0,0,0,.16);font-weight:500;color:#111;white-space:nowrap">${tip}</span>` : ''}
    </div>`).join('')}</body>`);
  const iconFile = join(OUT, `12-toolbar-icon.${JPG ? 'jpg' : 'png'}`);
  await bar.screenshot({ path: iconFile, ...(JPG ? { type: 'jpeg', quality: 65 } : {}) });
  shots.push(iconFile);
  await bar.close();

  console.log(failures ? `\n${failures} check(s) failed.` : `\nAll popup states passed. Screenshots in ${OUT}`);
} finally {
  await browser.close();
  server.close();
}
process.exit(failures ? 1 : 0);
