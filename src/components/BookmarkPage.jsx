import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { pictureLayouts, dataEdge } from '../lib/bookmarkPicture.js';
import { pageTypeOf, typeLabel } from '../lib/bookmarkFilters.js';
import { tagSlug } from '../lib/references.js';
import { backToGrid, bookmarkPath, findBookmark } from '../lib/bookmarkRoute.js';
import { NOTE_MAX, displayNotes, layoutPins, newNoteId, notesWithPending, rememberPending, roundPct, sendNoteChange, shortDate, todayIso, watchOwner } from '../lib/notes.js';
import { V2ChevronLeft, V2CloseIcon, V2ExternalIcon } from './V2Icons.jsx';
import '../styles/bookmark-page.css';

// The bookmark page, v2 (Figma "Bookmark page v2" and "Bookmark page v2 · Phone +
// states"). The v2 top bar with Back on the left and Donate + Submit on the right; one
// 800px column: the name, the site and the saved date, Copy link and Visit site, the
// Note switch with the page type and tags, the note card(s) when the switch is on, then
// the top of the page in a 4:5 box that fades out over "See full page". The picture (or
// the button) opens the full-screen view: the whole capture on a dark page, Visit site
// and Close (Esc) at the top. The tabs and search float at the bottom, as on the home.
// Notes with a spot on the picture show as pins while the switch is on (the picture is
// then shown whole); only the owner (a browser with the Save to Trove extension) adds,
// edits or deletes.

const phoneMq = '(max-width: 640px)';
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const useMedia = (q) => {
  const [on, setOn] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const fn = () => setOn(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, [q]);
  return on;
};

// ---- icons (line icons, as in the design) ----
const sv = { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false' };
const I = {
  // Figma "Icon left" of Copy link (14px).
  link: (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M5.83362 7.58362C6.08411 7.91862 6.40372 8.19582 6.77078 8.3964C7.13784 8.59698 7.54375 8.71626 7.96096 8.74614C8.37818 8.77602 8.79695 8.7158 9.18884 8.56957C9.58074 8.42333 9.93659 8.19451 10.2323 7.89863L11.9823 6.14863C12.5292 5.60165 12.8365 4.85979 12.8365 4.08625C12.8365 3.31271 12.5292 2.57085 11.9823 2.02387C11.4353 1.4769 10.6934 1.16961 9.91987 1.16961C9.14633 1.16961 8.40448 1.4769 7.8575 2.02387L6.85475 3.02138" />
      <path d="M8.16638 6.41638C7.91589 6.08138 7.59628 5.80418 7.22922 5.6036C6.86216 5.40302 6.45625 5.28374 6.03904 5.25386C5.62182 5.22398 5.20305 5.2842 4.81116 5.43043C4.41926 5.57667 4.06341 5.80549 3.76775 6.10137L2.01775 7.85137C1.47077 8.39835 1.16349 9.14021 1.16349 9.91375C1.16349 10.6873 1.47077 11.4291 2.01775 11.9761C2.56473 12.5231 3.30658 12.8304 4.08013 12.8304C4.85367 12.8304 5.59552 12.5231 6.1425 11.9761L7.14 10.9786" />
    </svg>
  ),
  more: <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false"><circle cx="3.5" cy="8" r="1.3" /><circle cx="8" cy="8" r="1.3" /><circle cx="12.5" cy="8" r="1.3" /></svg>,
  x: <svg {...sv}><path d="M4 4l8 8M12 4l-8 8" /></svg>,
  l: <svg {...sv}><path d="M10 4 6 8l4 4" /></svg>,
  r: <svg {...sv}><path d="m6 4 4 4-4 4" /></svg>,
  check: <svg {...sv} strokeWidth={1.8}><path d="m3.5 8.5 3 3 6-7" /></svg>,
  edit: <svg {...sv}><path d="M10.5 2.5 13.5 5.5 5.5 13.5H2.5V10.5z" /></svg>,
  del: <svg {...sv}><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" /></svg>,
  pen: <svg {...sv}><path d="M10.5 2.5 13.5 5.5 5.5 13.5H2.5V10.5z" /></svg>,
  pin: <svg {...sv}><path d="M8 14s4.5-4.2 4.5-7.5a4.5 4.5 0 0 0-9 0C3.5 9.8 8 14 8 14z" /><circle cx="8" cy="6.5" r="1.5" /></svg>,
  imgL: <svg width="20" height="20" {...sv} strokeWidth={1.3}><rect x="2" y="3" width="12" height="10" rx="2" /><path d="M2.5 11l3.5-3.5 3 3 1.5-1.5 3 3" /><circle cx="10.5" cy="6" r="1" /></svg>,
};

function Num({ note, ghost = false }) {
  if (!note || note.num == null) return <span className="bp-num bp-num--pen" aria-label="Note from the extension">{I.pen}</span>;
  return <span className={`bp-num${ghost ? ' bp-num--ghost' : ''}`}>{note.num}</span>;
}

// ---- the note composer (adding and editing) ----
function Composer({ note, initial = '', title, onSave, onCancel }) {
  const [text, setText] = useState(initial);
  const ref = useRef(null);
  useEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.focus({ preventScroll: true });
    t.setSelectionRange(t.value.length, t.value.length);
  }, []);
  const save = () => text.trim() && onSave(text.trim());
  return (
    <div className="bp-composer">
      <div className="bp-card__head">
        <Num note={note} ghost />
        <small>{title}</small>
      </div>
      <div className="bp-composer__field">
        <textarea
          ref={ref}
          value={text}
          maxLength={NOTE_MAX}
          placeholder="What do you like here?"
          aria-label={title}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              save();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              onCancel();
            }
          }}
        />
      </div>
      <div className="bp-composer__bar">
        <span className="bp-composer__keys">⌘↵ to save</span>
        <button type="button" className="v2-btn v2-btn--ghost bp-btn--sm" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="v2-btn v2-btn--dark bp-btn--sm" onClick={save} disabled={!text.trim()}>
          Save note
        </button>
      </div>
    </div>
  );
}

// ---- the owner's ⋯ menu on a note ----
function NoteMenu({ note, onEdit, onDelete, onPlace }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const key = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', off, true);
    window.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', off, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);
  const pick = (fn) => () => {
    setOpen(false);
    fn();
  };
  return (
    <span className="bp-menu-wrap" ref={ref}>
      <button type="button" className="bp-ib" aria-label="Note actions" aria-haspopup="menu" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>
        {I.more}
      </button>
      {open && (
        <div className="bp-menu" role="menu">
          {note.num == null && onPlace && (
            <button type="button" role="menuitem" onClick={pick(onPlace)}>
              {I.pin}Place on picture
            </button>
          )}
          <button type="button" role="menuitem" onClick={pick(onEdit)}>
            {I.edit}Edit
          </button>
          <button type="button" role="menuitem" className="bp-menu__del" onClick={pick(onDelete)}>
            {I.del}Delete
          </button>
        </div>
      )}
    </span>
  );
}

// ---- a pin's note in a floating card (desktop next to the pin, phone above the bar) ----
// "Pin 1 of 3" matches the number on the pin; previous / next go through the pins.
function PinCard({ note, pins, owner, onClose, onStep, menu }) {
  return (
    <>
      <div className="bp-card__head">
        <Num note={note} />
        <small>{shortDate(note.date)}</small>
        {owner && menu}
        <button type="button" className="bp-ib" aria-label="Close note" onClick={onClose}>
          {I.x}
        </button>
      </div>
      <p className="bp-card__text">{note.text}</p>
      {pins > 1 && (
        <div className="bp-card__nav">
          <span className="num">
            Pin {note.num} of {pins}
          </span>
          <span>
            <button type="button" className="bp-ib" aria-label="Previous note" onClick={() => onStep(-1)}>
              {I.l}
            </button>
            <button type="button" className="bp-ib" aria-label="Next note" onClick={() => onStep(1)}>
              {I.r}
            </button>
          </span>
        </div>
      )}
    </>
  );
}

// The picture: the tall capture at full width, else the next layout; 'failed' when none loads.
function usePicture(item) {
  const layouts = useMemo(() => (item ? pictureLayouts(item) : []), [item]);
  const [k, setK] = useState(0);
  const [state, setState] = useState('loading'); // loading | loaded | failed
  const [ratio, setRatio] = useState(1.5); // height / width of the loaded picture
  const src = layouts[k]?.srcs[0] || null;
  useEffect(() => {
    if (!src) setState('failed');
  }, [src]);
  return {
    src,
    ratio,
    state: src ? state : 'failed',
    onLoad: (e) => {
      const img = e.currentTarget;
      if (img.naturalWidth) setRatio(img.naturalHeight / img.naturalWidth);
      setState('loaded');
    },
    onError: () => {
      if (k + 1 < layouts.length) {
        setK(k + 1);
        setState('loading');
      } else setState('failed');
    },
  };
}

// The box shows the top of the page at 4:5; a taller picture fades out under "See full page".
const BOX_RATIO = 1.25;

export default function BookmarkPage({ id, onNavigate, onDonate, onSubmit }) {
  const item = useMemo(() => findBookmark(id), [id]);
  const phone = useMedia(phoneMq);
  const pic = usePicture(item);
  const [owner, setOwner] = useState(false);
  const [raw, setRaw] = useState(() => (item ? notesWithPending(item.id, item.notes) : []));
  const notes = useMemo(() => displayNotes(raw), [raw]);
  const placed = useMemo(() => notes.filter((n) => n.num != null), [notes]);
  const noteParam = useRef(new URLSearchParams(window.location.search).get('note'));
  const [notesOn, setNotesOn] = useState(() => Boolean(noteParam.current));
  const [full, setFull] = useState(false);
  const [sel, setSel] = useState(null); // selected note id
  const [cardOpen, setCardOpen] = useState(false);
  const [compose, setCompose] = useState(null); // { mode: 'add' | 'edit' | 'place', id?, x, y }
  const [toast, setToast] = useState(null); // { text, undo?, key }
  const [halo, setHalo] = useState(null); // { id, key }
  const [dragging, setDragging] = useState(false);
  const shotRef = useRef(null);
  const notesRef = useRef(null);
  const fullBtnRef = useRef(null);
  const deleting = useRef(null); // { note, index, timer }
  const toastTimer = useRef(null);
  const isNew = new URLSearchParams(window.location.search).get('new') === '1';
  const loaded = pic.state === 'loaded';
  const failed = pic.state === 'failed';
  // Pins show while the switch is on; the picture is then shown whole so every pin is in reach.
  const showPins = notesOn && loaded;
  const whole = showPins && (placed.length > 0 || compose?.mode === 'add' || compose?.mode === 'place');
  const cropped = loaded && !whole && pic.ratio > BOX_RATIO + 0.01;
  // The picture's size on screen, for laying out the pins in px (they keep clear of each other).
  const [box, setBox] = useState(null);
  useLayoutEffect(() => {
    const el = shotRef.current;
    if (!el || !loaded || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, [loaded]);
  const PIN = 28;
  const pinAt = useMemo(() => layoutPins(placed, box?.w, box?.h, PIN), [placed, box]);
  const pinStyle = (nid) => {
    const p = pinAt.get(nid);
    return p ? { left: `${p.left}px`, top: `${p.top}px` } : { visibility: 'hidden' };
  };
  const selNote = notes.find((n) => n.id === sel) || null;

  useEffect(() => watchOwner(setOwner), []);
  useEffect(() => {
    document.title = item ? `${item.name} · Bookmarks · Trove` : 'Bookmarks · Trove';
    document.body.classList.add('is-bpage');
    return () => document.body.classList.remove('is-bpage');
  }, [item]);

  // ---- toast ----
  const showToast = useCallback((text, opts = {}) => {
    clearTimeout(toastTimer.current);
    const t = { text, key: Date.now(), ...opts };
    setToast(t);
    toastTimer.current = setTimeout(() => setToast(null), opts.undo ? 5000 : 2000);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // ---- writing ----
  const commit = useCallback(
    async (next, op, failText) => {
      setRaw(next);
      rememberPending(item.id, next);
      const res = await sendNoteChange({ ...op, bookmarkId: item.id });
      if (!res?.ok) showToast(failText || 'Couldn’t save the note. Try again.');
    },
    [item, showToast]
  );
  const flushDelete = useCallback(() => {
    const d = deleting.current;
    if (!d) return;
    clearTimeout(d.timer);
    deleting.current = null;
    sendNoteChange({ action: 'delete', bookmarkId: item.id, noteId: d.note.id }).then((res) => {
      if (!res?.ok) showToast('Couldn’t delete the note on the site. Try again.');
    });
  }, [item, showToast]);
  useEffect(() => () => flushDelete(), [flushDelete]);

  // ---- selecting and jumping ----
  const glow = useCallback((noteId) => setHalo({ id: noteId, key: Date.now() }), []);
  const jumpTo = useCallback(
    (note) => {
      setNotesOn(true);
      setSel(note.id);
      setCompose(null);
      // A note from the extension has no pin: it is read in the note card.
      setCardOpen(note.num != null);
      requestAnimationFrame(() => {
        const smooth = !reduced();
        if (note.num == null) {
          const el = notesRef.current?.querySelector(`[data-row="${CSS.escape(note.id)}"]`);
          if (!el) return;
          const r = el.getBoundingClientRect();
          if (r.top < 64 || r.bottom > window.innerHeight - 90) window.scrollTo({ top: Math.max(0, window.scrollY + r.top - 96), behavior: smooth ? 'smooth' : 'auto' });
          return;
        }
        const pin = shotRef.current?.querySelector(`[data-note="${CSS.escape(note.id)}"]`);
        if (!pin) return;
        const r = pin.getBoundingClientRect();
        window.scrollTo({ top: Math.max(0, window.scrollY + r.top - window.innerHeight / 3), behavior: smooth ? 'smooth' : 'auto' });
        setTimeout(() => glow(note.id), smooth ? 400 : 0);
      });
    },
    [glow]
  );
  // Opened at a note (?note=2 from search, or a pen note's id): the switch is on.
  useEffect(() => {
    if (!loaded || !noteParam.current || !box) return;
    const p = noteParam.current;
    noteParam.current = null;
    const note = notes.find((n) => String(n.num) === p || n.id === p);
    if (note) jumpTo(note);
  }, [loaded, notes, jumpTo, box]);

  const step = (d) => {
    const i = placed.findIndex((n) => n.id === sel);
    const next = placed[(i + d + placed.length) % placed.length];
    if (next) jumpTo(next);
  };
  const closeCard = () => {
    setCardOpen(false);
    setSel(null);
  };
  const toggleNotes = () => {
    setNotesOn((on) => {
      if (on) {
        setCompose(null);
        setCardOpen(false);
        setSel(null);
      }
      return !on;
    });
  };

  // ---- adding, editing, deleting ----
  const spotFrom = (e) => {
    const r = shotRef.current.getBoundingClientRect();
    return { x: roundPct(((e.clientX - r.left) / r.width) * 100), y: roundPct(((e.clientY - r.top) / r.height) * 100) };
  };
  const startAdd = (spot) => {
    setSel(null);
    setCardOpen(false);
    setCompose({ mode: 'add', ...spot });
  };
  const saveCompose = (text) => {
    const c = compose;
    setCompose(null);
    if (c.mode === 'add') {
      const note = { id: newNoteId(), text, date: todayIso(), x: c.x, y: c.y };
      commit([...raw, note], { action: 'add', note });
      setTimeout(() => glow(note.id), 0);
    } else if (c.mode === 'edit') {
      commit(raw.map((n) => (n.id === c.id ? { ...n, text } : n)), { action: 'edit', noteId: c.id, text });
    }
  };
  const placeAt = (spot) => {
    const c = compose;
    setCompose(null);
    commit(raw.map((n) => (n.id === c.id ? { ...n, ...spot } : n)), { action: 'edit', noteId: c.id, ...spot });
    setSel(c.id);
    setCardOpen(true);
    setTimeout(() => glow(c.id), 0);
  };
  const deleteNote = (note) => {
    flushDelete();
    const index = raw.findIndex((n) => n.id === note.id);
    const next = raw.filter((n) => n.id !== note.id);
    setRaw(next);
    rememberPending(item.id, next);
    setSel(null);
    setCardOpen(false);
    deleting.current = { note: raw[index], index, timer: setTimeout(flushDelete, 5000) };
    showToast('Note deleted', { undo: true });
  };
  const undoDelete = () => {
    const d = deleting.current;
    if (!d) return;
    clearTimeout(d.timer);
    deleting.current = null;
    const next = [...raw];
    next.splice(d.index, 0, d.note);
    setRaw(next);
    rememberPending(item.id, next);
    setToast(null);
  };
  const editNote = (note) => {
    setSel(note.id);
    setCardOpen(false);
    setCompose({ mode: 'edit', id: note.id });
  };
  const placeNote = (note) => {
    setSel(note.id);
    setCardOpen(false);
    setCompose({ mode: 'place', id: note.id });
    showToast(`${phone ? 'Tap' : 'Click'} the picture to place the note`);
  };

  const openFull = useCallback(() => {
    if (loaded) setFull(true);
  }, [loaded]);
  const closeFull = useCallback(() => {
    setFull(false);
    requestAnimationFrame(() => fullBtnRef.current?.focus({ preventScroll: true }));
  }, []);

  const onPictureClick = (e) => {
    if (!loaded || failed || e.target.closest('.bp-pin, .bp-pop, .bp-seefull')) return;
    if (compose?.mode === 'place') {
      placeAt(spotFrom(e));
      return;
    }
    if (compose || cardOpen) {
      setCompose(null);
      closeCard();
      return;
    }
    if (owner && notesOn) startAdd(spotFrom(e));
    else openFull();
  };

  // Drag the new pin before saving.
  const onGhostDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const onGhostMove = (e) => {
    if (!dragging) return;
    const s = spotFrom(e);
    setCompose((c) => (c ? { ...c, ...s } : c));
  };
  const onGhostUp = () => setDragging(false);

  // ---- keys: Esc closes what is open, else goes back ----
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.body.classList.contains('is-search') || document.querySelector('.win-root')) return;
      if (full) closeFull();
      else if (compose) setCompose(null);
      else if (cardOpen) closeCard();
      else if (!phone) backToGrid(item);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full, closeFull, compose, cardOpen, phone, item]);

  // ---- actions ----
  const pageUrl = item ? `${window.location.origin}${bookmarkPath(item.id)}` : window.location.href;
  const onCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(pageUrl);
      showToast('Link copied');
    } catch {
      showToast('Couldn’t copy the link');
    }
  };

  const top = (
    <div className="topbar container--v2 bp-top">
      <div className="topbar__left">
        <a
          className="v2-btn v2-btn--glass bp-back"
          href="/#bookmarks"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey) return;
            e.preventDefault();
            backToGrid(item);
          }}
        >
          <V2ChevronLeft />
          Back
        </a>
      </div>
      <div className="topbar__right">
        <button type="button" className="v2-btn v2-btn--glass" onClick={onDonate} aria-haspopup="dialog">
          Donate
        </button>
        <button type="button" className="v2-btn v2-btn--dark" onClick={onSubmit} aria-haspopup="dialog">
          Submit
        </button>
      </div>
    </div>
  );

  // ---- not in the data (yet) ----
  if (!item) {
    return (
      <>
        {top}
        <main className="bp-col bp-missing">
          {isNew ? (
            <div className="bp-missing__box" role="status">
              <b>Adding this bookmark…</b>
              <span>It was just saved. Refresh in a minute, once the site has updated.</span>
              <button type="button" className="v2-btn v2-btn--glass" onClick={() => window.location.reload()}>
                Refresh
              </button>
            </div>
          ) : (
            <div className="bp-missing__box" role="status">
              <b>This bookmark isn’t in Trove.</b>
              <span>It may have been moved or removed.</span>
            </div>
          )}
        </main>
      </>
    );
  }

  const edge = dataEdge(item);
  const canAdd = owner && notesOn && !failed;
  const editing = compose?.mode === 'edit' ? notes.find((n) => n.id === compose.id) : null;
  const nextNum = placed.length + 1;
  const type = pageTypeOf(item);
  const saved = shortDate(item.added);
  const go = (href) => (e) => {
    if (e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    onNavigate(href);
  };
  const showSwitch = notes.length > 0 || owner;

  // The note card(s): the extension's note first, then the pinned notes in order.
  const noteCards = notesOn && (
    <div className="bp-notes" ref={notesRef}>
      {owner && phone && compose?.mode === 'add' && (
        <div className="bp-note bp-note--edit">
          <Composer key={`add-${compose.x}-${compose.y}`} note={{ num: nextNum }} title="New note" onCancel={() => setCompose(null)} onSave={saveCompose} />
        </div>
      )}
      {notes.length === 0 && owner && compose?.mode !== 'add' && (
        <div className="bp-note bp-note--hint">{phone ? 'Tap' : 'Click'} anywhere on the picture to pin a note.</div>
      )}
      {notes.map((n) =>
        editing && editing.id === n.id ? (
          <div className="bp-note bp-note--edit" key={n.id} data-row={n.id}>
            <Composer note={n} initial={n.text} title="Edit note" onCancel={() => setCompose(null)} onSave={saveCompose} />
          </div>
        ) : (
          <div key={n.id} data-row={n.id} className={`bp-note${sel === n.id ? ' is-sel' : ''}${notes.length > 1 || owner ? ' has-head' : ''}`}>
            {(notes.length > 1 || owner || n.num != null) && (
              <div className="bp-note__head">
                {n.num != null ? (
                  <button type="button" className="bp-note__pin" onClick={() => jumpTo(n)} aria-label={`Show pin ${n.num} on the picture`}>
                    <Num note={n} />
                  </button>
                ) : (
                  <Num note={n} />
                )}
                <small>{n.num == null ? `From the extension · ${shortDate(n.date)}` : shortDate(n.date)}</small>
                {owner && <NoteMenu note={n} onEdit={() => editNote(n)} onDelete={() => deleteNote(n)} onPlace={() => placeNote(n)} />}
              </div>
            )}
            <p className="bp-note__text">{n.text}</p>
          </div>
        )
      )}
    </div>
  );

  // The card next to a pin (desktop).
  let pop = null;
  if (!phone && showPins) {
    const at = compose?.mode === 'add' ? compose : null;
    const n = !at && cardOpen && selNote && selNote.num != null ? selNote : null;
    let style = null;
    if (at) {
      const right = at.x < 62;
      style = { [right ? 'left' : 'right']: right ? `calc(${at.x}% + 24px)` : `calc(${100 - at.x}% + 8px)`, top: `max(0px, calc(${at.y}% - 30px))` };
    } else if (n && pinAt.get(n.id) && box) {
      const p = pinAt.get(n.id);
      const right = p.left < box.w * 0.62;
      style = { [right ? 'left' : 'right']: right ? `${p.left + PIN + 4}px` : `${box.w - p.left + 8}px`, top: `${Math.max(0, p.top - PIN - 2)}px` };
    }
    if (style) {
      pop = (
        <div className="bp-pop" style={style} onClick={(e) => e.stopPropagation()}>
          {at ? (
            <Composer key={`add-${at.x}`} note={{ num: nextNum }} title="New note" onCancel={() => setCompose(null)} onSave={saveCompose} />
          ) : (
            <PinCard note={n} pins={placed.length} owner={owner} onClose={closeCard} onStep={step} menu={<NoteMenu note={n} onEdit={() => editNote(n)} onDelete={() => deleteNote(n)} />} />
          )}
        </div>
      );
    }
  }

  const ghost = compose?.mode === 'add' ? compose : null;
  const shotLabel = `${item.name}, the top of the page${cropped ? '. Open the full page' : ''}`;

  return (
    <>
      {top}
      <main className={`bp-col${owner ? ' is-owner' : ''}${compose?.mode === 'place' ? ' is-placing' : ''}`}>
        <div className="bp-intro">
          <div className="bp-title">
            <div className="bp-name">
              <h1>{item.name}</h1>
              <p className="bp-sub">
                {item.domain}
                {saved && <> · Saved {saved}</>}
              </p>
            </div>
            <div className="bp-actions">
              <button type="button" className="v2-btn v2-btn--glass bp-copy" onClick={onCopyLink}>
                {I.link}
                Copy link
              </button>
              <a className="v2-btn v2-btn--dark bp-visit" href={item.url} target="_blank" rel="noopener noreferrer">
                Visit site
                <V2ExternalIcon />
              </a>
            </div>
          </div>
          <div className="bp-meta">
            {showSwitch && (
              <button type="button" role="switch" aria-checked={notesOn} className="bp-switch" onClick={toggleNotes}>
                <span className="bp-switch__track" aria-hidden="true">
                  <span className="bp-switch__knob" />
                </span>
                Note
              </button>
            )}
            <div className="bp-tags">
              <a className="bp-chip bp-chip--type" href={`/?type=${encodeURIComponent(type)}#bookmarks`} onClick={go(`/?type=${encodeURIComponent(type)}#bookmarks`)}>
                {typeLabel(type)}
              </a>
              {(item.tags || []).map((t) => {
                const href = `/?tags=${encodeURIComponent(tagSlug(t))}#bookmarks`;
                return (
                  <a key={t} className="bp-chip" href={href} onClick={go(href)}>
                    {t}
                  </a>
                );
              })}
            </div>
          </div>
        </div>

        {noteCards}

        <div
          className={`bp-pic${failed ? ' is-missing' : ''}${loaded ? ' is-loaded' : ' is-loading'}${cropped ? ' is-cropped' : ''}`}
          style={!failed && loaded && edge ? { backgroundColor: edge } : undefined}
        >
          {failed ? (
            <div className="bp-pic__missing" role="img" aria-label={`Preview of ${item.domain} not available`}>
              {I.imgL}
              <b>{item.domain}</b>
              <span>Preview not available</span>
            </div>
          ) : (
            <>
              <div className={`bp-shot${canAdd && !compose ? ' is-addable' : ''}${!canAdd && loaded ? ' is-openable' : ''}`} ref={shotRef} onClick={onPictureClick}>
                <img
                  key={pic.src}
                  src={pic.src}
                  alt={shotLabel}
                  width={960}
                  height={1440}
                  fetchPriority="high"
                  decoding="async"
                  onLoad={pic.onLoad}
                  onError={pic.onError}
                  className={loaded ? 'is-loaded' : ''}
                  draggable={false}
                />
                {showPins &&
                  placed.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      data-note={n.id}
                      className={`bp-pin${sel === n.id ? ' is-sel' : ''}`}
                      style={pinStyle(n.id)}
                      aria-label={`Note ${n.num}: ${n.text}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (sel === n.id && cardOpen) closeCard();
                        else {
                          setCompose(null);
                          setSel(n.id);
                          setCardOpen(true);
                        }
                      }}
                      onPointerEnter={() => !phone && !cardOpen && !compose && setSel(n.id)}
                      onPointerLeave={() => !phone && !cardOpen && !compose && setSel(null)}
                    >
                      {n.num}
                    </button>
                  ))}
                {showPins && halo && placed.some((n) => n.id === halo.id) && (
                  <span key={halo.key} className="bp-halo" style={pinStyle(halo.id)} onAnimationEnd={() => setHalo(null)} aria-hidden="true" />
                )}
                {showPins && ghost && (
                  <span
                    className="bp-pin bp-pin--ghost"
                    style={{ left: `min(${ghost.x}%, calc(100% - var(--pin)))`, top: `max(${ghost.y}%, var(--pin))` }}
                    onPointerDown={onGhostDown}
                    onPointerMove={onGhostMove}
                    onPointerUp={onGhostUp}
                    onPointerCancel={onGhostUp}
                    aria-hidden="true"
                  >
                    {nextNum}
                  </span>
                )}
                {pop}
              </div>
              {cropped && <div className="bp-fade" aria-hidden="true" />}
              {cropped && (
                <button type="button" ref={fullBtnRef} className="v2-btn v2-btn--glass bp-seefull" onClick={openFull}>
                  See full page
                </button>
              )}
            </>
          )}
        </div>
      </main>

      {/* Phone: the selected pin's note floats above the bar. */}
      {phone && showPins && cardOpen && selNote && selNote.num != null && (
        <div className="bp-mcard" role="dialog" aria-label={`Note ${selNote.num}`}>
          <PinCard note={selNote} pins={placed.length} owner={owner} onClose={closeCard} onStep={step} menu={<NoteMenu note={selNote} onEdit={() => editNote(selNote)} onDelete={() => deleteNote(selNote)} />} />
        </div>
      )}

      {toast && (
        <div key={toast.key} className={`bp-toast${toast.undo ? '' : ' bp-toast--solo'}`} role="status">
          {I.check}
          {toast.text}
          {toast.undo && (
            <button type="button" className="bp-toast__undo" onClick={undoDelete}>
              Undo
            </button>
          )}
        </div>
      )}

      {full && <FullView item={item} src={pic.src} edge={edge} onClose={closeFull} />}
    </>
  );
}

// The site's icon in the full view's top bar (Figma "Favicon"): a white 40px tile with the
// 24px icon; the first letter when the icon can't load.
function Favicon({ item }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="bp-fav" aria-hidden="true">
      {failed ? (
        <span className="bp-fav__letter">{(item.name || '?').trim().charAt(0).toUpperCase()}</span>
      ) : (
        <img src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(item.domain)}&sz=64`} width={24} height={24} alt="" onError={() => setFailed(true)} />
      )}
    </span>
  );
}

// The full-screen view (Figma "Full screen view"): the whole capture on a dark page, the
// site and Visit site + Close at the top. Esc, Close or the browser's back closes it.
function FullView({ item, src, edge, onClose }) {
  const closeRef = useRef(null);
  const rootRef = useRef(null);
  useLayoutEffect(() => {
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = 'hidden';
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      html.style.overflow = prev;
    };
  }, []);
  // Keep Tab inside the view.
  const onKeyDown = (e) => {
    if (e.key !== 'Tab') return;
    const els = [...rootRef.current.querySelectorAll('a[href], button')];
    const a = els[0];
    const z = els[els.length - 1];
    if (e.shiftKey && document.activeElement === a) {
      e.preventDefault();
      z.focus();
    } else if (!e.shiftKey && document.activeElement === z) {
      e.preventDefault();
      a.focus();
    }
  };
  return createPortal(
    <div className="bp-full" ref={rootRef} role="dialog" aria-modal="true" aria-label={`${item.name}, full page`} onKeyDown={onKeyDown}>
      <div className="bp-full__bar">
        <div className="bp-full__site">
          <Favicon item={item} />
          <span className="bp-full__name">
            <b>{item.name}</b>
            <span>{item.domain}</span>
          </span>
        </div>
        <div className="bp-full__actions">
          <a className="v2-btn v2-btn--glass" href={item.url} target="_blank" rel="noopener noreferrer">
            Visit site
            <V2ExternalIcon />
          </a>
          <button type="button" ref={closeRef} className="v2-iconbtn bp-full__close" aria-label="Close full page (Esc)" title="Close (Esc)" onClick={onClose}>
            <V2CloseIcon />
          </button>
        </div>
      </div>
      <div className="bp-full__shot" style={edge ? { backgroundColor: edge } : undefined}>
        <img src={src} alt={`${item.name}, the full capture`} width={960} height={1440} decoding="async" draggable={false} />
      </div>
    </div>,
    document.body
  );
}
