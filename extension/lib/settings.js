// Settings live in chrome.storage.local on this computer only (never synced).

export const DEFAULTS = { token: '', repo: 'fahmiauliya/Trove', branch: 'main' };

export async function getSettings() {
  const s = await chrome.storage.local.get(DEFAULTS);
  return {
    token: String(s.token || '').trim(),
    repo: String(s.repo || DEFAULTS.repo).trim(),
    branch: String(s.branch || DEFAULTS.branch).trim(),
  };
}

export async function saveSettings(patch) {
  await chrome.storage.local.set(patch);
}
