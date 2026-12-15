import { useEffect, useState } from 'react';

// Mac shows ⌘ in hints; Windows and Linux show Ctrl.
export const isMac =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);

// "⌘K" on Mac, "Ctrl K" elsewhere.
export const modLabel = (key) => (isMac ? `⌘${key}` : `Ctrl ${key}`);

// Desktop layout (Figma "Nav/Desktop top bar"): 1024px and up the main tabs and search
// sit in the top bar; below that they float at the bottom. Keep in step with the
// 1024px media queries in src/styles/foundation.css.

const DESKTOP_QUERY = '(min-width: 1024px)';
const desktopNow = () => typeof matchMedia !== 'undefined' && matchMedia(DESKTOP_QUERY).matches;

export function useDesktop() {
  const [desktop, setDesktop] = useState(desktopNow);
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return undefined;
    const mq = matchMedia(DESKTOP_QUERY);
    const on = () => setDesktop(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return desktop;
}
