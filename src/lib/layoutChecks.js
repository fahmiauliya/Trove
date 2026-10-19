// Dev-only stability helpers (both are no-ops in production builds).
import { useEffect } from 'react';

// Logs every layout shift (not caused by input) with the running CLS total
// and the elements that moved. `window.__cls` holds the total for tests.
export function installLayoutShiftLogger() {
  if (!import.meta.env.DEV || typeof PerformanceObserver === 'undefined') return;
  let total = 0;
  window.__cls = 0;
  window.__clsEntries = [];
  try {
    const po = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (e.hadRecentInput) continue;
        total += e.value;
        window.__cls = total;
        const nodes = (e.sources || []).map((s) => s.node).filter(Boolean);
        window.__clsEntries.push({ value: e.value, nodes: nodes.map((n) => `${n.tagName?.toLowerCase()}.${String(n.className || '').split(' ')[0]}`) });
        console.warn(`[layout-shift] +${e.value.toFixed(4)} (total ${total.toFixed(4)})`, nodes);
      }
    });
    po.observe({ type: 'layout-shift', buffered: true });
  } catch {
    /* unsupported */
  }
}

// Warns when cards in the same grid row differ in height by more than 0.5px.
export function useRowHeightCheck(ref, deps) {
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    const t = setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const rows = new Map();
      for (const child of el.children) {
        const r = child.getBoundingClientRect();
        const key = Math.round(r.top);
        if (!rows.has(key)) rows.set(key, []);
        rows.get(key).push(r.height);
      }
      for (const [top, hs] of rows) {
        const spread = Math.max(...hs) - Math.min(...hs);
        if (spread > 0.5) console.warn(`[grid] row at ${top}px: card heights differ by ${spread.toFixed(2)}px`, hs);
      }
      // Folder artwork: as wide as a link card's screenshot, in its own proportions.
      const svg = el.querySelector('.card--folder .folder__back');
      const shot = el.querySelector('.card:not(.card--folder) .card__shot');
      if (svg) {
        const r = svg.getBoundingClientRect();
        const ratio = r.width / r.height;
        if (Math.abs(ratio - 253.5 / 201.64) > 0.01) console.warn(`[folder] artwork ratio ${ratio.toFixed(3)} differs from the drawing's ${(253.5 / 201.64).toFixed(3)}`);
        if (shot && Math.abs(shot.getBoundingClientRect().width - r.width) > 0.5) console.warn(`[folder] artwork width ${r.width.toFixed(1)}px differs from the screenshot width ${shot.getBoundingClientRect().width.toFixed(1)}px`);
      }
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
