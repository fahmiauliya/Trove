// Saves run here, not in the popup, so closing the popup (Esc) never stops one.
// The popup sends { type: 'save', … }; the answer comes back to it if it is still
// open, and the toolbar badge shows ✓ or ! either way.

import { normalizeUrl, planSave, planUpdate } from './lib/core.js';
import { createClient } from './lib/github.js';
import { getSettings } from './lib/settings.js';

const pending = new Map(); // normalised URL → Promise of the result

async function runSave(req) {
  const settings = await getSettings();
  const client = createClient(settings);
  const plan =
    req.mode === 'update'
      ? (tree) => planUpdate({ tree, url: req.url, folderPath: req.folderPath, newFolder: req.newFolder, name: req.name, tags: req.tags, pageType: req.pageType, sections: req.sections })
      : (tree) => planSave({ tree, url: req.url, folderPath: req.folderPath, newFolder: req.newFolder, name: req.name, tags: req.tags, pageType: req.pageType, sections: req.sections });
  const message = (entry) =>
    `${req.mode === 'update' ? 'Bookmark updated' : 'Bookmark'}: ${entry.name}\n\n${entry.url}\nSaved with the Trove extension.`;
  // req.sections: [{ at, w, h }] for the entry; req.sectionImages: their WebP bytes (base64), same order.
  const res = await client.save({ plan, webp: req.webp || null, sections: req.sectionImages || [], message });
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
  const job = runSave(req)
    .then((r) => {
      badge('✓', '#1a7f37');
      return r;
    })
    .catch((err) => {
      badge('!', '#d70015');
      return { ok: false, message: err.message || String(err), status: err.status || 0, kind: err.kind || '', code: err.code || '' };
    })
    .finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type === 'save') {
    save(msg.req).then(reply);
    return true;
  }
  if (msg?.type === 'pending') {
    reply(pending.has(normalizeUrl(msg.url)));
    return false;
  }
  if (msg?.type === 'wait') {
    // A popup opened while this URL is still saving waits for that save.
    const job = pending.get(normalizeUrl(msg.url));
    if (!job) reply(null);
    else job.then(reply);
    return true;
  }
  if (msg?.type === 'opened') {
    chrome.action.setBadgeText({ text: '' });
  }
  return false;
});
