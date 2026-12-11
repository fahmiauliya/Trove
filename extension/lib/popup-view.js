// What the v3 popup shows in each state, as plain data (no DOM), so every state can be
// tested in Node (test/popup-view.test.mjs). popup.js renders it.
//
// States (Figma "Extension v3 · save the whole page" and "Extension v3 · Missing states"):
//   loading  grey card, Save faded       ready    screenshot, Save
//   saving   Save fills, "Saving"        saved    Saved badge, glass "Saved" pill
//   already  Update, "Already in Trove · saved 6 Dec   Open in Trove ↗"
//   error    red line, Try again (or Fix token / Settings)
//   setup    no token: "Connect Trove once" on the card, Open setup
//   blocked  not a web page: "Trove can't save this page", Save faded

export const NOTE_LIMIT = 50;

// "6 Dec" (and the year when it is not this year), from "2026-12-06".
export function shortDate(added, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(added || '');
  if (!m) return '';
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  const opts = { day: 'numeric', month: 'short', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) };
  return d.toLocaleDateString('en-GB', opts).replace(/\.$/, '');
}

// The error line and the button that fixes it.
export function errorLine(error, { fromFile = false } = {}) {
  const k = error?.kind || 'other';
  if (k === 'network') {
    return error.action === 'load'
      ? { text: 'Couldn’t reach GitHub. Check your connection and try again.', button: 'Try again' }
      : { text: 'Couldn’t save. Check your connection and try again.', button: 'Try again' };
  }
  if (k === 'token') {
    return {
      text: fromFile
        ? 'GitHub didn’t accept the token in extension/config.local.json. Put a new one in that file, then reload the extension.'
        : 'GitHub didn’t accept the token. It may have expired or lost access to the Trove repo.',
      button: 'Fix token',
    };
  }
  if (k === 'access') {
    return {
      text: fromFile
        ? 'The token in extension/config.local.json can’t write to the Trove repo. It needs Contents: Read and write.'
        : 'The token can’t write to the Trove repo. Give it Contents: Read and write.',
      button: 'Fix token',
    };
  }
  if (k === 'branch' || k === 'notfound') return { text: `Check the settings. ${error.message || ''}`.trim(), button: 'Settings' };
  if (k === 'interrupted') return { text: `Not saved to GitHub. ${error.message || ''}`.trim(), button: 'Try again' };
  return { text: `Couldn’t save. ${error?.message || 'Something went wrong.'}`.trim(), button: 'Try again' };
}

// s: the popup's state (view, shotUrl, noteOn, dup, error, …).
export function popupView(s, { fromFile = false, now = new Date() } = {}) {
  const v = s.view;
  const out = {
    settings: v !== 'setup' && v !== 'saved',
    shot: ['loading', 'ready', 'already', 'saving', 'saved', 'error'].includes(v) && Boolean(s.shotUrl),
    cardMessage: null,
    badge: v === 'saved',
    noteEditable: ['loading', 'ready', 'already', 'error'].includes(v),
    button: { label: 'Save', disabled: false, saving: false, saved: false },
    message: null,
  };
  if (v === 'loading') out.button.disabled = true;
  else if (v === 'saving') out.button = { label: 'Saving', disabled: true, saving: true, saved: false };
  else if (v === 'saved') out.button = { label: 'Saved', disabled: false, saving: false, saved: true, aria: 'Saved. Open in Trove' };
  else if (v === 'already') {
    out.button.label = 'Update';
    out.button.aria = 'Update: save today’s screenshot on it';
    const date = shortDate(s.dup?.node?.added, now);
    out.message = { text: `✓ Already in Trove${date ? ` · saved ${date}` : ''}`, link: 'Open in Trove ↗' };
  } else if (v === 'error') {
    const line = errorLine(s.error, { fromFile });
    out.button.label = line.button;
    out.message = { text: line.text, alert: true, link: null };
  } else if (v === 'setup') {
    out.cardMessage = { title: 'Connect Trove once', body: 'Saving writes to your Trove repo on GitHub, so it needs a token.' };
    out.button.label = 'Open setup';
    out.noteEditable = false;
  } else if (v === 'blocked') {
    out.cardMessage = { title: 'Trove can’t save this page', body: 'Open a website first, then click the icon again.' };
    out.button.disabled = true;
    out.settings = true;
  }
  return out;
}
