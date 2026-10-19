import { useEffect, useRef, useState } from 'react';
import { BALL, SPARKLE, brightness, colorFor, gridFor, isLit, layout, level, orbRects, sparkles, statesFor } from '../lib/orb.js';

// The Trove logo: an LED tile orb on a canvas. Bright patches flow across a
// slowly spinning dome of square gray tiles clipped to a circle over a dark
// backing ball; unlit tiles stay faintly visible; at 48px and up a few lit
// tiles sparkle. Everything is drawn in whole device pixels with smoothing
// off, so small sizes stay crisp. Three states (idle, hover, thinking) blend
// over 400ms. One requestAnimationFrame loop, capped at 20fps up to 32px,
// 30fps up to 48px and 60fps above, paused while the tab is hidden or the
// orb is off screen. With reduced motion a single still frame is drawn.
// Without a canvas, the static SVG version renders instead.
const EASE_S = 0.13; // exponential lerp: ~95% of the way in 400ms
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function drawFrame(ctx, lay, t, params, { sparkle = true, size = 28 } = {}) {
  const { px, tiles, tile, radius, bevel, small, span, pad } = lay;
  ctx.clearRect(0, 0, px, px);
  // The backing ball: 1 device px larger than the tile circle.
  ctx.fillStyle = BALL;
  ctx.beginPath();
  ctx.arc(px / 2, px / 2, span / 2 + pad, 0, Math.PI * 2);
  ctx.fill();
  const glow = sparkle && size >= 64;
  for (const tl of tiles) {
    const lv = level(brightness(tl, t, params, small), small);
    let fill = colorFor(lv, small);
    let shine = false;
    if (sparkle && !small && isLit(lv) && sparkles(tl, t)) {
      fill = SPARKLE;
      shine = true;
    }
    if (shine && glow) {
      ctx.shadowColor = 'rgba(255, 255, 255, 0.55)';
      ctx.shadowBlur = tile * 1.5;
    }
    ctx.fillStyle = fill;
    if (radius && ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(tl.x, tl.y, tile, tile, radius);
      ctx.fill();
    } else ctx.fillRect(tl.x, tl.y, tile, tile);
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
  const { ball, rects, px } = orbRects(size);
  return (
    <svg className={className} width={size} height={size} viewBox={`0 0 ${px} ${px}`} role="img" aria-label="Trove">
      <circle cx={ball.cx} cy={ball.cy} r={ball.r} fill={ball.fill} />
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
    const lay = layout(size, dpr, gridFor(size));
    canvas.width = lay.px;
    canvas.height = lay.px;
    // The trimmed grid is centred in the `size` box; CSS size = device px / dpr.
    const css = lay.px / dpr;
    canvas.style.width = `${css}px`;
    canvas.style.height = `${css}px`;
    canvas.style.margin = `${(size - css) / 2}px`;
    ctx.imageSmoothingEnabled = false;
    const states = statesFor(size);
    const params = { ...(states[state] || states.idle) };

    if (reduced()) {
      drawFrame(ctx, lay, 2.0, states[state] || states.idle, { sparkle: false, size });
      return undefined;
    }

    const frameMs = size <= 32 ? 1000 / 20 : size <= 48 ? 1000 / 30 : 1000 / 60;
    let raf = 0;
    let last = performance.now();
    let lastDraw = 0;
    let visible = !document.hidden;
    let onScreen = true;
    let t = 0;

    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (now - lastDraw < frameMs - 1) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      lastDraw = now;
      t += dt;
      const target = states[stateRef.current] || states.idle;
      const k = 1 - Math.exp(-dt / EASE_S);
      for (const key of Object.keys(target)) params[key] += (target[key] - params[key]) * k;
      drawFrame(ctx, lay, t, params, { size });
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
  return <span className={`orb ${className}`.trim()} style={{ width: size, height: size }}><canvas ref={ref} role="img" aria-label="Trove" data-state={state} /></span>;
}
