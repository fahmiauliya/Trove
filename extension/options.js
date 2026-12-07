import { createClient } from './lib/github.js';
import { DEFAULTS, getSettings, saveSettings } from './lib/settings.js';
import { isGitHubToken } from './lib/token.js';

const $ = (id) => document.getElementById(id);
const token = $('token');
const repo = $('repo');
const branch = $('branch');
const note = $('note');
const test = $('test');

const ICON = {
  ok: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3.5 8.2l3 3 6-6.5"/></svg>',
  alert: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 4.8v3.6M8 10.8v.4"/></svg>',
  wait: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 5v3l2 1.5"/></svg>',
};

function say(kind, title, body = '') {
  note.hidden = false;
  note.className = `note${kind === 'ok' ? ' note--ok' : kind === 'alert' ? ' note--alert' : ''}`;
  note.setAttribute('role', kind === 'alert' ? 'alert' : 'status');
  note.innerHTML = `${ICON[kind] || ICON.wait}<p><strong></strong><span></span></p>`;
  note.querySelector('strong').textContent = title;
  note.querySelector('span').textContent = body;
}

function values() {
  return {
    token: token.value.trim(),
    repo: repo.value.trim() || DEFAULTS.repo,
    branch: branch.value.trim() || DEFAULTS.branch,
  };
}

$('toggle').addEventListener('click', () => {
  const show = token.type === 'password';
  token.type = show ? 'text' : 'password';
  $('toggle').textContent = show ? 'Hide' : 'Show';
});

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = values();
  if (!v.token) {
    say('alert', 'Paste a token first.', 'Make it on GitHub (step 1), then paste it above.');
    token.focus();
    return;
  }
  if (!isGitHubToken(v.token)) {
    say('alert', 'That doesn’t look like a GitHub token.', 'GitHub tokens start with github_pat_, ghp_ or gho_.');
    return;
  }
  test.disabled = true;
  say('wait', 'Testing…', `Reading ${v.repo} on ${v.branch}.`);
  try {
    const info = await createClient(v).check();
    await saveSettings(v);
    repo.value = v.repo;
    branch.value = v.branch;
    const b = info.bookmarks === 1 ? 'bookmark' : 'bookmarks';
    const f = info.folders === 1 ? 'folder' : 'folders';
    say('ok', `Connected to ${info.fullName}.`, `${info.bookmarks} ${b} and ${info.folders} ${f} found on ${v.branch}. You can close this tab.`);
  } catch (err) {
    say('alert', 'Not saved.', err.message);
  } finally {
    test.disabled = false;
  }
});

$('forget').addEventListener('click', async () => {
  await chrome.storage.local.remove('token');
  token.value = '';
  say('ok', 'Token removed from this browser.', 'Saving stays off until you paste a new one.');
});

// The fields show what is saved here. When extension/config.local.json exists, its
// values are used instead and its token is never copied into this page.
Promise.all([getSettings(), chrome.storage.local.get(DEFAULTS)]).then(([s, stored]) => {
  token.value = stored.token || '';
  repo.value = stored.repo || DEFAULTS.repo;
  branch.value = stored.branch || DEFAULTS.branch;
  if (s.fromFile.length) {
    say(
      'ok',
      'Connected through extension/config.local.json.',
      `It sets ${s.fromFile.join(', ')} (${s.repo} on ${s.branch}). Values in that file win; this page is only used for what the file leaves out.`,
    );
  }
});
