import { useEffect, useRef, useState } from 'react';
import { STATES, alphaFor, brightness, layout, orbRects, sparkles } from '../lib/orb.js';

// The Trove logo: an LED tile orb on a canvas, straight on the pill (no
// backing circle). Each tile is white with an alpha that follows its
// brightness; every tile eases toward its target brightness each frame, so
// patches fade in and out without flicker. Grids come from real device
// pixels (9 × 9 at 1×, 11 × 11 at 2× for 28px), drawn in whole pixels with
// smoothing off, and are rebuilt when the pixel ratio changes. One 60fps
// requestAnimationFrame loop with real elapsed time, paused while the tab is
// hidden or the orb is off screen. Three states (idle, hover, thinking) ease
// over 600ms. With reduced motion a single still frame is drawn. Without a
// canvas, the static SVG version renders instead.
const PARAM_EASE_S = 0.2; // exponential lerp: ~95% of the way in 600ms
const TILE_EASE_S = 0.12;
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const TONE_EASE_S = 0.06; // dark ↔ light tiles: ~95% of the way in 180ms, with the search surface

// `tone` 0 draws #111 tiles (on the white page), 1 white tiles (on the dark chrome); in between, the grey mix.
function drawFrame(ctx, lay, shown, t, params, { sparkle = true, size = 28, tone = 1 } = {}) {
  const c = Math.round(17 + (255 - 17) * tone);
  const { px, tiles, tile, radius, small } = lay;
  ctx.clearRect(0, 0, px, px);
  const glow = sparkle && size >= 64;
  for (let k = 0; k < tiles.length; k += 1) {
    const tl = tiles[k];
    let a = alphaFor(shown[k]);
    let shine = false;
    if (sparkle && !small && shown[k] > 0.6 && sparkles(tl, t)) {
      a = 1;
      shine = true;
    }
    if (shine && glow) {
      ctx.shadowColor = 'rgba(255, 255, 255, 0.55)';
      ctx.shadowBlur = tile * 1.5;
    }
    // Dark tiles on white need a firmer range than white on dark (0.10–0.95 reads as a smudge): 0.18–1.
    const ad = 0.18 + 0.82 * Math.min(1, (a - 0.1) / 0.85);
    ctx.fillStyle = `rgba(${c},${c},${c},${(a * tone + ad * (1 - tone)).toFixed(3)})`;
    if (radius && ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(tl.x, tl.y, tile, tile, radius);
      ctx.fill();
    } else ctx.fillRect(tl.x, tl.y, tile, tile);
    if (shine && glow) {
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
    }
  }
}

export function OrbSvg({ size = 28, tone = 'light', className = '' }) {
  const { px, rects } = orbRects(size);
  return (
    <svg className={className} width={size} height={size} viewBox={`0 0 ${px} ${px}`} role="img" aria-label="Trove">
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={r.w} rx={r.r} fill={tone === 'dark' ? '#111' : '#fff'} fillOpacity={r.a} />
      ))}
    </svg>
  );
}

// `tone`: 'light' (white tiles, for dark chrome; the default) or 'dark' (near-black tiles, for the white page).
// A change eases over ~180ms, so the orb turns light as the search surface darkens behind it.
export default function TroveOrb({ size = 28, state = 'idle', tone = 'light', className = '' }) {
  const ref = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const toneRef = useRef(tone);
  toneRef.current = tone;
  const redrawRef = useRef(null); // reduced motion: redraw the still frame when the tone changes
  const [noCanvas, setNoCanvas] = useState(false);
  const [dpr, setDpr] = useState(() => (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));

  // Rebuild when the window moves to a screen with another pixel ratio.
  useEffect(() => {
    const mq = window.matchMedia(`(resolution: ${dpr}dppx)`);
    const onChange = () => setDpr(window.devicePixelRatio || 1);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [dpr]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) {
      setNoCanvas(true);
      return undefined;
    }
    const lay = layout(size, dpr);
    canvas.width = lay.px;
    canvas.height = lay.px;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.imageSmoothingEnabled = false;
    const params = { ...(STATES[state] || STATES.idle) };
    const shown = new Float32Array(lay.tiles.length);
    const settle = (t, p) => lay.tiles.forEach((tl, k) => { shown[k] = brightness(tl, t, p, lay.small); });

    const toneOf = () => (toneRef.current === 'dark' ? 0 : 1);
    if (reduced()) {
      settle(2.0, params);
      redrawRef.current = () => drawFrame(ctx, lay, shown, 2.0, params, { sparkle: false, size, tone: toneOf() });
      redrawRef.current();
      return () => { redrawRef.current = null; };
    }
    let tone = toneOf();

    let raf = 0;
    let last = performance.now();
    let visible = !document.hidden;
    let onScreen = true;
    let t = 0;
    settle(0, params);

    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      t += dt;
      const target = STATES[stateRef.current] || STATES.idle;
      const kp = 1 - Math.exp(-dt / PARAM_EASE_S);
      for (const key of Object.keys(target)) params[key] += (target[key] - params[key]) * kp;
      const kt = 1 - Math.exp(-dt / TILE_EASE_S);
      for (let k = 0; k < lay.tiles.length; k += 1) {
        const goal = brightness(lay.tiles[k], t, params, lay.small);
        shown[k] += (goal - shown[k]) * kt;
      }
      tone += (toneOf() - tone) * (1 - Math.exp(-dt / TONE_EASE_S));
      drawFrame(ctx, lay, shown, t, params, { size, tone });
    };
    const start = () => {
      if (!raf && visible && onScreen) {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const onVisibility = () => {
      visible = !document.hidden;
      if (visible) start();
      else stop();
    };
    document.addEventListener('visibilitychange', onVisibility);
    let io = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        if (onScreen) start();
        else stop();
      });
      io.observe(canvas);
    }
    start();
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      io?.disconnect();
    };
    // The state is read from a ref each frame; size and dpr changes rebuild the layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, dpr]);

  useEffect(() => { redrawRef.current?.(); }, [tone]);

  if (noCanvas) return <OrbSvg size={size} tone={tone} className={className} />;
  return <span className={`orb ${className}`.trim()} style={{ width: size, height: size }}><canvas ref={ref} role="img" aria-label="Trove" data-state={state} /></span>;
}
