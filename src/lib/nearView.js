import { useEffect, useState } from 'react';

// Tells whether an element has come near the screen (within NEAR px of the
// viewport). Once true it stays true, so a picture or clip is requested once,
// shortly before it scrolls into view, and never unloaded. One shared
// observer serves every element. The browser's own loading="lazy" starts much
// further out (about 1250px in Chrome), which on a long grid still fetches
// most of the page on first load.
const NEAR = '400px';
const callbacks = new WeakMap();
let observer = null;

function observe(el, cb) {
  if (typeof IntersectionObserver === 'undefined') {
    cb();
    return () => {};
  }
  observer =
    observer ||
    new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const fn = callbacks.get(e.target);
          observer.unobserve(e.target);
          callbacks.delete(e.target);
          if (fn) fn();
        }
      },
      { rootMargin: NEAR },
    );
  callbacks.set(el, cb);
  observer.observe(el);
  return () => {
    callbacks.delete(el);
    observer.unobserve(el);
  };
}

// `ref` points at an element that is always rendered (the box the media sits
// in). With `enabled` false the answer is true at once (eager media).
export function useNearView(ref, enabled = true) {
  const [near, setNear] = useState(!enabled);
  useEffect(() => {
    if (!enabled || near) return undefined;
    const el = ref.current;
    if (!el) return undefined;
    return observe(el, () => setNear(true));
  }, [enabled, near]); // eslint-disable-line react-hooks/exhaustive-deps
  return near;
}
