import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { tabs } from '../data/references.js';
import { countItems } from '../lib/references.js';
import { LockIcon } from './Icons.jsx';

// "Coming soon" under a locked tab: on hover, on keyboard focus, and for a moment
// after a tap. It is drawn in a portal at the tab's position, because the tabs
// track scrolls sideways and would clip it.
function LockedTab({ tab }) {
  const ref = useRef(null);
  const [tip, setTip] = useState(null); // { x, y, above } in the viewport
  const timer = useRef(null);
  // Under the tab, or above it when the tabs sit at the bottom of the window (the v2 bar).
  const show = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const above = r.bottom + 48 > window.innerHeight;
    setTip({ x: r.left + r.width / 2, y: above ? r.top - 8 : r.bottom + 8, above });
  };
  const hide = () => setTip(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!tip) return undefined;
    window.addEventListener('scroll', hide, { passive: true });
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide);
      window.removeEventListener('resize', hide);
    };
  }, [tip]);
  const tap = () => {
    show();
    clearTimeout(timer.current);
    timer.current = setTimeout(hide, 1800);
  };
  return (
    <button
      ref={ref}
      type="button"
      className="segment is-locked"
      aria-disabled="true"
      aria-label={`${tab.label}, coming soon`}
      aria-describedby={tip ? 'locked-tip' : undefined}
      onPointerEnter={(e) => e.pointerType === 'mouse' && show()}
      onPointerLeave={(e) => e.pointerType === 'mouse' && hide()}
      onFocus={show}
      onBlur={hide}
      onClick={tap}
    >
      <LockIcon width={13} height={13} />
      <span className="segment__label">{tab.label}</span>
      {tip &&
        createPortal(
          <span id="locked-tip" role="tooltip" className={`locked-tip${tip.above ? ' is-above' : ''}`} style={{ left: tip.x, top: tip.y }}>
            Coming soon
          </span>,
          document.body
        )}
    </button>
  );
}

// The dark segmented pill in the middle of the navigation row (Figma 559:21448).
// Only the lighter "thumb" behind the active tab slides (200ms). A locked tab
// (Visuals, for now) sits greyed with a lock and never becomes active.
export default function Tabs({ activeTab, onSelectTab }) {
  const trackRef = useRef(null);
  const [thumb, setThumb] = useState(null); // { x, w }

  useLayoutEffect(() => {
    const track = trackRef.current;
    const place = () => {
      const btn = track?.querySelector('[aria-current="page"]');
      if (!btn) {
        setThumb(null);
        return;
      }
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
      <nav className="segments glass" aria-label="Main tabs">
        <div className="segments__track" ref={trackRef}>
        {thumb && <span className="segments__thumb" style={{ transform: `translateX(${thumb.x}px)`, width: thumb.w }} aria-hidden="true" />}
        {tabs.map((tab, i) => {
          if (tab.locked) return <LockedTab key={tab.id} tab={tab} />;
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
