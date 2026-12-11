import Window from './Window.jsx';
import { V2ExternalIcon } from './V2Icons.jsx';
import { DONATE_URL } from '../data/references.js';

// "Support Trove" (Figma "Donate window"): Buy me a coffee and Maybe later. The link
// is DONATE_URL in src/data/references.js; while it is empty the button is disabled.
export default function DonateWindow({ open, onClose }) {
  const live = Boolean(DONATE_URL);
  return (
    <Window open={open} onClose={onClose} label="Support Trove" className="win--donate">
      <h2 className="win__title">Support Trove</h2>
      <p className="win__text">Trove is free and hand-picked by one designer. If it helps your work, a coffee keeps it going.</p>
      <div className="win__actions">
        {live ? (
          <a className="v2-btn v2-btn--dark" href={DONATE_URL} target="_blank" rel="noopener noreferrer" onClick={onClose} data-autofocus>
            Buy me a coffee
            <V2ExternalIcon />
          </a>
        ) : (
          <button type="button" className="v2-btn v2-btn--dark" disabled aria-describedby="donate-note">
            Buy me a coffee
            <V2ExternalIcon />
          </button>
        )}
        <button type="button" className="v2-btn v2-btn--ghost" onClick={onClose} data-autofocus={live ? undefined : true}>
          Maybe later
        </button>
      </div>
      <p className="win__note" id="donate-note">
        {live ? 'Opens Buy Me a Coffee in a new tab.' : 'The Buy Me a Coffee link is coming soon.'}
      </p>
    </Window>
  );
}
