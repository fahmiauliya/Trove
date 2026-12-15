// Captures one component from a site for the Components tab: a short looping
// video (or a still) of the element on the page's own background, inside a
// stage of a fixed ratio. Writes public/components/<slug>.mp4 (H.264, no
// audio) plus <slug>.webp (the first frame, used as the poster) and prints the
// `media` line to paste into the item in src/data/components.json.
//
//   npm run component -- --url https://orbkit.zzzzshawn.cloud --selector canvas --out orbkit
//
//   --url <url>         page to open (required)
//   --selector <css>    the component (first match; --index n picks another match)
//   --up <n>            climb n ancestors from the match (the card around a canvas, say)
//   --solo              hide everything else on the page, so only the component shows on the page background
//   --zoom <f>          CSS-zoom the element before measuring (0.7 shows it at 70% with more room around it)
//   --shrink <f>        after capture, scale the picture down and pad it with the corner colour (0.7 = 70%)
//   --clip x,y,w,h      instead of --selector: a box in CSS pixels of the viewport
//   --out <slug>        file name (required)
//   --seconds <n>       video length in seconds; 0 = still image only (default 6)
//   --ratio <w:h>       stage ratio, e.g. 4:3, 1:1, 16:10, 4:5 (default 4:3)
//   --pad <px>          space kept around the element (default 48)
//   --width <px>        output width in pixels (default 800; captured at 2x)
//   --viewport WxH      browser size (default 1280x800)
//   --prep "<js>"       JavaScript run in the page before capture (open a tab, scroll…)
//   --hide "<css>"      selectors to hide (cookie banners, navigation), comma separated
//   --css "<css>"       extra stylesheet injected before capture
//   --wait <ms>         settle time before capture (default 1500)
//   --hover <css>       move the mouse over this element 1s into the recording
//   --click <css>       click this element 1s into the recording; "<css>@1,2.5,4" clicks at those seconds
//   --orbit <r>         move the pointer in a circle around the stage centre during the recording
//                       (r = radius as a fraction of the stage's shorter side, e.g. 0.3), for hover effects
//   --dark              emulate prefers-color-scheme: dark
//   --headed            show the browser
//
// Needs Chromium once: npx playwright install chromium

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = resolve(ROOT, 'public/components');

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) o[key] = true;
    else { o[key] = next; i += 1; }
  }
  return o;
}

// Stage box: the element plus padding, grown (never shrunk) to the ratio,
// centred on the element and kept inside the viewport.
function stageFor(box, pad, ratio, vw, vh) {
  let w = box.width + pad * 2;
  let h = box.height + pad * 2;
  if (w / h < ratio) w = h * ratio;
  else h = w / ratio;
  w = Math.min(w, vw);
  h = Math.min(h, vh);
  if (w / h > ratio + 1e-6) w = h * ratio;
  else if (w / h < ratio - 1e-6) h = w / ratio;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  let x = cx - w / 2;
  let y = cy - h / 2;
  x = Math.max(0, Math.min(x, vw - w));
  y = Math.max(0, Math.min(y, vh - h));
  return { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) };
}

export async function captureComponent(opts) {
  const {
    url, selector, clip: clipArg, out, seconds = 6, ratio: ratioArg = '4:3', pad = 48, width = 800,
    viewport: vpArg = '1280x800', prep, hide, css, wait = 1500, hover, click, orbit = 0, zoom = 0, shrink = 0, dark = false, headed = false, index = 0, up = 0, solo = false, verbose = false, gpu = false,
  } = opts;
  if (!url || !out) throw new Error('--url and --out are required');
  const [rw, rh] = String(ratioArg).split(':').map(Number);
  const ratio = rw / rh;
  const [vw, vh] = String(vpArg).split('x').map(Number);
  const secs = Number(seconds);
  const video = secs > 0;
  mkdirSync(OUT_DIR, { recursive: true });
  const tmp = mkdtempSync(resolve(tmpdir(), 'trove-component-'));

  const browser = await chromium.launch({ headless: !headed, ...(gpu ? { channel: 'chromium' } : {}), args: [...(gpu ? ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--hide-scrollbars'] });
  const context = await browser.newContext({
    viewport: { width: vw, height: vh },
    deviceScaleFactor: 2,
    colorScheme: dark ? 'dark' : 'light',
    reducedMotion: 'no-preference',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
  });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 }).catch(() => {});
  const hideCss = hide ? `${hide} { display: none !important; }` : '';
  const cursorCss = '*, *::before, *::after { cursor: none !important; }';
  await page.addStyleTag({ content: [hideCss, css || '', cursorCss].join('\n') }).catch(() => {});
  if (prep) await page.evaluate(prep);

  // Find the box.
  let box;
  if (clipArg) {
    const [x, y, w, h] = String(clipArg).split(',').map(Number);
    box = { x, y, width: w, height: h };
  } else if (selector) {
    let el = page.locator(selector).nth(Number(index));
    await el.waitFor({ state: 'visible', timeout: 20_000 });
    for (let i = 0; i < Number(up); i += 1) el = el.locator('xpath=..');
    if (solo) {
      // Everything that is not an ancestor or a descendant of the element is
      // hidden (visibility, so the layout and the page background stay).
      await el.evaluate((node) => {
        let n = node;
        while (n && n !== document.body) {
          for (const sib of n.parentElement.children) if (sib !== n) sib.style.setProperty('visibility', 'hidden', 'important');
          n = n.parentElement;
        }
      });
    }
    if (Number(zoom) > 0) await el.evaluate((node, z) => { node.style.zoom = String(z); }, Number(zoom));
    await el.scrollIntoViewIfNeeded();
    await el.evaluate((node) => node.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
    await page.waitForTimeout(300);
    box = await el.boundingBox();
  } else throw new Error('--selector or --clip is required');
  if (!box) throw new Error('element not visible');
  const stage = stageFor(box, Number(pad), ratio, vw, vh);
  await page.waitForTimeout(Number(wait));

  const mp4 = resolve(OUT_DIR, `${out}.mp4`);
  const webp = resolve(OUT_DIR, `${out}.webp`);
  const outW = Math.round(Number(width) / 2) * 2;
  const outH = Math.round((outW / ratio) / 2) * 2;

  if (!video) {
    const png = resolve(tmp, 'still.png');
    await page.screenshot({ clip: stage, type: 'png', path: png });
    const bg = await cornerColor(png);
    await shrinkStill(png, webp, outW, outH, Number(shrink), bg);
    await browser.close();
    rmSync(tmp, { recursive: true, force: true });
    console.log(`✓ ${out}.webp ${outW}×${outH}`);
    console.log(`  media: { image: '/components/${out}.webp', w: ${outW}, h: ${outH}, bg: '${bg}' },`);
    return { image: `/components/${out}.webp`, w: outW, h: outH, bg };
  }

  // Video: frames are taken one by one under CDP virtual time, so every frame
  // is exactly 1/30 s apart whatever the capture speed, and each one is a true
  // 2x screenshot of the stage. Mouse actions run 1 s in.
  const fps = 30;
  const total = Math.round(secs * fps);
  const cdp = await context.newCDPSession(page);
  const framesDir = resolve(tmp, 'frames');
  mkdirSync(framesDir, { recursive: true });
  const step = 1000 / fps;
  const advance = () =>
    new Promise((done) => {
      cdp.once('Emulation.virtualTimeBudgetExpired', done);
      cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: step }).catch(done);
    });
  await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
  const scroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
  const pageClip = { x: stage.x + scroll.x, y: stage.y + scroll.y, width: stage.width, height: stage.height, scale: 1 };
  const hoverAt = fps; // 1 s in
  const [clickSel, clickTimes] = click ? String(click).split('@') : [null, null];
  const clickAt = new Set((clickTimes ? clickTimes.split(',') : ['1']).map((t) => Math.round(Number(t) * fps)));
  const radius = Number(orbit) * Math.min(stage.width, stage.height);
  const started = Date.now();
  for (let i = 0; i < total; i += 1) {
    if (i === hoverAt && hover) await page.hover(hover, { force: true }).catch(() => {});
    if (clickSel && clickAt.has(i)) await page.click(clickSel, { force: true }).catch(() => {});
    if (radius > 0) {
      const a = (i / total) * Math.PI * 2;
      await page.mouse.move(stage.x + stage.width / 2 + Math.cos(a) * radius, stage.y + stage.height / 2 + Math.sin(a) * radius);
    }
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', clip: pageClip, captureBeyondViewport: false });
    writeFileSync(resolve(framesDir, `${String(i).padStart(4, '0')}.png`), Buffer.from(shot.data, 'base64'));
    await advance();
    if (verbose && i % fps === 0) console.log(`  frame ${i}/${total} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  }
  await browser.close();

  const first = resolve(framesDir, '0000.png');
  const bg = await cornerColor(first);
  const f = Number(shrink) > 0 ? Number(shrink) : 1;
  const inner = `scale=${Math.round((outW * f) / 2) * 2}:${Math.round((outH * f) / 2) * 2}:flags=lanczos`;
  const padTo = f < 1 ? `,pad=${outW}:${outH}:(ow-iw)/2:(oh-ih)/2:color=${bg}` : '';
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(fps), '-i', resolve(framesDir, '%04d.png'),
    '-vf', `${inner}${padTo},format=yuv420p`, '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-movflags', '+faststart', mp4]);
  await shrinkStill(first, webp, outW, outH, f, bg);
  rmSync(tmp, { recursive: true, force: true });
  const size = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size', '-of', 'csv=p=0', mp4]).toString().trim();
  console.log(`✓ ${out}.mp4 ${outW}×${outH} (${size.replace(',', 's, ')} bytes) + ${out}.webp`);
  console.log(`  media: { video: '/components/${out}.mp4', poster: '/components/${out}.webp', w: ${outW}, h: ${outH}, bg: '${bg}' },`);
  return { video: `/components/${out}.mp4`, poster: `/components/${out}.webp`, w: outW, h: outH, bg };
}

// The still (or poster) at the output size; with a factor below 1 the picture
// is scaled down and padded with the background colour.
async function shrinkStill(src, dest, outW, outH, f, bg) {
  const hex = bg.replace('#', '');
  const background = { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16) };
  if (f > 0 && f < 1) {
    const w = Math.round((outW * f) / 2) * 2;
    const h = Math.round((outH * f) / 2) * 2;
    const inner = await sharp(src).resize(w, h, { fit: 'cover' }).png().toBuffer();
    await sharp({ create: { width: outW, height: outH, channels: 3, background } }).composite([{ input: inner, left: Math.round((outW - w) / 2), top: Math.round((outH - h) / 2) }]).webp({ quality: 88 }).toFile(dest);
  } else await sharp(src).resize(outW, outH, { fit: 'cover' }).webp({ quality: 88 }).toFile(dest);
}

// The page colour at the stage's top-left corner, as a hex string: the tile
// shows it behind the poster so nothing flashes white or gray while loading.
async function cornerColor(file) {
  const { data } = await sharp(file).extract({ left: 2, top: 2, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
  return `#${[data[0], data[1], data[2]].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  captureComponent(parseArgs(process.argv.slice(2))).catch((err) => {
    console.error(`✗ ${err.message}`);
    process.exit(1);
  });
}
