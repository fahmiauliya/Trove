import { createClient } from './lib/github.js';
import { DEFAULTS, getSettings, saveSettings } from './lib/settings.js';

const $ = (id) => document.getElementById(id);
const token = $('token');
const repo = $('repo');
const branch = $('branch');
const status = $('status');

function say(text, kind = '') {
  status.textContent = text;
  status.dataset.kind = kind;
}

function values() {
  return {
    token: token.value.trim(),
    repo: repo.value.trim() || DEFAULTS.repo,
    branch: branch.value.trim() || DEFAULTS.branch,
  };
}

async function load() {
  const s = await getSettings();
  token.value = s.token;
  repo.value = s.repo;
  branch.value = s.branch;
}

$('toggle').addEventListener('click', () => {
  const show = token.type === 'password';
  token.type = show ? 'text' : 'password';
  $('toggle').textContent = show ? 'Hide' : 'Show';
});

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = values();
  if (v.token && !/^(github_pat_|ghp_)[A-Za-z0-9_]+$/.test(v.token)) {
    say('That does not look like a GitHub token (they start with github_pat_).', 'error');
    return;
  }
  await saveSettings(v);
  repo.value = v.repo;
  branch.value = v.branch;
  say(v.token ? `Saved. New bookmarks go to ${v.repo} on "${v.branch}".` : 'Saved, without a token.', 'ok');
});

$('check').addEventListener('click', async () => {
  const v = values();
  say('Checking…');
  try {
    const info = await createClient(v).check();
    say(`Works: the token can read and write ${info.fullName}, and "${v.branch}" has the bookmarks file.`, 'ok');
  } catch (err) {
    say(err.message, 'error');
  }
});

$('forget').addEventListener('click', async () => {
  await chrome.storage.local.remove('token');
  token.value = '';
  say('Token removed from this browser.', 'ok');
});

load();
