import { useEffect, useRef, useState } from 'react';
import { LEVELS, SPARKLE, STATES, brightness, gridFor, layout, level, orbRects, sparkles } from '../lib/orb.js';

// The Trove logo: an LED tile orb on a canvas. Bright patches flow across a
// slowly spinning dome of square gray tiles clipped to a circle; unlit tiles
// stay faintly visible; a few lit tiles sparkle. Three states (idle, hover,
// thinking) blend over 400ms. One requestAnimationFrame loop, capped at 30fps
// up to 48px and 60fps above, paused while the tab is hidden or the orb is
// off screen. With reduced motion a single still frame is drawn. Without a
// canvas, the static SVG version renders instead.
const EASE_S = 0.13; // exponential lerp: ~95% of the way in 400ms
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function drawFrame(ctx, lay, size, t, params, { sparkle = true } = {}) {
  ctx.clearRect(0, 0, size, size);
  const { tiles, tile, radius, bevel } = lay;
  const glow = sparkle && size >= 64;
  for (const tl of tiles) {
    const lv = level(brightness(tl, t, params));
    let fill = LEVELS[lv];
    let shine = false;
    if (sparkle && lv === 3 && sparkles(tl, t)) {
      fill = SPARKLE;
      shine = true;
    }
    if (shine && glow) {
      ctx.shadowColor = 'rgba(255, 255, 255, 0.55)';
      ctx.shadowBlur = tile * 1.5;
    }
    ctx.fillStyle = fill;
    ctx.beginPath();
    if (radius && ctx.roundRect) ctx.roundRect(tl.x, tl.y, tile, tile, radius);
    else ctx.rect(tl.x, tl.y, tile, tile);
    ctx.fill();
    if (shine && glow) {
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
    }
    if (bevel) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(tl.x, tl.y, tile, 1);
      ctx.fillRect(tl.x, tl.y, 1, tile);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(tl.x, tl.y + tile - 1, tile, 1);
      ctx.fillRect(tl.x + tile - 1, tl.y, 1, tile);
    }
  }
}

export function OrbSvg({ size = 28, className = '' }) {
  const rects = orbRects(size);
  return (
    <svg className={className} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Trove">
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={r.w} rx={r.r} fill={r.fill} />
      ))}
    </svg>
  );
}

export default function TroveOrb({ size = 28, state = 'idle', className = '' }) {
  const ref = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [noCanvas, setNoCanvas] = useState(false);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) {
      setNoCanvas(true);
      return undefined;
    }
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const lay = layout(size, gridFor(size));
    const params = { ...STATES[state] || STATES.idle };

    if (reduced()) {
      drawFrame(ctx, lay, size, 2.0, STATES[state] || STATES.idle, { sparkle: false });
      return undefined;
    }

    const frameMs = size <= 48 ? 1000 / 30 : 1000 / 60;
    let raf = 0;
    let last = performance.now();
    let lastDraw = 0;
    let visible = !document.hidden;
    let onScreen = true;
    let t = 0; // orb time in seconds, only advances while drawing

    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (now - lastDraw < frameMs) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      lastDraw = now;
      t += dt;
      const target = STATES[stateRef.current] || STATES.idle;
      const k = 1 - Math.exp(-dt / EASE_S);
      for (const key of Object.keys(target)) params[key] += (target[key] - params[key]) * k;
      drawFrame(ctx, lay, size, t, params);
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
    // The state is read from a ref each frame; size changes rebuild the layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size]);

  if (noCanvas) return <OrbSvg size={size} className={className} />;
  return <canvas ref={ref} className={className} style={{ width: size, height: size }} role="img" aria-label="Trove" data-state={state} />;
}
