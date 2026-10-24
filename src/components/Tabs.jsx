import { useLayoutEffect, useRef, useState } from 'react';
import { tabs } from '../data/references.js';
import { countItems } from '../lib/references.js';
import { useSearch } from './Search.jsx';

// The dark segmented pill in the middle of the navigation row (Figma 559:21448).
// Only the lighter "thumb" behind the active tab slides (200ms).
export default function Tabs({ activeTab, onSelectTab }) {
  const dimmed = Boolean(useSearch()?.open);
  const trackRef = useRef(null);
  const [thumb, setThumb] = useState(null); // { x, w }

  useLayoutEffect(() => {
    const track = trackRef.current;
    const place = () => {
      const btn = track?.querySelector('[aria-current="page"]');
      if (!btn) return;
      setThumb({ x: btn.offsetLeft, w: btn.offsetWidth });
      // If the track scrolls sideways (narrow phones), keep the active tab in view.
      if (track.scrollWidth > track.clientWidth + 1) {
        const left = btn.offsetLeft - (track.clientWidth - btn.offsetWidth) / 2;
        track.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
      }
    };
    place();
    // Re-measure when the track or any tab changes size (fonts loading, the phone layout hiding counts).
    const ro = new ResizeObserver(place);
    if (track) { ro.observe(track); track.querySelectorAll('.segment').forEach((btn) => ro.observe(btn)); }
    const edges = () => track && track.classList.toggle('is-scrollable', track.scrollWidth > track.clientWidth + 1);
    edges();
    const ro2 = new ResizeObserver(edges);
    if (track) ro2.observe(track);
    return () => { ro.disconnect(); ro2.disconnect(); };
  }, [activeTab]);

  return (
      <nav className={`segments chrome-pill${dimmed ? ' is-dimmed' : ''}`} aria-label="Main tabs">
        <div className="segments__track" ref={trackRef}>
        {thumb && <span className="segments__thumb" style={{ transform: `translateX(${thumb.x}px)`, width: thumb.w }} aria-hidden="true" />}
        {tabs.map((tab, i) => {
          const active = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              className={`segment${active ? ' is-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              title={`press ${i + 1}`}
              onClick={() => onSelectTab(tab.id)}
            >
              {tab.label}
              <span className="segment__count num">{countItems(tab)}</span>
            </button>
          );
        })}
        </div>
      </nav>
  );
}
