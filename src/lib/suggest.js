// The Submit window ("Suggest a site"): checks, and the one step that sends.
//
// Suggestions are meant to reach the owner's email. That is NOT WIRED YET: no email
// service, key or form service is set up. `sendSuggestion` below is the only place
// that has to change when it is; everything else (the form, its checks and the
// Sending / Thanks states) already works around it.

export const LINK_ERROR = 'Please add a full link, like https://linear.app';
export const NAME_ERROR = 'Please add the site’s name';
export const MAX_NAME = 120;
export const MAX_NOTE = 1000;

// A full link: http(s)://, a host with a dot, no spaces.
export function checkLink(raw) {
  const v = String(raw || '').trim();
  if (!v || /\s/.test(v) || !/^https?:\/\//i.test(v)) return LINK_ERROR;
  try {
    const u = new URL(v);
    if (!/^https?:$/.test(u.protocol)) return LINK_ERROR;
    const host = u.hostname;
    if (!host.includes('.') || host.startsWith('.') || host.endsWith('.')) return LINK_ERROR;
  } catch {
    return LINK_ERROR;
  }
  return '';
}

// { name, link } errors ('' when fine). The note is optional.
export function checkSuggestion({ name = '', link = '' } = {}) {
  return {
    name: String(name).trim() ? '' : NAME_ERROR,
    link: checkLink(link),
  };
}

export const hasErrors = (errors) => Object.values(errors).some(Boolean);

// The suggestion as it would be sent: trimmed, the note cut to MAX_NOTE.
export const cleanSuggestion = ({ name = '', link = '', note = '' } = {}) => ({
  name: String(name).trim().slice(0, MAX_NAME),
  link: String(link).trim(),
  note: String(note).trim().slice(0, MAX_NOTE),
});

// True once `sendSuggestion` really delivers to the owner's email.
export const SUGGESTIONS_WIRED = false;

/**
 * Send one suggestion to the owner. NOT WIRED YET.
 *
 * Until it is wired this only waits a moment (so the Sending state shows) and
 * resolves without sending anything anywhere. To wire it, replace the body with a
 * call that delivers `suggestion` ({ name, link, note }) and throws on failure, for
 * example a POST to a Vercel function (api/suggest.js) that emails the owner through
 * an email provider, or a POST to a form service's endpoint. Then set
 * SUGGESTIONS_WIRED to true.
 *
 * @param {{ name: string, link: string, note: string }} suggestion
 * @returns {Promise<void>} resolves when sent; rejects when it could not be sent.
 */
export async function sendSuggestion(suggestion) {
  // NOT WIRED YET: nothing leaves the browser.
  await new Promise((r) => setTimeout(r, 900));
  if (typeof console !== 'undefined') console.info('[Trove] Suggestion not sent: sending is not wired yet.', suggestion);
}
