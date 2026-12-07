// Where the token, repository and branch come from, in this order:
//   1. extension/config.local.json, a file on this computer only (git-ignored),
//      so the extension connects on its own with no setup screen;
//   2. what was saved on the options page (chrome.storage.local, never synced);
//   3. the defaults below.
// Values in the file win over stored ones. A missing or unreadable file counts as absent.

export const DEFAULTS = { token: '', repo: 'fahmiauliya/Trove', branch: 'main' };
export const CONFIG_FILE = 'config.local.json';

const clean = (v) => (typeof v === 'string' ? v.trim() : '');

// The file's text → { token?, repo?, branch? } with only non-empty strings, or null
// when the text is not a JSON object. Unknown keys are ignored.
export function parseConfig(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const out = {};
  for (const key of ['token', 'repo', 'branch']) if (clean(data[key])) out[key] = clean(data[key]);
  return out;
}

// Reads config.local.json from the extension folder, or null when it isn't there or is bad.
export async function loadConfigFile({ fetch: f = globalThis.fetch?.bind(globalThis), url } = {}) {
  try {
    const res = await f(url || chrome.runtime.getURL(CONFIG_FILE), { cache: 'no-store' });
    if (!res.ok) return null;
    return parseConfig(await res.text());
  } catch {
    return null;
  }
}

// The settings in use, with `source` saying where the token came from ('file',
// 'options' or '' when there is none) and `fromFile` listing the keys the file set.
export async function getSettings(opts = {}) {
  const [stored, file] = await Promise.all([chrome.storage.local.get(DEFAULTS), loadConfigFile(opts)]);
  const f = file || {};
  const pick = (key) => f[key] || clean(stored[key]) || DEFAULTS[key];
  const token = pick('token');
  return {
    token,
    repo: pick('repo'),
    branch: pick('branch'),
    source: f.token ? 'file' : token ? 'options' : '',
    fromFile: Object.keys(f),
  };
}

export async function saveSettings(patch) {
  await chrome.storage.local.set(patch);
}
