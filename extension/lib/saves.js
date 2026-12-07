// Saves, kept in chrome.storage.local so they outlive the popup and the service worker.
//
// Chrome stops the extension's service worker when it has been idle for about 30 s
// (while the owner looks at the popup, say). Save then has to start a new worker, and
// a message from a popup that closes in the meantime (Esc, as the popup invites, or a
// click elsewhere) never arrives: the save was dropped without a word. So the popup
// first writes the save here, one entry per page:
//
//   troveSave:<normalised URL> = { state, req, error?, at }
//     queued  — handed over by the popup. The write itself wakes the worker
//               (storage.onChanged), which then runs it, popup or no popup.
//     running — the worker has started it. A worker stopped before it ends leaves it
//               here; the next worker turns it into a failure.
//     failed  — it did not reach GitHub. The request (pictures included, so Try again
//               sends exactly that) and the error stay until it is saved: the badge,
//               a notification and the next popup on that page say so.
//   A save that reached GitHub is removed.
//
// `store` is chrome.storage.local, or a stand-in with the same get/set/remove.

export const SAVE_PREFIX = 'troveSave:';
const itemKey = (key) => `${SAVE_PREFIX}${key}`;

export const INTERRUPTED = Object.freeze({
  ok: false,
  kind: 'interrupted',
  status: 0,
  code: '',
  message: 'The save stopped before it reached GitHub (Chrome closed the extension in the background). Nothing was changed. Try again.',
});

// A save's entry from a storage change, or null when the change is about something else.
export function savedEntry(name, value) {
  if (!name.startsWith(SAVE_PREFIX) || !value) return null;
  return { key: name.slice(SAVE_PREFIX.length), ...value };
}

export function createSaveLog(store) {
  const all = async () => Object.entries((await store.get(null)) || {}).map(([n, v]) => savedEntry(n, v)).filter(Boolean);
  const get = async (key) => {
    const got = await store.get(itemKey(key));
    return got?.[itemKey(key)] ? { key, ...got[itemKey(key)] } : null;
  };
  const put = (key, value) => store.set({ [itemKey(key)]: { ...value, at: Date.now() } });
  const fail = (key, req, error) => put(key, { state: 'failed', req, error });

  return {
    all,
    get,
    // The popup hands a save over (before it asks the worker anything).
    queue: (key, req) => put(key, { state: 'queued', req }),
    begin: (key, req) => put(key, { state: 'running', req }),
    fail,
    // Saved, or a duplicate (the popup reloads instead): nothing left to say.
    done: (key) => store.remove(itemKey(key)),
    failedFor: async (key) => {
      const e = await get(key);
      return e?.state === 'failed' ? e : null;
    },
    failures: async () => (await all()).filter((e) => e.state === 'failed'),
    queued: async () => (await all()).filter((e) => e.state === 'queued'),
    // A new worker: saves still marked running were cut off with the old one (unless
    // this worker is running them) and become failures. Returns them.
    recover: async (running = new Set()) => {
      const lost = (await all()).filter((e) => e.state === 'running' && !running.has(e.key));
      for (const e of lost) await fail(e.key, e.req, { ...INTERRUPTED });
      return lost;
    },
  };
}

// The tall picture a save carries, as { tall, trimmed, edge } or null:
//   1. the one the popup sent (it already had it: the worker may have been restarted
//      since, and the capture it held went with it);
//   2. else the capture of this page the worker still holds, waited for;
//   3. else, when the popup asked for one, a fresh capture of the tab.
// A capture that has not finished after `timeout` ms is left out: the save goes on
// without it rather than never.
export async function tallForSave(req, { jobFor, start, timeout = 120000 }) {
  if (req.tall) return { tall: req.tall, trimmed: Boolean(req.trimmed), edge: req.edge };
  if (req.tallTab == null) return null;
  const job = jobFor(req.tallTab, req.url) || (req.tallWindow != null ? start({ id: req.tallTab, windowId: req.tallWindow }, req.url) : null);
  if (!job) return null;
  let timer;
  const late = new Promise((r) => (timer = setTimeout(() => r(false), timeout)));
  const done = await Promise.race([Promise.resolve(job.promise).then(() => true, () => false), late]);
  clearTimeout(timer);
  if (!done || job.status !== 'ok' || !job.webp) return null;
  return { tall: job.webp.base64, trimmed: Boolean(job.webp.trimmed), edge: job.webp.edge };
}
