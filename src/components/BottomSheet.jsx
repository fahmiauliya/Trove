import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { XIcon16 } from './BookmarkIcons.jsx';

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

// A phone bottom sheet: radius 16 at the top, a handle, an optional 44px header,
// content that scrolls, and an optional sticky footer above the home bar.
// It slides up (420ms, sheet ease) over a fading backdrop and slides down (280ms)
// when it closes. Focus moves in, Tab stays in, Esc and the backdrop close it, and
// focus returns to the button that opened it.
export default function BottomSheet({ open, onClose, label, title = null, footer = null, className = '', children }) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const last = useRef({ children, footer, title });
  if (open) last.current = { children, footer, title };
  const ref = useRef(null);
  const opener = useRef(null);

  useEffect(() => {
    if (open) {
      opener.current = document.activeElement;
      setMounted(true);
      setClosing(false);
      return undefined;
    }
    if (!mounted) return undefined;
    setClosing(true);
    const t = setTimeout(() => {
      setMounted(false);
      setClosing(false);
      const el = opener.current;
      if (el && document.contains(el)) el.focus({ preventScroll: true });
    }, reduced() ? 120 : 280);
    return () => clearTimeout(t);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!mounted || closing) return undefined;
    const sheet = ref.current;
    const first = sheet?.querySelector('[data-autofocus]') || sheet;
    first?.focus({ preventScroll: true });
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !sheet) return;
      const els = [...sheet.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!els.length) return;
      const a = els[0];
      const z = els[els.length - 1];
      if (e.shiftKey && (document.activeElement === a || document.activeElement === sheet)) {
        e.preventDefault();
        z.focus();
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault();
        a.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    document.documentElement.classList.add('has-sheet');
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.documentElement.classList.remove('has-sheet');
    };
  }, [mounted, closing]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!mounted) return null;
  const c = last.current;
  return createPortal(
    <div className={`bsheet-root${closing ? ' is-closing' : ''}`}>
      <div className="bsheet-scrim" onClick={onClose} aria-hidden="true" />
      <div ref={ref} className={`bsheet ${className}`.trim()} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        <div className="bsheet__handle" aria-hidden="true" />
        {c.title && (
          <div className="bsheet__head">
            <h2>{c.title}</h2>
            <button type="button" className="bsheet__close" onClick={onClose} aria-label="Close">
              <XIcon16 width={16} height={16} />
            </button>
          </div>
        )}
        <div className="bsheet__body">{c.children}</div>
        {c.footer && <div className="bsheet__foot">{c.footer}</div>}
      </div>
    </div>,
    document.body
  );
}
