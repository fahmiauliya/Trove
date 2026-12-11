import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import TroveOrb from './TroveOrb.jsx';
import { V2CloseIcon } from './V2Icons.jsx';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
const phoneQuery = '(max-width: 640px)';
const isPhone = () => typeof matchMedia !== 'undefined' && matchMedia(phoneQuery).matches;

// The Donate and Submit windows' shell (Figma "Donate window" / "Submit window"):
// a 400px white window in the middle of the page on desktop, a bottom sheet with a
// handle on phones. The Trove mark and a close button on top, then the content.
//
// Esc, a click outside and the close button close it. Focus moves in (to the
// [data-autofocus] element, else the first control), Tab stays inside, and focus
// goes back to whatever opened it.
export default function Window({ open, onClose, label, className = '', children }) {
  const ref = useRef(null);
  const opener = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [phone, setPhone] = useState(isPhone);

  useEffect(() => {
    if (typeof matchMedia === 'undefined') return undefined;
    const mq = matchMedia(phoneQuery);
    const on = () => setPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    opener.current = document.activeElement;
    const box = ref.current;
    const first = box?.querySelector('[data-autofocus]') || box?.querySelector(FOCUSABLE) || box;
    first?.focus({ preventScroll: true });
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close.current();
        return;
      }
      if (e.key !== 'Tab' || !box) return;
      const els = [...box.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!els.length) {
        e.preventDefault();
        return;
      }
      const a = els[0];
      const z = els[els.length - 1];
      if (e.shiftKey && (document.activeElement === a || !box.contains(document.activeElement))) {
        e.preventDefault();
        z.focus();
      } else if (!e.shiftKey && (document.activeElement === z || !box.contains(document.activeElement))) {
        e.preventDefault();
        a.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prev;
      const back = opener.current;
      if (back && document.contains(back) && typeof back.focus === 'function') back.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className={`win-root${phone ? ' is-sheet' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`win ${className}`.trim()} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        {phone && (
          <div className="win__handle-row" aria-hidden="true">
            <span className="win__handle" />
          </div>
        )}
        <div className="win__top">
          <span className="win__logo" aria-hidden="true">
            <TroveOrb size={26} tone="dark" />
          </span>
          <button type="button" className="win__close" onClick={onClose} aria-label="Close">
            <V2CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}
