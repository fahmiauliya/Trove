// Runs on the Trove site only (see manifest.json): tells the bookmark page whether this
// browser is the owner's (a GitHub token is set), and passes the page's note changes to
// the extension, which commits them (lib/notes.js). The token never reaches the page.
(() => {
  const PAGE = 'trove-site';
  const EXT = 'trove-extension';
  const origin = window.location.origin;
  const post = (msg) => window.postMessage({ source: EXT, ...msg }, origin);
  const ask = (msg) => chrome.runtime.sendMessage(msg);

  const tellOwner = () =>
    ask({ type: 'notes-owner' })
      .then((r) => post({ type: 'owner', owner: Boolean(r?.owner) }))
      .catch(() => post({ type: 'owner', owner: false }));

  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== origin) return;
    const d = e.data;
    if (!d || d.source !== PAGE) return;
    if (d.type === 'hello') tellOwner();
    else if (d.type === 'notes-write' && typeof d.id === 'string') {
      ask({ type: 'notes-write', op: d.op })
        .then((r) => post({ type: 'notes-result', id: d.id, ok: Boolean(r?.ok), message: r?.message || '' }))
        .catch((err) => post({ type: 'notes-result', id: d.id, ok: false, message: String(err?.message || err) }));
    }
  });
  // The page may have said hello before this script ran.
  post({ type: 'ready' });
})();
