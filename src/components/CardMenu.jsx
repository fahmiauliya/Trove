import { useCallback, useEffect, useRef, useState } from 'react';
import ContextMenu from './canvas/ContextMenu.jsx';
import SheetMenu from './canvas/SheetMenu.jsx';

// A right-click (or long-press on touch) menu for cards, in the existing menu
// style. `openMenu(e, entries)` from a contextmenu event; `useLongPress`
// returns pointer handlers that open the same menu after 500ms on touch.
const touch = () => typeof matchMedia !== 'undefined' && matchMedia('(hover: none)').matches;

export function useCardMenu() {
  const [menu, setMenu] = useState(null); // { x, y, entries, label }
  const openMenu = useCallback((e, entries, label = 'Options') => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, entries, label });
  }, []);
  const close = useCallback(() => setMenu(null), []);
  const element = menu ? (touch() ? <SheetMenu entries={menu.entries} onClose={close} label={menu.label} /> : <ContextMenu x={menu.x} y={menu.y} entries={menu.entries} onClose={close} label={menu.label} />) : null;
  return { openMenu, element, open: Boolean(menu) };
}

// Long press on touch: returns pointer handlers that call `fn(e)` after 500ms
// without movement.
export function useLongPress(fn) {
  const timer = useRef(null);
  const start = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const cancel = () => clearTimeout(timer.current);
  return {
    onPointerDown: (e) => {
      if (e.pointerType !== 'touch') return;
      start.current = { x: e.clientX, y: e.clientY };
      clearTimeout(timer.current);
      const ev = { clientX: e.clientX, clientY: e.clientY, preventDefault: () => {}, stopPropagation: () => {} };
      timer.current = setTimeout(() => fn(ev), 500);
    },
    onPointerMove: (e) => {
      if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 8) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
  };
}

// The entries every link item offers.
export function linkEntries(item, { onOpenFolder } = {}) {
  const entries = [];
  if (onOpenFolder) entries.push({ label: 'Open folder', onSelect: () => onOpenFolder(item) });
  entries.push({ label: 'Open site ↗', onSelect: () => window.open(item.url, '_blank', 'noopener,noreferrer') });
  entries.push({ label: 'Copy link', onSelect: () => navigator.clipboard?.writeText(item.url).catch(() => {}) });
  return entries;
}
