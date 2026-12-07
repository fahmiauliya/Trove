// The in-page helpers run in a real Chromium page, passed the way the popup passes
// them (only their source), which also checks they need nothing from outside.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { findScroller, hideConsent, scrollPage, showConsent } from '../lib/page.js';

let browser;
let page;
before(async () => {
  browser = await chromium.launch({ args: ['--disk-cache-size=1'] });
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
});
after(async () => {
  await browser?.close();
});

const visible = (sel) => page.$eval(sel, (el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0);
const content = (body) => page.setContent(`<!doctype html><html><body style="margin:0">${body}</body></html>`);
const hero = '<section style="height:900px;background:#123">Hero</section>';

test('hideConsent: a OneTrust banner is hidden by its id', async () => {
  await content(`${hero}<div id="onetrust-consent-sdk"><div style="position:fixed;bottom:0;left:0;right:0;height:120px;background:#fff">We use cookies <button>Accept all</button></div></div>`);
  const res = await page.evaluate(hideConsent);
  assert.equal(await visible('#onetrust-consent-sdk'), false);
  assert.ok(res.hidden >= 1 && res.found.includes('#onetrust-consent-sdk'), JSON.stringify(res));
});

test('hideConsent: an unnamed cookie bar at the bottom is hidden, the fixed nav stays', async () => {
  await content(`<nav id="nav" style="position:fixed;top:0;left:0;right:0;height:64px;background:#000;color:#fff"><a href="/privacy">Privacy</a> <a href="/pricing">Pricing</a> <button>Menu</button></nav>${hero}
    <div id="bar" style="position:fixed;bottom:16px;left:16px;right:16px;height:90px;background:#eee">This site uses cookies to improve your experience. <button>Decline</button><button>Accept</button></div>`);
  const res = await page.evaluate(hideConsent);
  assert.equal(await visible('#bar'), false);
  assert.equal(await visible('#nav'), true);
  assert.deepEqual(res.found, ['#bar']);
});

test('hideConsent: a consent modal and a corner box are hidden', async () => {
  await content(`${hero}<div id="modal" style="position:fixed;top:30%;left:30%;width:40%;height:40%;background:#fff">We value your privacy. <a role="button">Reject all</a> <a role="button">Agree</a></div>
    <aside id="corner" style="position:fixed;right:20px;bottom:20px;width:320px;height:160px;background:#fff">Cookie settings <button>Got it</button></aside>`);
  const res = await page.evaluate(hideConsent);
  assert.equal(await visible('#modal'), false);
  assert.equal(await visible('#corner'), false);
  assert.equal(res.hidden, 2);
});

test('hideConsent: a cookie toast whose only button is a × with an aria-label', async () => {
  await content(`${hero}<ol id="toasts" style="position:fixed;right:16px;bottom:16px;width:390px;height:180px;margin:0"><li>Legally-required cookie banner. This site doesn't use third-party cookies. <button aria-label="Close">×</button></li></ol>`);
  const res = await page.evaluate(hideConsent);
  assert.equal(await visible('#toasts'), false);
  assert.deepEqual(res.found, ['#toasts']);
});

test('hideConsent: a cookie toast whose only button is an icon', async () => {
  await content(`${hero}<ol id="toasts" style="position:fixed;right:16px;bottom:16px;width:390px;height:180px;margin:0"><li>Legally-required cookie banner <button><svg width="16" height="16"><path d="M0 0L16 16"/></svg></button></li></ol>`);
  const res = await page.evaluate(hideConsent);
  assert.deepEqual(res.found, ['#toasts']);
});

test('hideConsent: a cookie box inside a shadow root (Jimo), and showConsent brings it back', async () => {
  await content(`${hero}<div id="host"></div>`);
  await page.evaluate(() => {
    const root = document.getElementById('host').attachShadow({ mode: 'open' });
    root.innerHTML = '<div class="b" style="position:fixed;right:16px;bottom:16px;width:340px;height:180px">We use cookies. They show us how people use the site. <button>Accept</button></div>';
  });
  const shown = () => page.evaluate(() => getComputedStyle(document.getElementById('host').shadowRoot.querySelector('.b')).display !== 'none');
  const res = await page.evaluate(hideConsent);
  assert.deepEqual(res.found, ['shadow div']);
  assert.equal(await shown(), false);
  await page.evaluate(showConsent);
  assert.equal(await shown(), true);
});

test('hideConsent: nothing to hide on a page without a banner, and text in the page is left alone', async () => {
  await content(`${hero}<p id="p">Read our cookie policy. <button>Accept</button></p>`);
  const res = await page.evaluate(hideConsent);
  assert.deepEqual(res, { hidden: 0, found: [] });
  assert.equal(await visible('#p'), true);
});

test('showConsent: brings everything back as it was', async () => {
  await content(`${hero}<div id="CybotCookiebotDialog" style="position:fixed;bottom:0;width:100%;height:100px">Cookies <button>Allow all</button></div>
    <div id="bar" style="display:flex;position:fixed;top:0;width:100%;height:60px">We use cookies <button>OK</button></div>`);
  await page.evaluate(hideConsent);
  assert.equal(await visible('#CybotCookiebotDialog'), false);
  assert.equal(await visible('#bar'), false);
  await page.evaluate(showConsent);
  assert.equal(await visible('#CybotCookiebotDialog'), true);
  assert.equal(await page.$eval('#bar', (el) => el.style.display), 'flex');
  assert.equal(await page.$$eval('[data-trove-hidden], #trove-hide-consent', (els) => els.length), 0);
});

test('findScroller: a page that scrolls the window', async () => {
  await content('<div style="height:4000px;background:linear-gradient(#000,#fff)"></div>');
  const res = await page.evaluate(findScroller);
  assert.deepEqual(res, { H: 4000, h: 900, y: 0, inner: false });
  await page.evaluate(scrollPage, 1200);
  assert.equal(await page.evaluate(() => window.scrollY), 1200);
});

test('findScroller: a page that scrolls a full-height container', async () => {
  await content(`<style>html,body{height:100%;overflow:hidden}</style>
    <aside style="position:fixed;left:0;top:0;width:200px;height:100%;overflow:auto"><div style="height:1500px"></div></aside>
    <main id="main" style="height:100%;overflow-y:auto"><div style="height:5000px"></div></main>`);
  const res = await page.evaluate(findScroller);
  assert.deepEqual(res, { H: 5000, h: 900, y: 0, inner: true });
  assert.equal(await page.$eval('#main', (el) => el.hasAttribute('data-trove-scroller')), true);
  await page.evaluate(scrollPage, 2000);
  assert.equal(await page.$eval('#main', (el) => el.scrollTop), 2000);
  assert.equal(await page.evaluate(() => window.scrollY), 0);
});

test('scrollerBox: the container inside a fixed frame, or null for the window', async () => {
  const { scrollerBox } = await import('../lib/page.js');
  await content(`<style>html,body{height:100%;overflow:hidden;margin:0}</style><nav style="position:fixed;left:0;top:0;width:150px;height:100%"></nav>
    <main id="main" style="position:absolute;left:150px;top:70px;width:1140px;height:800px;overflow-y:auto"><div style="height:6000px"></div></main>`);
  await page.evaluate(findScroller);
  assert.deepEqual(await page.evaluate(scrollerBox), { x: 150, y: 70, w: 1140, h: 800 });
  await content('<div style="height:4000px"></div>');
  await page.evaluate(findScroller);
  assert.equal(await page.evaluate(scrollerBox), null);
});

test('findScroller: a short page stays the window, and an old mark is cleared', async () => {
  await content('<div id="old" data-trove-scroller style="height:300px"></div><div style="height:600px"></div>');
  const res = await page.evaluate(findScroller);
  assert.equal(res.inner, false);
  assert.equal(await page.$$eval('[data-trove-scroller]', (els) => els.length), 0);
});

test('hideFixed: fixed and sticky elements are hidden once, and showFixed brings them back', async () => {
  const { hideFixed, showFixed } = await import('../lib/page.js');
  await content(`<header id="h" style="position:sticky;top:0;height:60px;background:#000"></header><div id="chat" style="position:fixed;right:0;bottom:0;width:60px;height:60px;visibility:visible"></div><main id="m" style="height:3000px"></main>`);
  assert.equal(await page.evaluate(hideFixed), 2);
  assert.equal(await page.evaluate(hideFixed), 0);
  const vis = () => page.$$eval('#h, #chat, #m', (els) => els.map((e) => getComputedStyle(e).visibility));
  assert.deepEqual(await vis(), ['hidden', 'hidden', 'visible']);
  await page.evaluate(showFixed);
  assert.deepEqual(await vis(), ['visible', 'visible', 'visible']);
  assert.equal(await page.$eval('#chat', (e) => e.style.visibility), 'visible');
});

test('hideFixed before every frame: a header that turns fixed further down is hidden from the frame it turns fixed in', async () => {
  const { hideFixed, scrollPage, showFixed } = await import('../lib/page.js');
  // A nav that sits in the page until 1000 px down, then turns fixed (as many sites do with a scroll listener).
  await content(`<div style="height:300px;background:#123"></div><nav id="nav" style="height:60px;background:#e00"></nav><main style="height:4000px"></main>
    <script>addEventListener('scroll', () => { document.getElementById('nav').style.position = scrollY > 1000 ? 'fixed' : 'static'; document.getElementById('nav').style.top = '0'; });</script>`);
  // Frame 2 (600 px down): nothing fixed yet.
  await page.evaluate(scrollPage, 600);
  await page.waitForTimeout(50);
  assert.equal(await page.evaluate(hideFixed), 0);
  // Frame 3 (1200 px down): the nav is fixed now, so this frame's run hides it.
  await page.evaluate(scrollPage, 1200);
  await page.waitForTimeout(50);
  assert.equal(await page.evaluate(hideFixed), 1);
  assert.equal(await page.$eval('#nav', (e) => getComputedStyle(e).visibility), 'hidden');
  await page.evaluate(showFixed);
  assert.equal(await page.$eval('#nav', (e) => getComputedStyle(e).visibility), 'visible');
});

test('hideFixed: the scrolling container and a fixed frame around it stay (their content is what scrolls)', async () => {
  const { findScroller, hideFixed, showFixed } = await import('../lib/page.js');
  // Like Active Theory: a fixed, full-window element that scrolls, plus a fixed badge.
  await content(`<div id="frame" style="position:fixed;inset:0"><div id="scroll" style="position:absolute;inset:0;overflow-y:auto"><div style="height:6000px;background:linear-gradient(#123,#456)"></div></div></div><div id="badge" style="position:fixed;right:10px;bottom:10px;width:40px;height:40px;background:#e00"></div>`);
  const dims = await page.evaluate(findScroller);
  assert.equal(dims.inner, true);
  assert.equal(await page.evaluate(hideFixed), 1);
  const vis = await page.$$eval('#frame, #scroll, #badge', (els) => Object.fromEntries(els.map((e) => [e.id, getComputedStyle(e).visibility])));
  assert.deepEqual(vis, { frame: 'visible', scroll: 'visible', badge: 'hidden' });
  await page.evaluate(showFixed);
});

test('hideAt: hides the small thing at a point the seam check found stuck, not a full-window canvas', async () => {
  const { hideAt, showFixed } = await import('../lib/page.js');
  await content(`<canvas id="c" width="1440" height="900" style="position:absolute;inset:0"></canvas><span id="menu" style="position:absolute;top:20px;right:40px;width:80px;height:24px;background:#000">Menu</span><main style="height:3000px"></main>`);
  assert.equal(await page.evaluate(hideAt, [{ x: 1360, y: 30 }, { x: 700, y: 450 }]), 1);
  const vis = await page.$$eval('#menu, #c', (els) => Object.fromEntries(els.map((e) => [e.id, getComputedStyle(e).visibility])));
  assert.deepEqual(vis, { menu: 'hidden', c: 'visible' });
  await page.evaluate(showFixed);
  assert.equal(await page.$eval('#menu', (e) => getComputedStyle(e).visibility), 'visible');
});

test('wakePage: scrolls down and comes back to the top', async () => {
  const { wakePage } = await import('../lib/page.js');
  await content('<div style="height:6000px"></div>');
  await page.evaluate(() => { window.maxY = 0; addEventListener('scroll', () => { window.maxY = Math.max(window.maxY, scrollY); }); });
  await page.evaluate(wakePage, 2700);
  assert.equal(await page.evaluate(() => scrollY), 0);
  assert.ok((await page.evaluate(() => window.maxY)) >= 2600);
});

test('hideScrollbars: a style that hides them, removed by showScrollbars', async () => {
  const { hideScrollbars, showScrollbars } = await import('../lib/page.js');
  await content('<div style="height:4000px"></div>');
  const sbw = () => page.evaluate(() => window.innerWidth - document.documentElement.clientWidth);
  await page.evaluate(hideScrollbars);
  await page.evaluate(hideScrollbars);
  assert.equal(await page.$$eval('#trove-hide-scrollbars', (e) => e.length), 1);
  assert.equal(await sbw(), 0);
  await page.evaluate(showScrollbars);
  assert.equal(await page.$$eval('#trove-hide-scrollbars', (e) => e.length), 0);
});
