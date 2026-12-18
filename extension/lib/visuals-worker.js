// The worker side of the Visuals hover button (visuals-hover.js draws it on the page).
// It downloads the picture, shrinks it to a 480 px WebP, and commits the file and its line in
// src/data/visuals.json to the Trove repo as one commit. It also handles Tags, Undo/Remove,
// the right-click "Add to Trove Visuals" item and pictures waiting for the connection.
//
// What is saved where (chrome.storage.local):
//   trove:visuals-saved   { [imageKey]: { id, sectionId, section, tags, at } } (the page shows a check)
//   trove:visuals-queue   pictures made while offline, sent when the connection is back
//   trove:visuals-sections the chip menu's sections, from the last read of visuals.json

import { createClient, toBase64 } from './github.js';
import { getSettings } from './settings.js';
import { INBOX_ID, QUALITY, VISUALS_PATH, fitSize, imageKey, parseVisuals, planAdd, planRemove, planTags, sectionsOf, stripWebp, toJson } from './visuals.js';

export const SAVED_KEY = 'trove:visuals-saved';
export const QUEUE_KEY = 'trove:visuals-queue';
export const SECTIONS_KEY = 'trove:visuals-sections';
const MENU_ID = 'trove-add-visual';

const store = () => chrome.storage.local;

async function getSaved() {
  const got = await store().get({ [SAVED_KEY]: {} });
  return got[SAVED_KEY] && typeof got[SAVED_KEY] === 'object' ? got[SAVED_KEY] : {};
}
async function setSaved(key, value) {
  const saved = await getSaved();
  if (value) saved[key] = value;
  else delete saved[key];
  await store().set({ [SAVED_KEY]: saved });
}
async function forgetId(id) {
  const saved = await getSaved();
  let changed = false;
  for (const [k, v] of Object.entries(saved)) if (v?.id === id) {
    delete saved[k];
    changed = true;
  }
  if (changed) await store().set({ [SAVED_KEY]: saved });
}

// ---- the picture ------------------------------------------------------------------------

export class BlockedError extends Error {
  constructor(message) {
    super(message);
    this.code = 'BLOCKED';
  }
}

// The image's bytes. The extension may fetch from any site, so CORS doesn't stop it; a site
// that refuses (403, hotlink protection, a login wall) or sends something that is not an
// image counts as blocked and the visible part is taken from the screen instead.
async function download(url) {
  if (!/^https?:|^data:image\//.test(url)) throw new BlockedError('Not a web address.');
  let res;
  try {
    res = await fetch(url, { credentials: 'include', cache: 'force-cache', redirect: 'follow' });
  } catch (err) {
    if (navigator.onLine === false) throw Object.assign(new Error('Offline.'), { kind: 'network' });
    throw new BlockedError('The site refused the download.');
  }
  if (!res.ok) throw new BlockedError(`The site answered ${res.status}.`);
  const blob = await res.blob();
  if (!blob.size || (blob.type && !blob.type.startsWith('image/'))) throw new BlockedError('The address is not an image.');
  return blob;
}

// Any picture → WebP of at most 480 px on its longest side. Halving steps first so a big
// source doesn't turn grainy; the canvas keeps no EXIF or colour-profile metadata.
export async function shrink(source, crop = null) {
  const bmp = crop ? await createImageBitmap(source, crop.x, crop.y, crop.w, crop.h) : await createImageBitmap(source);
  const { w, h } = fitSize(bmp.width, bmp.height);
  let src = bmp;
  let sw = bmp.width;
  let sh = bmp.height;
  while (sw / 2 >= w * 1.01 && sh / 2 >= h * 1.01) {
    const half = new OffscreenCanvas(Math.round(sw / 2), Math.round(sh / 2));
    const hc = half.getContext('2d');
    hc.imageSmoothingQuality = 'high';
    hc.drawImage(src, 0, 0, half.width, half.height);
    src = half;
    sw = half.width;
    sh = half.height;
  }
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, w, h);
  bmp.close?.();
  const out = await canvas.convertToBlob({ type: 'image/webp', quality: QUALITY });
  const bytes = stripWebp(new Uint8Array(await out.arrayBuffer()));
  return { bytes, w, h, size: bytes.length };
}

// The part of the visible tab the image covers, for a site that blocks the download. The
// page hides the Trove button first so it isn't in the picture.
async function grabFromScreen(tab, rect) {
  await chrome.tabs.sendMessage(tab.id, { type: 'visual-hide' }).catch(() => {});
  let dataUrl;
  try {
    dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
  } finally {
    chrome.tabs.sendMessage(tab.id, { type: 'visual-show' }).catch(() => {});
  }
  const blob = await (await fetch(dataUrl)).blob();
  const shot = await createImageBitmap(blob);
  const scale = shot.width / (rect.vw || shot.width);
  const x = Math.max(0, Math.round(rect.x * scale));
  const y = Math.max(0, Math.round(rect.y * scale));
  const w = Math.min(shot.width - x, Math.round((rect.w + Math.min(0, rect.x)) * scale));
  const h = Math.min(shot.height - y, Math.round((rect.h + Math.min(0, rect.y)) * scale));
  shot.close?.();
  if (w < 8 || h < 8) throw new Error('The image is not on the screen.');
  return shrink(blob, { x, y, w, h });
}

// ---- GitHub -------------------------------------------------------------------------------

async function client() {
  return createClient(await getSettings());
}

async function readVisuals(c, commitSha) {
  const text = await c.readText(commitSha, VISUALS_PATH);
  if (text === null) throw Object.assign(new Error('Trove has no Visuals data file yet (src/data/visuals.json). Merge the Visuals update first.'), { code: 'NO_DATA' });
  return parseVisuals(text);
}

async function rememberSections(data) {
  const sections = sectionsOf(data);
  await store().set({ [SECTIONS_KEY]: { at: Date.now(), sections } });
  return sections;
}

// The chip menu's sections: the last read, refreshed from GitHub when older than a minute.
export async function sections({ fresh = false } = {}) {
  const got = (await store().get({ [SECTIONS_KEY]: null }))[SECTIONS_KEY];
  if (got?.sections?.length && !fresh && Date.now() - got.at < 60000) return got.sections;
  try {
    const c = await client();
    return rememberSections(await readVisuals(c, c.branch));
  } catch {
    return got?.sections?.length ? got.sections : sectionsOf([]);
  }
}

// One picture → one commit. `pic` holds the WebP (base64) and what to write about it.
async function commitPicture(pic) {
  const c = await client();
  const res = await c.commitFiles(async (head) => {
    const data = await readVisuals(c, head.commitSha);
    const p = planAdd(data, { sectionId: pic.sectionId, newTitle: pic.newTitle, picture: pic.picture, today: pic.today });
    return {
      files: [
        { path: p.path, base64: pic.webp },
        { path: VISUALS_PATH, text: toJson(p.data) },
      ],
      message: `Add Visual · ${p.sectionTitle}: ${p.entry.alt}\n\n${pic.picture.url || pic.picture.src}\nSaved with the Trove extension (${p.entry.w}×${p.entry.h} WebP).`,
      entry: p.entry,
      sectionId: p.sectionId,
      sectionTitle: p.sectionTitle,
      data: p.data,
    };
  });
  await rememberSections(res.data).catch(() => {});
  const value = { id: res.entry.id, sectionId: res.sectionId, section: res.sectionTitle, tags: res.entry.tags || [], at: Date.now() };
  await setSaved(pic.key, value);
  return value;
}

const isNetwork = (err) => err?.kind === 'network';

// ---- the offline queue --------------------------------------------------------------------

async function queue() {
  const got = await store().get({ [QUEUE_KEY]: [] });
  return Array.isArray(got[QUEUE_KEY]) ? got[QUEUE_KEY] : [];
}

let flushing = null;
export function flushQueue() {
  if (flushing) return flushing;
  flushing = (async () => {
    for (const pic of await queue()) {
      try {
        await commitPicture(pic);
      } catch (err) {
        if (isNetwork(err)) break; // still offline: try again later
      }
      // Sent, or failed for good (it can't ever be sent): off the queue either way.
      const rest = (await queue()).filter((q) => q.qid !== pic.qid);
      await store().set({ [QUEUE_KEY]: rest });
    }
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

// ---- the save --------------------------------------------------------------------------

function keepAlive() {
  const timer = setInterval(() => chrome.runtime.getPlatformInfo().catch(() => {}), 20000);
  return () => clearInterval(timer);
}

// msg: { src, key, alt, url, host, rect: { x, y, w, h, vw }, sectionId, newTitle, tags }
export async function saveVisual(msg, tab) {
  const stop = keepAlive();
  try {
    let pic;
    let from = 'download';
    let was = 0;
    try {
      const blob = await download(msg.src);
      was = blob.size;
      pic = await shrink(blob);
    } catch (err) {
      if (isNetwork(err)) throw err;
      // Blocked or not decodable (an SVG, say): take it from the screen.
      if (!tab || !msg.rect) throw err;
      pic = await grabFromScreen(tab, msg.rect);
      from = 'screen';
    }
    const job = {
      qid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      key: msg.key || imageKey(msg.src),
      sectionId: msg.sectionId || INBOX_ID,
      newTitle: msg.newTitle || '',
      picture: { url: msg.url || '', alt: msg.alt || '', src: msg.src, host: msg.host || '', w: pic.w, h: pic.h, tags: msg.tags || [] },
      webp: toBase64(pic.bytes),
      today: new Date().toLocaleDateString('en-CA'),
    };
    const sizes = { size: pic.size, was, w: pic.w, h: pic.h, from };
    if (navigator.onLine === false) return queueIt(job, sizes);
    try {
      await flushQueue().catch(() => {});
      const saved = await commitPicture(job);
      return { ok: true, state: from === 'screen' ? 'screen' : 'saved', ...saved, ...sizes };
    } catch (err) {
      if (isNetwork(err)) return queueIt(job, sizes);
      throw err;
    }
  } finally {
    stop();
  }
}

async function queueIt(job, sizes) {
  await store().set({ [QUEUE_KEY]: [...(await queue()), job] });
  // The page shows the check already: it is saved on this computer and goes up later.
  await setSaved(job.key, { id: '', queued: job.qid, sectionId: job.sectionId, section: job.newTitle || 'Inbox', tags: job.picture.tags, at: Date.now() });
  return { ok: true, state: 'queued', id: '', sectionId: job.sectionId, section: job.newTitle || 'Inbox', ...sizes };
}

export async function setTags({ id, key, tags }) {
  const saved = await getSaved();
  const entry = saved[key];
  // A picture still waiting for the connection: its tags change in the queue.
  if (!id && entry?.queued) {
    const list = await queue();
    const job = list.find((q) => q.qid === entry.queued);
    if (job) {
      job.picture.tags = tags;
      await store().set({ [QUEUE_KEY]: list });
    }
    await setSaved(key, { ...entry, tags });
    return { ok: true, tags };
  }
  const c = await client();
  const res = await c.commitFiles(async (head) => {
    const data = await readVisuals(c, head.commitSha);
    const p = planTags(data, id, tags);
    const n = p.entry.tags?.length || 0;
    return { files: [{ path: VISUALS_PATH, text: toJson(p.data) }], message: `Visual tags: ${p.entry.alt}\n\n${n ? p.entry.tags.join(', ') : 'No tags'}\nSaved with the Trove extension.`, entry: p.entry };
  });
  if (entry) await setSaved(key, { ...entry, tags: res.entry.tags || [] });
  return { ok: true, tags: res.entry.tags || [] };
}

export async function removeVisual({ id, key }) {
  const saved = await getSaved();
  const entry = saved[key];
  if (!id && entry?.queued) {
    await store().set({ [QUEUE_KEY]: (await queue()).filter((q) => q.qid !== entry.queued) });
    await setSaved(key, null);
    return { ok: true };
  }
  const c = await client();
  await c.commitFiles(async (head) => {
    const data = await readVisuals(c, head.commitSha);
    const p = planRemove(data, id);
    if (!p) throw Object.assign(new Error('Already gone.'), { code: 'EMPTY' });
    return {
      files: [{ path: VISUALS_PATH, text: toJson(p.data) }, ...(p.path ? [{ path: p.path, remove: true }] : [])],
      message: `Remove Visual: ${p.entry.alt}\n\nRemoved with the Trove extension.`,
    };
  }).catch((err) => {
    if (err.code !== 'EMPTY') throw err;
  });
  if (key) await setSaved(key, null);
  await forgetId(id);
  return { ok: true };
}

// ---- wiring -----------------------------------------------------------------------------

const asAnswer = (err) => ({ ok: false, message: err?.message || String(err), kind: err?.kind || '', code: err?.code || '' });

function addMenu() {
  chrome.contextMenus?.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_ID, title: 'Add to Trove Visuals', contexts: ['image'] }, () => void chrome.runtime.lastError);
  });
}

function notify(title, message) {
  chrome.notifications?.create(`trove-visual:${Date.now()}`, { type: 'basic', iconUrl: 'icons/icon-128.png', title, message: message || '' }).catch(() => {});
}

// The page script, injected when the page was open before the extension (re)loaded.
async function tellPage(tabId, msg) {
  try {
    return await chrome.tabs.sendMessage(tabId, msg);
  } catch {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['visuals-hover.js'] });
    return chrome.tabs.sendMessage(tabId, msg);
  }
}

export function listenForVisuals() {
  chrome.runtime.onInstalled.addListener(addMenu);
  chrome.runtime.onStartup?.addListener(addMenu);
  chrome.contextMenus?.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== MENU_ID || !tab?.id) return;
    tellPage(tab.id, { type: 'visual-context', srcUrl: info.srcUrl })
      .then((shown) => {
        if (shown) return;
        // No picture on the page to show the button on (a frame, say): save it anyway.
        let host = '';
        try {
          host = new URL(info.pageUrl || tab.url).hostname;
        } catch {}
        return saveVisual({ src: info.srcUrl, url: info.pageUrl || tab.url, alt: tab.title || '', host }, null).then((res) => notify(res.ok ? 'Saved to Trove Visuals' : 'Not saved to Trove Visuals', res.ok ? `Visuals · ${res.section || res.sectionTitle || 'Inbox'}` : res.message));
      })
      .catch((err) => notify('Not saved to Trove Visuals', err?.message || String(err)));
  });

  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    switch (msg?.type) {
      case 'visual-sections':
        sections({ fresh: Boolean(msg.fresh) }).then((list) => reply({ ok: true, sections: list }), (err) => reply(asAnswer(err)));
        return true;
      case 'visual-save':
        saveVisual(msg, sender.tab).then(reply, (err) => reply(asAnswer(err)));
        return true;
      case 'visual-tags':
        setTags(msg).then(reply, (err) => reply(asAnswer(err)));
        return true;
      case 'visual-remove':
        removeVisual(msg).then(reply, (err) => reply(asAnswer(err)));
        return true;
      case 'visual-online':
        flushQueue().then(() => reply({ ok: true }), () => reply({ ok: false }));
        return true;
      case 'visual-options':
        chrome.runtime.openOptionsPage().catch(() => {});
        return false;
      default:
        return false;
    }
  });

  // Pictures made offline in an earlier worker go up now if the connection is back.
  flushQueue().catch(() => {});
}
