// Saves and the tall picture run here, not in the popup, so closing the popup (Esc)
// never stops one.
//
// The tall picture: the popup sends { type: 'tall-start' } as soon as it has the top
// screenshot; the capture runs here and tells any open popup how far it is
// ({ type: 'tall', tabId, state }). Save can be pressed before it is done: the save
// waits for it here, so the popup may close.
//
// Saves: the popup sends { type: 'save', … }; the answer comes back to it if it is
// still open, and the toolbar badge shows ✓ or ! either way. A save that failed is kept
// (with its pictures) until the next popup on that page shows the error and tries again.

import { normalizeUrl, planSave, planUpdate } from './lib/core.js';
import { createClient } from './lib/github.js';
import { getSettings } from './lib/settings.js';
import { shootTall } from './lib/tall.js';
import { listenForNotes, withPopupNote } from './lib/notes.js';

const pending = new Map(); // normalised URL → Promise of the save result
const talls = new Map(); // tab id → { url, status, k, n, webp, error, promise }
const failed = new Map(); // normalised URL → { req, error }

// ---- the tall picture -----------------------------------------------------------

// What a popup needs to show it (the picture as a data URL, no raw bytes).
function tallState(job) {
  if (!job) return null;
  const w = job.webp;
  return {
    status: job.status,
    k: job.k,
    n: job.n,
    error: job.error || '',
    webp: w ? { dataUrl: w.dataUrl, size: w.size, w: w.w, h: w.h, trimmed: w.trimmed, edge: w.edge } : null,
  };
}

function tell(tabId, job) {
  chrome.runtime.sendMessage({ type: 'tall', tabId, url: job.url, state: tallState(job) }).catch(() => {});
}

function startTall(tab, url) {
  // A capture still running in this tab (an earlier page, or a Try again) stops.
  const old = talls.get(tab.id);
  if (old) old.stopped = true;
  const job = { url: normalizeUrl(url), status: 'loading', k: 0, n: 0, webp: null, error: '', stopped: false };
  talls.set(tab.id, job);
  tell(tab.id, job);
  const run = (old?.promise || Promise.resolve()).catch(() => {});
  job.promise = run.then(() => shootTall(tab, ({ k, n }) => {
    if (job.stopped) throw new Error('Stopped: another capture started in this tab.');
    job.k = k;
    job.n = n;
    tell(tab.id, job);
  })).then((res) => {
    job.status = res.status;
    job.webp = res.webp || null;
    job.error = res.error || '';
    tell(tab.id, job);
    return job;
  });
  return job;
}

// The tab's job for this page, if there is one.
function tallFor(tabId, url) {
  const job = talls.get(tabId);
  return job && job.url === normalizeUrl(url) ? job : null;
}

chrome.tabs.onRemoved.addListener((tabId) => talls.delete(tabId));

// ---- saving ---------------------------------------------------------------------

async function runSave(req) {
  // Wait for the tall picture when the popup asked for it and it is still coming.
  if (req.tallTab != null && !req.tall) {
    const job = tallFor(req.tallTab, req.url);
    if (job) {
      await job.promise;
      if (job.status === 'ok') {
        req.tall = job.webp.base64;
        req.trimmed = job.webp.trimmed;
        req.edge = job.webp.edge;
      }
    }
  }
  const settings = await getSettings();
  const client = createClient(settings);
  const fields = { folderPath: req.folderPath, newFolder: req.newFolder, name: req.name, tags: req.tags, pageType: req.pageType, tall: Boolean(req.tall), trimmed: Boolean(req.trimmed), edge: req.edge };
  const plan = req.mode === 'update' ? (tree) => planUpdate({ tree, url: req.url, ...fields }) : (tree) => planSave({ tree, url: req.url, ...fields });
  const message = (entry) =>
    `${req.mode === 'update' ? 'Bookmark updated' : 'Bookmark'}: ${entry.name}\n\n${entry.url}\nSaved with the Trove extension.`;
  // req.tall: the tall picture's WebP bytes (base64), or nothing to keep the bookmark's as it is.
  const res = await client.save({ plan: withPopupNote(plan, req.note), webp: req.webp || null, tall: req.tall || null, message });
  await chrome.storage.local.set({ lastFolder: res.folderPath });
  return { ok: true, entry: res.entry, folderPath: res.folderPath, commitSha: res.commitSha, branch: settings.branch, repo: settings.repo };
}

async function badge(text, color) {
  try {
    await chrome.action.setBadgeBackgroundColor({ color });
    await chrome.action.setBadgeText({ text });
    if (text === '✓') setTimeout(() => chrome.action.setBadgeText({ text: '' }), 4000);
  } catch {}
}

function save(req) {
  const key = normalizeUrl(req.url);
  if (pending.has(key)) return pending.get(key);
  failed.delete(key);
  const job = runSave(req)
    .then((r) => {
      badge('✓', '#1a7f37');
      return r;
    })
    .catch((err) => {
      badge('!', '#d70015');
      const res = { ok: false, message: err.message || String(err), status: err.status || 0, kind: err.kind || '', code: err.code || '' };
      // A duplicate reloads the popup instead; anything else waits for the next popup.
      if (res.code !== 'DUPLICATE') failed.set(key, { req, error: res });
      return res;
    })
    .finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}

// Notes from the site's bookmark page (lib/notes.js).
listenForNotes();

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  switch (msg?.type) {
    case 'save':
      save(msg.req).then(reply);
      return true;
    case 'pending':
      reply(pending.has(normalizeUrl(msg.url)));
      return false;
    case 'wait': {
      // A popup opened while this URL is still saving waits for that save.
      const job = pending.get(normalizeUrl(msg.url));
      if (!job) reply(null);
      else job.then(reply);
      return true;
    }
    case 'failed': {
      // The error of a save that failed after its popup closed, for the next popup.
      const f = failed.get(normalizeUrl(msg.url));
      reply(f ? { error: f.error, mode: f.req.mode, name: f.req.name, tags: f.req.tags, pageType: f.req.pageType } : null);
      return false;
    }
    case 'resave': {
      const f = failed.get(normalizeUrl(msg.url));
      if (!f) reply({ ok: false, message: 'Nothing to try again.', kind: 'other' });
      else save(f.req).then(reply);
      return true;
    }
    case 'tall-start': {
      // A popup opened: take the tall picture unless this page's is already coming or done.
      const job = tallFor(msg.tab.id, msg.url);
      reply(tallState(job && job.status !== 'failed' && !msg.again ? job : startTall(msg.tab, msg.url)));
      return false;
    }
    case 'tall-state':
      reply(tallState(tallFor(msg.tabId, msg.url)));
      return false;
    case 'opened':
      chrome.action.setBadgeText({ text: '' });
      return false;
    default:
      return false;
  }
});
