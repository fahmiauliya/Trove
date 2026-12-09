import { useEffect, useId, useRef, useState } from 'react';
import { DIM_MS, OPEN_MS } from '../lib/randomPick.js';

// Random pick (option A): the dice icon, the roll, and the toolbar buttons.

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// The pips of each face, on a 16px die.
const PIPS = {
  2: [[5.5, 5.5], [10.5, 10.5]],
  3: [[5.25, 5.25], [8, 8], [10.75, 10.75]],
  4: [[5.5, 5.5], [10.5, 5.5], [5.5, 10.5], [10.5, 10.5]],
  5: [[5.25, 5.25], [10.75, 5.25], [8, 8], [5.25, 10.75], [10.75, 10.75]],
};

export function DiceIcon({ face = 3, size = 16, className = '' }) {
  return (
    <svg className={`rp-dice ${className}`.trim()} width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
      <rect x="2.25" y="2.25" width="11.5" height="11.5" rx="3" stroke="currentColor" strokeWidth="1.4" />
      {PIPS[face].map(([x, y]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r="1.05" fill="currentColor" />
      ))}
    </svg>
  );
}

// One roll: the dice tumbles once (turning to new faces on the way) and `go` runs
// when it lands, about 300ms after the press. With reduced motion there is no
// tumble; the button dims for a moment instead.
export function useRoll() {
  const [state, setState] = useState(null); // null | 'roll' | 'dim'
  const [face, setFace] = useState(3);
  const timers = useRef([]);
  const busy = useRef(false);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  const roll = (go) => {
    if (busy.current) return;
    busy.current = true;
    const land = () => {
      busy.current = false;
      setState(null);
      setFace(3);
      go();
    };
    if (reducedMotion()) {
      setState('dim');
      later(land, DIM_MS);
      return;
    }
    setState('roll');
    later(() => setFace(2), 80);
    later(() => setFace(5), 160);
    later(() => setFace(4), 230);
    later(land, OPEN_MS);
  };
  return { state, face, roll };
}

// Touch: holding the button shows its tip (and the press does not count as a tap).
function useLongPress() {
  const [tip, setTip] = useState(false);
  const timer = useRef(null);
  const hide = useRef(null);
  const held = useRef(false);
  useEffect(() => () => {
    clearTimeout(timer.current);
    clearTimeout(hide.current);
  }, []);
  const end = () => {
    clearTimeout(timer.current);
    if (held.current) {
      clearTimeout(hide.current);
      hide.current = setTimeout(() => setTip(false), 1500);
    }
  };
  return {
    tip,
    // Read once by the click handler: true when this press was a long press.
    consume: () => {
      const was = held.current;
      held.current = false;
      return was;
    },
    handlers: {
      onPointerDown: (e) => {
        if (e.pointerType !== 'touch') return;
        held.current = false;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          held.current = true;
          setTip(true);
        }, 450);
      },
      onPointerUp: end,
      onPointerCancel: end,
      onPointerLeave: end,
      onContextMenu: (e) => e.preventDefault(),
    },
  };
}

// The toolbar button. `compact` is the phones' dice-only round button.
// `tip` is the hover text; `disabled` when the grid shows nothing to pick from.
export function RandomButton({ compact = false, disabled = false, tip, onPick }) {
  const { state, face, roll } = useRoll();
  const press = useLongPress();
  const tipId = useId();
  const tipText = compact ? 'Random' : tip;
  return (
    <span className={`rp${compact ? ' rp--compact' : ''}${press.tip ? ' is-tip' : ''}`} {...(compact ? press.handlers : {})}>
      <button
        type="button"
        className={`rp-btn${state ? ` is-${state}` : ''}`}
        disabled={disabled}
        aria-label={compact ? 'Random bookmark' : undefined}
        aria-describedby={tipId}
        data-random={compact ? 'phone' : 'desk'}
        onClick={() => {
          if (press.consume()) return;
          if (disabled) return;
          const go = onPick();
          if (go) roll(go);
        }}
      >
        <DiceIcon face={face} />
        {!compact && <span className="rp-btn__label">{state === 'roll' ? 'Picking…' : 'Random'}</span>}
      </button>
      <span className="rp-tip" role="tooltip" id={tipId}>
        {tipText}
      </span>
    </span>
  );
}
