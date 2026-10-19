import { useState } from 'react';
import TroveOrb from './TroveOrb.jsx';

// Dev-only page at /#logo: the orb at five sizes on dark and light, with the
// three states to compare.
const SIZES = [24, 28, 48, 96, 200];
export default function LogoPreview() {
  const [state, setState] = useState('idle');
  return (
    <div className="logo-preview">
      <div className="logo-preview__bar">
        {['idle', 'hover', 'thinking'].map((s) => (
          <button key={s} type="button" className={`button ${state === s ? 'button--dark' : 'button--light'}`} onClick={() => setState(s)}>
            {s}
          </button>
        ))}
        <a className="link-button" href="#bookmarks">Back to the site</a>
      </div>
      <div className="logo-preview__row logo-preview__row--pill chrome-pill">
        {[24, 28, 32].map((size) => (
          <div key={size} className="logo-preview__cell">
            <TroveOrb size={size} state={state} />
            <span className="logo-preview__label" style={{ color: 'rgba(255,255,255,.6)' }}>{size}px · pill</span>
          </div>
        ))}
        <span className="logo-preview__dpr">devicePixelRatio {typeof window !== 'undefined' ? window.devicePixelRatio : 1}×</span>
      </div>
      {['#111111', '#FFFFFF'].map((bg) => (
        <div key={bg} className="logo-preview__row" style={{ background: bg }}>
          {SIZES.map((size) => (
            <div key={size} className="logo-preview__cell">
              <TroveOrb size={size} state={state} />
              <span className="logo-preview__label" style={{ color: bg === '#111111' ? '#8a8a8a' : '#737373' }}>{size}px</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
