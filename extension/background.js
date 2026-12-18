// Saves and the tall picture run here, not in the popup, so closing the popup (Esc)
// never stops one.
//
// The tall picture: the popup sends { type: 'tall-start' } as soon as it has the top
// screenshot; the capture runs here and tells any open popup how far it is
// ({ type: 'tall', tabId, state }). Save can be pressed before it is done: the save
// waits for it here, so the popup may close. A popup that already has the picture
// sends it with the save, because Chrome stops this worker when it has been idle for
// about 30 s, and the capture held here goes with it.
//
// Saves: the popup first writes the save to chrome.storage (lib/saves.js); that write
// wakes this worker, which runs it, so it happens even when the popup is closed at
// once and this worker had been stopped. The popup then sends { type: 'save', … } and
// gets the answer if it is still open. A saved page's tab gets the check on its icon;
// a failed save puts ! on the toolbar badge. A save that did not reach GitHub stays in
// storage, pictures included: the badge stays at ! and a notification names it until
// it is saved, and the next popup on that page shows the error with Try again. A save cut off because Chrome stopped this worker
// is found by the next worker and counts as failed too.

import { normalizeUrl, planSave, planUpdate } from './lib/core.js';
import { createClient } from './lib/github.js';
import { createSaveLog, savedEntry, tallForSave } from './lib/saves.js';
import { getSettings } from './lib/settings.js';
import { shootTall } from './lib/tall.js';
import { listenForNotes, withPopupNote } from './lib/notes.js';
import { addSaved, applyIcon } from './lib/saved-icon.js';
import { listenForVisuals } from './lib/visuals-worker.js';

const pending = new Map(); // normalised URL → Promise of the save result
const talls = new Map(); // tab id → { url, status, k, n, webp, error, promise }
const log = createSaveLog(chrome.storage.local);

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
    webp: w ? { dataUrl: w.dataUrl, size: w.size, w: w.w, h: w.h, trimmed: w.trimmed, edge: w.edge, jumpCut: w.jumpCut, joins: w.joins, diffs: w.diffs, seams: w.seams && { stuck: w.seams.stuck.length, repeats: w.seams.repeats, jumps: w.seams.jumps } } : null,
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

// Chrome stops a worker that has made no extension call for 30 s; a slow GitHub upload
// makes none. A cheap call every 20 s keeps it going until the save ends.
function keepAlive() {
  const timer = setInterval(() => chrome.runtime.getPlatformInfo().catch(() => {}), 20000);
  return () => clearInterval(timer);
}

async function runSave(req) {
  // The tall picture: the popup's, or the capture here (waited for), or a fresh one.
  const tall = await tallForSave(req, { jobFor: tallFor, start: startTall });
  if (tall) Object.assign(req, tall);
  const settings = await getSettings();
  const client = createClient(settings);
  const fields = { folderPath: req.folderPath, newFolder: req.newFolder, name: req.name, tags: req.tags, pageType: req.pageType, tall: Boolean(req.tall), trimmed: Boolean(req.trimmed), edge: req.edge };
  const plan = req.mode === 'update' ? (tree) => planUpdate({ tree, url: req.url, ...fields }) : (tree) => planSave({ tree, url: req.url, ...fields });
  const message = (entry) =>
    `${req.mode === 'update' ? 'Bookmark updated' : 'Bookmark'}: ${entry.name}\n\n${entry.url}\nSaved with the Trove extension.`;
  // req.tall: the tall picture's WebP bytes (base64), or nothing to keep the bookmark's as it is.
  const res = await client.save({ plan: withPopupNote(plan, req.note), webp: req.webp || null, tall: req.tall || null, message });
  await chrome.storage.local.set({ lastFolder: res.folderPath });
  return { ok: true, entry: res.entry, folderPath: res.folderPath, commitSha: res.commitSha, branch: settings.branch, repo: settings.repo, tall: Boolean(req.tall) };
}

async function badge(text, color) {
  try {
    await chrome.action.setBadgeBackgroundColor({ color });
    await chrome.action.setBadgeText({ text });
  } catch {}
}

// ---- the check on the icon (Extension v3) ------------------------------------------
// A tab showing a page that is in Trove gets the icon with a check and the tooltip
// "Saved to Trove" (lib/saved-icon.js). Without the "tabs" permission this worker does
// not see where a tab goes, so the check is set when a save lands or a popup finds the
// page already in Trove, and taken off when that tab loads another page.
const MARKED = 'troveCheckedTabs';
const session = chrome.storage.session || chrome.storage.local;
async function markedTabs() {
  const got = await session.get({ [MARKED]: [] }).catch(() => ({}));
  return new Set(Array.isArray(got[MARKED]) ? got[MARKED] : []);
}
async function setChecked(tabId, saved) {
  if (!Number.isInteger(tabId) || tabId < 0) return;
  const tabs = await markedTabs();
  if (saved) tabs.add(tabId);
  else if (!tabs.delete(tabId)) return; // never checked: nothing to take off
  await session.set({ [MARKED]: [...tabs] }).catch(() => {});
  await applyIcon(chrome.action, tabId, saved).catch(() => {});
}
chrome.tabs.onUpdated.addListener((tabId, info) => {
  // Another page (or a reload) in a checked tab: back to the plain icon until a popup
  // on it finds it in Trove again.
  if (info.status === 'loading') setChecked(tabId, false);
});
chrome.tabs.onRemoved.addListener((tabId) => {
  markedTabs().then((tabs) => {
    if (tabs.delete(tabId)) session.set({ [MARKED]: [...tabs] }).catch(() => {});
  });
});

const nameOf = (req) => req?.name || req?.url || 'A bookmark';

// The badge and its tooltip say whether a save is still waiting to be tried again.
async function showFailures() {
  const list = await log.failures().catch(() => []);
  try {
    if (list.length) {
      await badge('!', '#d70015');
      const names = list.map((f) => nameOf(f.req)).join(', ');
      await chrome.action.setTitle({ title: `Save to Trove: not saved to GitHub: ${names}. Open Save to Trove on that page to see why and try again.` });
    } else {
      await chrome.action.setTitle({ title: 'Save to Trove' });
      if ((await chrome.action.getBadgeText({})) === '!') await chrome.action.setBadgeText({ text: '' });
    }
  } catch {}
}

// A system notification for a save that failed with no popup open to show it.
function notifyFailure(req, error) {
  if (!chrome.notifications) return;
  chrome.notifications
    .create(`trove-failed:${req.url}`, {
      type: 'basic',
      iconUrl: 'icons/icon-128.png',
      title: `Not saved to Trove: ${nameOf(req)}`,
      message: error.message || 'The save did not reach GitHub.',
      contextMessage: 'Click to open the page, then open Save to Trove to try again.',
      priority: 2,
      requireInteraction: true,
    })
    .catch(() => {});
}

chrome.notifications?.onClicked.addListener((id) => {
  if (!id.startsWith('trove-failed:')) return;
  chrome.tabs.create({ url: id.slice('trove-failed:'.length) }).catch(() => {});
  chrome.notifications.clear(id).catch(() => {});
});

// Open popups, by page: each holds a port while it is open (see popup.js), so a save
// that fails with no popup left on its page gets a notification instead.
const popups = new Map(); // port → normalised URL
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'popup') return;
  popups.set(port, '');
  port.onMessage.addListener((m) => {
    if (m?.url) popups.set(port, normalizeUrl(m.url));
  });
  port.onDisconnect.addListener(() => popups.delete(port));
});
const popupOpenOn = (key) => [...popups.values()].includes(key);

// Answers of saves that ended in this worker, by the popup's save id, for a popup that
// asks after the save was already started (and maybe finished) from storage.
const answers = new Map();

function save(req) {
  const key = normalizeUrl(req.url);
  if (req.id && answers.has(req.id)) return Promise.resolve(answers.get(req.id));
  if (pending.has(key)) return pending.get(key);
  const stop = keepAlive();
  const job = log
    .begin(key, req)
    .then(() => runSave(req))
    .then(async (r) => {
      await log.done(key).catch(() => {});
      chrome.notifications?.clear(`trove-failed:${req.url}`).catch(() => {});
      await showFailures();
      // The page is in Trove now: its tab's icon gets the check.
      await addSaved(chrome.storage.local, req.url).catch(() => {});
      await setChecked(req.tabId, true);
      return r;
    })
    .catch(async (err) => {
      const res = { ok: false, message: err.message || String(err), status: err.status || 0, kind: err.kind || '', code: err.code || '' };
      // A duplicate reloads the popup instead; anything else is kept until it is saved.
      if (res.code === 'DUPLICATE') await log.done(key).catch(() => {});
      else {
        await log.fail(key, req, res).catch(() => {});
        if (!popupOpenOn(key)) notifyFailure(req, res);
      }
      await showFailures();
      return res;
    })
    .then((r) => {
      if (req.id) {
        answers.set(req.id, r);
        setTimeout(() => answers.delete(req.id), 120000);
      }
      return r;
    })
    .finally(() => {
      stop();
      pending.delete(key);
    });
  pending.set(key, job);
  return job;
}

// Notes from the site's bookmark page (lib/notes.js).
listenForNotes();

// The Trove button on images: Visuals pictures (lib/visuals-worker.js).
listenForVisuals();

// A worker starting up: saves the last one was running when Chrome stopped it become
// failures; saves handed over that it never started (it was stopped, or the popup closed
// before its message got here) run now.
const recovered = log
  .recover(new Set(pending.keys()))
  .then(async (lost) => {
    for (const { req } of lost) notifyFailure(req, { message: 'The save stopped before it reached GitHub. Nothing was changed.' });
    for (const e of await log.queued()) save(e.req);
    await showFailures();
  })
  .catch(() => {});

// The popup's write wakes the worker even when the popup is already gone.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  for (const [name, change] of Object.entries(changes)) {
    const e = savedEntry(name, change.newValue);
    if (e?.state === 'queued') recovered.then(() => save(e.req));
  }
});

const failedInfo = (f) => (f ? { error: f.error, mode: f.req.mode, name: f.req.name, tags: f.req.tags, pageType: f.req.pageType } : null);

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  switch (msg?.type) {
    case 'save':
      recovered.then(() => save(msg.req)).then(reply);
      return true;
    // (Both after start-up, which may have just started a save handed over earlier.)
    case 'pending':
      recovered.then(() => reply(pending.has(normalizeUrl(msg.url))));
      return true;
    case 'wait': {
      // A popup opened while this URL is still saving waits for that save.
      recovered.then(() => {
        const job = pending.get(normalizeUrl(msg.url));
        if (!job) reply(null);
        else job.then(reply);
      });
      return true;
    }
    case 'failed': {
      // The error of a save that failed after its popup closed (or in an earlier
      // worker), for the next popup on that page.
      recovered.then(() => log.failedFor(normalizeUrl(msg.url))).then((f) => reply(failedInfo(f)), () => reply(null));
      return true;
    }
    case 'resave': {
      recovered
        .then(() => log.failedFor(normalizeUrl(msg.url)))
        .then((f) => {
          if (!f) reply({ ok: false, message: 'Nothing to try again.', kind: 'other' });
          // A new id: the earlier answer (the failure) is not this one.
          else save({ ...f.req, id: `${f.req.id || 'retry'}-${Date.now()}` }).then(reply);
        });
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
      // A ! stays while a save is still to be tried again.
      showFailures().catch(() => {});
      return false;
    case 'saved-here':
      // A popup found its page already in Trove.
      setChecked(msg.tabId, true).then(() => reply(true));
      return true;
    default:
      return false;
  }
});
