import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { searchItems } from '../lib/references.js';
import { SearchIcon } from './Icons.jsx';

function openSite(url) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

const CLOSE_MS = 220;

// ⌘K search. The panel grows out of the tabs pill: it mounts as a dark 36px
// pill in the pill's exact spot, then expands and turns white (260ms); closing
// shrinks it back into the pill. There is no backdrop: the page stays as it
// is, and a click outside or Esc closes it. Results search every tab
// (bookmarks inside folders included; the row shows their folder path).
// Arrows move the highlight, Enter opens it.
export default function SearchDialog({ open, onClose, onOpenRequest }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [pill, setPill] = useState(true); // true while the panel is pill-shaped (opening or closing)
  const [height, setHeight] = useState(null);
  const panelRef = useRef(null);
  const innerRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const results = useMemo(() => searchItems(query, 12), [query]);

  // Mount as the pill, then grow on the next frame. Shrink before unmounting.
  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      setMounted(true);
      setPill(true);
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => setPill(false)));
      return () => cancelAnimationFrame(frame);
    }
    if (!mounted) return undefined;
    setPill(true);
    const t = setTimeout(() => setMounted(false), CLOSE_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // The panel's height follows its content while open (the pill height while closed).
  useLayoutEffect(() => {
    if (!mounted) return undefined;
    const inner = innerRef.current;
    if (!inner) return undefined;
    const pillH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 36;
    const apply = () => setHeight(pill ? pillH : inner.offsetHeight);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [mounted, pill, results.length]);

  // Focus the field once the panel has opened; close on a click outside.
  useEffect(() => {
    if (!open || !mounted) return undefined;
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    const onDown = (e) => {
      if (panelRef.current?.contains(e.target)) return;
      if (e.target.closest?.('.search-button')) return; // the header button toggles it itself
      onClose();
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, [open, mounted, onClose]);

  useEffect(() => setActive(0), [query]);

  // Keep the highlighted row in view.
  useEffect(() => {
    const row = listRef.current?.children[active];
    row?.scrollIntoView?.({ block: 'nearest' });
  }, [active]);

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter' && results[active]) {
      e.preventDefault();
      openSite(results[active].url);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  }

  if (!mounted) return null;

  return createPortal(
    <div ref={panelRef} className={`search-panel${pill ? ' is-pill' : ''}`} style={height ? { height } : undefined} role="dialog" aria-label="Search references" aria-modal="false">
      <div ref={innerRef} className="search-panel__inner search">
        <div className="search__field">
          <SearchIcon />
          <input
            ref={inputRef}
            className="search__input"
            type="text"
            value={query}
            placeholder="Search bookmarks, components, fonts…"
            aria-label="Search references"
            aria-controls="search-results"
            aria-activedescendant={results[active] ? `search-opt-${active}` : undefined}
            autoComplete="off"
            spellCheck="false"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <span className="hint" aria-hidden="true">Esc</span>
        </div>

        {results.length === 0 ? (
          <p className="search__empty">
            No references match “{query.trim()}”.{' '}
            {onOpenRequest && (
              <button type="button" className="link-button" onClick={onOpenRequest}>
                Request it
              </button>
            )}
          </p>
        ) : (
          <ul className="search__results" id="search-results" role="listbox" ref={listRef}>
            {results.map((item, i) => (
              <li key={item.key} id={`search-opt-${i}`} role="option" aria-selected={i === active}>
                <a
                  className={`row${i === active ? ' is-active' : ''}`}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={-1}
                  onMouseEnter={() => setActive(i)}
                >
                  <span className="row__name">{item.name}</span>
                  <span className="row__desc">{item.pathLabel}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>,
    document.body
  );
}
