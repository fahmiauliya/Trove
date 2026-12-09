import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { pictureLayouts, dataEdge } from '../lib/bookmarkPicture.js';
import { pageTypeOf, typeLabel } from '../lib/bookmarkFilters.js';
import { tagSlug } from '../lib/references.js';
import { backToGrid, bookmarkPath, findBookmark, navigate } from '../lib/bookmarkRoute.js';
import { pickContext, pickHref, pickRandom, readPick, rememberPick } from '../lib/randomPick.js';
import { tabs } from '../data/references.js';
import { DiceIcon, useRoll } from './RandomButton.jsx';
import { NOTE_MAX, displayNotes, layoutPins, longDate, newNoteId, notesWithPending, rememberPending, roundPct, sendNoteChange, shortDate, todayIso, watchOwner } from '../lib/notes.js';
import '../styles/bookmark-page.css';

// The bookmark page (round 4, the floating layout). One centred column: Back, the
// intro (name, page type, site, folder, saved date, About, tags), then the tall
// picture with note pins. A glass bar floats at the bottom: Visit site, Copy image,
// Share, Notes (count) and, for the owner, Add note. A pin opens its note in a card
// next to it; Notes opens a floating list (a bottom sheet on phones).
// Only the owner (a browser with the Save to Trove extension) adds, edits or deletes.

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

// ---- icons (16px line icons, as in the design) ----
const sv = { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false' };
const I = {
  back: <svg {...sv}><path d="M10 3 5 8l5 5" /></svg>,
  open: <svg {...sv}><path d="M6 3.5H3.5v9h9V10M9 3h4v4M13 3 7.5 8.5" /></svg>,
  img: <svg {...sv}><rect x="2.5" y="2.5" width="11" height="11" rx="2" /><circle cx="6" cy="6" r="1.2" /><path d="m13.5 10-3-3-6.5 6.5" /></svg>,
  share: <svg {...sv}><path d="M8 10V2.5M5 5.5l3-3 3 3M3.5 8.5v4.5h9V8.5" /></svg>,
  note: <svg {...sv}><path d="M2.5 13.5V4a1.5 1.5 0 0 1 1.5-1.5h8A1.5 1.5 0 0 1 13.5 4v5A1.5 1.5 0 0 1 12 10.5H5.5z" /></svg>,
  plus: <svg {...sv}><path d="M8 3v10M3 8h10" /></svg>,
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

// Copy the picture as PNG (the clipboard takes PNG only). Safari wants the item at once,
// so the blob is a promise inside it.
async function copyPicture(src) {
  const png = (async () => {
    const res = await fetch(src);
    const blob = await res.blob();
    if (blob.type === 'image/png') return blob;
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext('2d').drawImage(bmp, 0, 0);
    return new Promise((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('no image'))), 'image/png'));
  })();
  await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': png })]);
}

// ---- the note composer (adding and editing) ----
function Composer({ note, initial = '', title, big = false, onSave, onCancel }) {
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
    <div className={`bp-composer${big ? ' bp-composer--big' : ''}`}>
      {!big && (
        <div className="bp-card__head">
          <Num note={note} ghost />
          <small>{title}</small>
        </div>
      )}
      <div className="bp-composer__field">
        {big && <Num note={note} ghost />}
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
        {!big && <span className="bp-composer__keys">⌘↵ to save</span>}
        <button type="button" className="bp-btn bp-btn--ghost bp-btn--sm" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="bp-btn bp-btn--pri bp-btn--sm" onClick={save} disabled={!text.trim()}>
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

// ---- one note in a floating card (desktop next to the pin, phone above the bar) ----
// A pin's card says "Pin 1 of 3", matching the number on the pin. The extension's note
// has no pin, so no number: its card says "Extension note" with the pen. Previous / next
// still go through every note in list order (the Notes count), the extension's note first.
function NoteCard({ note, all, owner, onClose, onStep, menu }) {
  const i = all.findIndex((n) => n.id === note.id);
  const pins = all.filter((n) => n.num != null).length;
  return (
    <>
      <div className="bp-card__head">
        <Num note={note} />
        <small>{note.num == null ? `From the extension · ${shortDate(note.date)}` : shortDate(note.date)}</small>
        {owner && menu}
        <button type="button" className="bp-ib" aria-label="Close note" onClick={onClose}>
          {I.x}
        </button>
      </div>
      <p className="bp-card__text">{note.text}</p>
      {i >= 0 && all.length > 1 && (
        <div className="bp-card__nav">
          {note.num == null ? (
            <span className="bp-card__where">
              {I.pen}
              Extension note
            </span>
          ) : (
            <span className="num">
              Pin {note.num} of {pins}
            </span>
          )}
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

function SkeletonRows() {
  return [0, 1, 2].map((k) => (
    <div className="bp-row" key={k} aria-hidden="true">
      <span className="bp-skel" style={{ width: 22, height: 22, borderRadius: 99 }} />
      <span style={{ flex: 1 }}>
        <span className="bp-skel" style={{ display: 'block', height: 12, width: '90%', margin: '4px 0 8px' }} />
        <span className="bp-skel" style={{ display: 'block', height: 10, width: '30%' }} />
      </span>
    </div>
  ));
}

// The 2:3 picture box: the tall picture at the top at full width; below a short one the
// box takes the page's bottom-edge colour. If it fails: the cards' fallback.
function usePicture(item) {
  const layouts = useMemo(() => (item ? pictureLayouts(item) : []), [item]);
  const [k, setK] = useState(0);
  const [state, setState] = useState('loading'); // loading | loaded | failed
  const src = layouts[k]?.srcs[0] || null;
  useEffect(() => {
    if (!src) setState('failed');
  }, [src]);
  return {
    src,
    state: src ? state : 'failed',
    onLoad: () => setState('loaded'),
    onError: () => {
      if (k + 1 < layouts.length) {
        setK(k + 1);
        setState('loading');
      } else setState('failed');
    },
  };
}

export default function BookmarkPage({ id, onNavigate }) {
  const item = useMemo(() => findBookmark(id), [id]);
  const phone = useMedia(phoneMq);
  const pic = usePicture(item);
  const [owner, setOwner] = useState(false);
  const [raw, setRaw] = useState(() => (item ? notesWithPending(item.id, item.notes) : []));
  const notes = useMemo(() => displayNotes(raw), [raw]);
  const placed = useMemo(() => notes.filter((n) => n.num != null), [notes]);
  const [sel, setSel] = useState(null); // selected note id
  const [cardOpen, setCardOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [sheet, setSheet] = useState(null); // phone: 'notes' | 'compose' | null
  const [compose, setCompose] = useState(null); // { mode: 'add' | 'edit' | 'place', id?, x, y }
  const [menuFor, setMenuFor] = useState(null);
  const [toast, setToast] = useState(null); // { text, undo? , key }
  const [halo, setHalo] = useState(null); // { id, key }
  const [dragging, setDragging] = useState(false);
  const shotRef = useRef(null);
  const listRef = useRef(null);
  const deleting = useRef(null); // { note, index, timer }
  const toastTimer = useRef(null);
  const noteParam = useRef(new URLSearchParams(window.location.search).get('note'));
  const isNew = new URLSearchParams(window.location.search).get('new') === '1';
  // Opened by Random: the set it was picked from, and "Another one" from the same set.
  const pick = useMemo(() => {
    const ctx = readPick(window.location.search);
    const tab = tabs.find((t) => t.id === 'bookmarks');
    return ctx && tab ? pickContext(tab, ctx) : null;
  }, []);
  const another = useRoll();
  const canAnother = Boolean(pick && pick.pool.some((it) => it.key !== item?.key));
  const onAnother = () => {
    if (!canAnother) return;
    const next = pickRandom(pick.pool, item?.key);
    rememberPick(next.key);
    another.roll(() => {
      navigate(pickHref(next, pick.folderIds, pick.filter), { replace: true, state: window.history.state });
      window.scrollTo({ top: 0 });
    });
  };
  const loaded = pic.state === 'loaded';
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
  const pinStyle = (id) => {
    const p = pinAt.get(id);
    return p ? { left: `${p.left}px`, top: `${p.top}px` } : { visibility: 'hidden' };
  };
  const failed = pic.state === 'failed';
  const selNote = notes.find((n) => n.id === sel) || null;

  useEffect(() => watchOwner(setOwner), []);
  useEffect(() => {
    document.title = item ? `${item.name} · Bookmarks · Trove` : 'Bookmarks · Trove';
    document.body.classList.add('is-bpage');
    return () => document.body.classList.remove('is-bpage', 'bp-list-open');
  }, [item]);
  useEffect(() => {
    document.body.classList.toggle('bp-list-open', listOpen && !phone);
  }, [listOpen, phone]);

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
    (note, { open = true } = {}) => {
      setSel(note.id);
      setCompose(null);
      setCardOpen(open);
      requestAnimationFrame(() => {
        // A note from the extension has no pin: its card sits at the picture's top right.
        const pin = note.num == null ? shotRef.current : shotRef.current?.querySelector(`[data-note="${CSS.escape(note.id)}"]`);
        if (!pin) return;
        if (note.num == null) {
          const r = pin.getBoundingClientRect();
          if (r.top < 64 || r.top > window.innerHeight * 0.6) window.scrollTo({ top: Math.max(0, window.scrollY + r.top - 96), behavior: reduced() ? 'auto' : 'smooth' });
          return;
        }
        const r = pin.getBoundingClientRect();
        const top = window.scrollY + r.top - window.innerHeight / 3;
        const smooth = !reduced();
        window.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
        setTimeout(() => glow(note.id), smooth ? 400 : 0);
      });
    },
    [glow]
  );
  // Opened at a note (?note=2 from search, or a pen note's id).
  useEffect(() => {
    if (!loaded || !noteParam.current) return;
    const p = noteParam.current;
    noteParam.current = null;
    const note = notes.find((n) => String(n.num) === p || n.id === p);
    if (!note) return;
    jumpTo(note);
  }, [loaded, notes, jumpTo]);
  // The selected note scrolls into the middle of the list.
  useEffect(() => {
    if (!sel) return;
    const row = listRef.current?.querySelector(`[data-row="${CSS.escape(sel)}"]`);
    row?.scrollIntoView?.({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
  }, [sel, listOpen, sheet]);

  // Previous / next go through every note in list order, as "x of y" counts them.
  const step = (d) => {
    const i = notes.findIndex((n) => n.id === sel);
    const next = notes[(i + d + notes.length) % notes.length];
    if (next) jumpTo(next);
  };
  const closeCard = () => {
    setCardOpen(false);
    setSel(null);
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
    if (phone) setSheet('compose');
  };
  // "Add note" with no spot: the middle of the picture on screen, ready to drag.
  const addFromBar = () => {
    if (compose?.mode === 'add') {
      setCompose(null);
      return;
    }
    const r = shotRef.current?.getBoundingClientRect();
    if (!r) return;
    const top = Math.max(r.top, 64);
    const bottom = Math.min(r.bottom, window.innerHeight - 90);
    const y = ((top + bottom) / 2 - r.top) / r.height;
    startAdd({ x: 40, y: roundPct(y * 100) });
  };
  const saveCompose = (text) => {
    const c = compose;
    setCompose(null);
    if (phone) setSheet(null);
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
    setCompose({ mode: 'edit', id: note.id });
    if (phone) setSheet('compose');
    else if (note.num != null) setCardOpen(true);
    else setListOpen(true);
  };
  const placeNote = (note) => {
    setSel(note.id);
    setCardOpen(false);
    if (phone) setSheet(null);
    setCompose({ mode: 'place', id: note.id });
    showToast(`${phone ? 'Tap' : 'Click'} the picture to place the note`);
  };

  const onPictureClick = (e) => {
    if (!loaded || failed || e.target.closest('.bp-pin, .bp-pop')) return;
    if (compose?.mode === 'place') {
      placeAt(spotFrom(e));
      return;
    }
    if (compose || cardOpen || menuFor) {
      setCompose(null);
      closeCard();
      return;
    }
    if (owner) startAdd(spotFrom(e));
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
      if (document.body.classList.contains('is-search')) return;
      if (compose) setCompose(null);
      else if (sheet) setSheet(null);
      else if (cardOpen) closeCard();
      else if (listOpen) setListOpen(false);
      else if (!phone) backToGrid(item);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [compose, sheet, cardOpen, listOpen, phone, item]);

  // ---- bar actions ----
  const onCopy = async () => {
    try {
      await copyPicture(pic.src);
      showToast('Image copied');
    } catch {
      showToast('Couldn’t copy the image');
    }
  };
  const pageUrl = item ? `${window.location.origin}${bookmarkPath(item.id)}` : window.location.href;
  const onShare = async () => {
    if (phone && navigator.share) {
      try {
        await navigator.share({ title: `${item.name} · Trove`, url: pageUrl });
      } catch {
        /* closed */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(pageUrl);
      showToast('Link copied');
    } catch {
      showToast('Couldn’t copy the link');
    }
  };
  const toggleNotes = () => {
    if (phone) setSheet((s) => (s === 'notes' ? null : 'notes'));
    else setListOpen((o) => !o);
  };

  // ---- not in the data (yet) ----
  if (!item) {
    return (
      <main className="bp-col bp-missing">
        <BackButton onBack={() => backToGrid(null)} phone={phone} />
        {isNew ? (
          <div className="bp-missing__box" role="status">
            <b>Adding this bookmark…</b>
            <span>It was just saved. Refresh in a minute, once the site has updated.</span>
            <button type="button" className="bp-btn bp-btn--sec" onClick={() => window.location.reload()}>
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
    );
  }

  const folderName = item.folderNames?.at(-1);
  const edge = dataEdge(item);
  const countLabel = loaded || failed ? String(notes.length) : '·';
  const canAdd = owner && !failed;
  const editing = compose?.mode === 'edit' ? notes.find((n) => n.id === compose.id) : null;
  const nextNum = placed.length + 1;

  const emptyBox = failed ? (
    <div className="bp-empty">
      <b>No notes yet</b>Notes need a picture to pin to. Trove will try the capture again.
    </div>
  ) : owner ? (
    <div className="bp-empty">
      <b>No notes yet</b>
      {phone ? 'Tap' : 'Click'} anywhere on the picture to pin your first note.
    </div>
  ) : (
    <div className="bp-empty">
      <b>No notes yet</b>
    </div>
  );

  const rows = !loaded && !failed ? (
    <SkeletonRows />
  ) : notes.length === 0 ? (
    emptyBox
  ) : (
    notes.map((n) =>
      editing && editing.id === n.id && n.num == null && !phone ? (
        <div className="bp-row bp-row--edit" key={n.id} data-row={n.id}>
          <Composer note={n} initial={n.text} title="Edit note" onCancel={() => setCompose(null)} onSave={saveCompose} />
        </div>
      ) : (
        <div
          key={n.id}
          data-row={n.id}
          className={`bp-row${sel === n.id ? ' is-sel' : ''}`}
          role="button"
          tabIndex={0}
          onClick={() => {
            if (phone) setSheet(null);
            jumpTo(n);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (phone) setSheet(null);
              jumpTo(n);
            }
          }}
        >
          <Num note={n} />
          <div className="bp-row__text">
            <p>{n.text}</p>
            <small>{n.num == null ? `From the extension · ${shortDate(n.date)}` : shortDate(n.date)}</small>
          </div>
          {owner && (
            <span className="bp-row__menu" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
              <NoteMenu note={n} onEdit={() => editNote(n)} onDelete={() => deleteNote(n)} onPlace={() => placeNote(n)} />
            </span>
          )}
        </div>
      )
    )
  );

  // The card next to a pin (desktop).
  let pop = null;
  if (!phone && loaded) {
    const at = compose && (compose.mode === 'add' ? compose : null);
    const n = editing && editing.num != null ? editing : cardOpen && selNote ? selNote : null;
    let style = null;
    if (at) {
      const right = at.x < 62;
      style = { [right ? 'left' : 'right']: right ? `calc(${at.x}% + 24px)` : `calc(${100 - at.x}% + 8px)`, top: `max(0px, calc(${at.y}% - 30px))` };
    } else if (n && n.num == null) {
      style = { right: '16px', top: '16px' }; // the extension's note: no pin, top right (clear of the usual nav pins)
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
          ) : editing ? (
            <Composer note={n} initial={n.text} title="Edit note" onCancel={() => setCompose(null)} onSave={saveCompose} />
          ) : (
            <NoteCard note={n} all={notes} owner={owner} onClose={closeCard} onStep={step} menu={<NoteMenu note={n} onEdit={() => editNote(n)} onDelete={() => deleteNote(n)} />} />
          )}
        </div>
      );
    }
  }

  const ghost = compose?.mode === 'add' ? compose : null;

  return (
    <>
      {phone && (
        <header className="bp-mbar">
          <button type="button" className="bp-mbar__back" onClick={() => backToGrid(item)}>
            {I.back}
            <span>Bookmarks</span>
          </button>
          {pick && <AnotherButton compact roll={another} disabled={!canAnother} onClick={onAnother} />}
        </header>
      )}
      <main className={`bp-col${owner ? ' is-owner' : ''}${compose?.mode === 'place' ? ' is-placing' : ''}`}>
        {!phone && (
          <div className="bp-top">
            <BackButton onBack={() => backToGrid(item)} />
            {pick && <AnotherButton roll={another} disabled={!canAnother} onClick={onAnother} />}
          </div>
        )}
        <div className="bp-intro">
          <h1>{item.name}</h1>
          <div className="bp-facts">
            {typeLabel(pageTypeOf(item))} ·{' '}
            <a href={item.url} target="_blank" rel="noopener noreferrer">
              {item.domain}
            </a>
            {folderName && (
              <>
                {' '}
                · in{' '}
                <a href={`/#bookmarks/${item.folderIds.join('/')}`} onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); onNavigate(`/#bookmarks/${item.folderIds.join('/')}`); } }}>
                  {folderName}
                </a>
              </>
            )}
            {item.added && <> · saved {longDate(item.added)}</>}
            {pick && <span className="bp-pickfrom"> · random pick from {pick.label}</span>}
          </div>
          {item.description && <p className="bp-about">{item.description}</p>}
          {item.tags?.length > 0 && (
            <div className="bp-tags">
              {item.tags.map((t) => {
                const href = `/?tags=${encodeURIComponent(tagSlug(t))}#bookmarks`;
                return (
                  <a key={t} className="bp-tag" href={href} onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); onNavigate(href); } }}>
                    {t}
                  </a>
                );
              })}
            </div>
          )}
        </div>

        <div className={`bp-pic${failed ? ' is-missing' : ''}`} style={!failed && loaded && edge ? { backgroundColor: edge } : undefined}>
          {failed ? (
            <div className="bp-pic__missing" role="img" aria-label={`Preview of ${item.domain} not available`}>
              {I.imgL}
              <b>{item.domain}</b>
              <span>Preview not available</span>
            </div>
          ) : (
            <>
              {!loaded && <div className="bp-skel bp-pic__skel" aria-hidden="true" />}
              <div className={`bp-shot${canAdd && !compose ? ' is-addable' : ''}`} ref={shotRef} onClick={onPictureClick}>
                <img
                  key={pic.src}
                  src={pic.src}
                  alt={`${item.name}, the top of the page`}
                  width={960}
                  height={1440}
                  fetchPriority="high"
                  decoding="async"
                  onLoad={pic.onLoad}
                  onError={pic.onError}
                  className={loaded ? 'is-loaded' : ''}
                  draggable={false}
                />
                {loaded &&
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
                {loaded && halo && placed.some((n) => n.id === halo.id) && (
                  <span key={halo.key} className="bp-halo" style={pinStyle(halo.id)} onAnimationEnd={() => setHalo(null)} aria-hidden="true" />
                )}
                {loaded && ghost && (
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
            </>
          )}
        </div>
      </main>

      {!phone && listOpen && (
        <aside className="bp-list" aria-label="Notes">
          <div className="bp-list__head">
            <b>
              Notes<span className="num">{countLabel}</span>
            </b>
            <button type="button" className="bp-ib" aria-label="Close notes" onClick={() => setListOpen(false)}>
              {I.x}
            </button>
          </div>
          <div className="bp-list__body" ref={listRef}>
            {rows}
          </div>
        </aside>
      )}

      {/* Phone: the selected pin's note floats above the bar. */}
      {phone && cardOpen && selNote && !sheet && (
        <div className="bp-mcard" role="dialog" aria-label={`Note ${selNote.num}`}>
          <NoteCard note={selNote} all={notes} owner={owner} onClose={closeCard} onStep={step} menu={<NoteMenu note={selNote} onEdit={() => editNote(selNote)} onDelete={() => deleteNote(selNote)} />} />
        </div>
      )}

      <div className="bp-dock glass" role="toolbar" aria-label="Bookmark actions">
        <a className="bp-btn bp-btn--pri" href={item.url} target="_blank" rel="noopener noreferrer">
          {I.open}
          Visit site
        </a>
        {phone ? (
          <>
            <button type="button" className="bp-ibtn" aria-label="Copy image" onClick={onCopy} disabled={failed}>
              {I.img}
            </button>
            <button type="button" className="bp-ibtn" aria-label="Share" onClick={onShare}>
              {I.share}
            </button>
            <button type="button" className={`bp-btn bp-btn--sec${sheet === 'notes' ? ' is-on' : ''}`} aria-label={`Notes, ${notes.length}${notes.length > placed.length ? `: ${placed.length} pinned, ${notes.length - placed.length} from the extension` : ''}`} aria-expanded={sheet === 'notes'} onClick={toggleNotes}>
              {I.note}
              <span className="bp-count num">{countLabel}</span>
            </button>
          </>
        ) : (
          <>
            <button type="button" className="bp-btn bp-btn--sec" onClick={onCopy} disabled={failed}>
              {I.img}
              Copy image
            </button>
            <button type="button" className="bp-btn bp-btn--sec" onClick={onShare}>
              {I.share}
              Share
            </button>
            <span className="bp-sep" aria-hidden="true" />
            <button type="button" className={`bp-btn bp-btn--sec${listOpen ? ' is-on' : ''}`} aria-expanded={listOpen} onClick={toggleNotes}>
              {I.note}
              Notes
              <span className="bp-count num">{countLabel}</span>
            </button>
            {canAdd && (
              <button type="button" className={`bp-btn bp-btn--sec${compose?.mode === 'add' ? ' is-on' : ''}`} onClick={addFromBar} disabled={!loaded}>
                {I.plus}
                Add note
              </button>
            )}
          </>
        )}
      </div>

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

      {phone && sheet && <PhoneSheet
        title={sheet === 'compose' ? (compose?.mode === 'edit' ? 'Edit note' : 'New note') : null}
        count={countLabel}
        onClose={() => {
          setSheet(null);
          if (compose?.mode !== 'place') setCompose(null);
        }}
      >
        {sheet === 'compose' && compose ? (
          <div className="bp-sheet__compose">
            <Composer
              big
              note={compose.mode === 'edit' ? editing : { num: nextNum }}
              initial={compose.mode === 'edit' ? editing?.text || '' : ''}
              title={compose.mode === 'edit' ? 'Edit note' : 'New note'}
              onCancel={() => {
                setCompose(null);
                setSheet(null);
              }}
              onSave={saveCompose}
            />
          </div>
        ) : (
          <div className="bp-list__body" ref={listRef}>
            {rows}
          </div>
        )}
      </PhoneSheet>}
    </>
  );
}

// "Another one": rolls again from the same set. Phones: the dice alone, in the top bar.
function AnotherButton({ compact = false, roll, disabled, onClick }) {
  return (
    <button
      type="button"
      className={`bp-another${compact ? ' bp-another--compact' : ''}${roll.state ? ` is-${roll.state}` : ''}`}
      aria-label={compact ? 'Another one' : undefined}
      title={compact ? 'Another one' : undefined}
      disabled={disabled}
      onClick={onClick}
    >
      <DiceIcon face={roll.face} />
      {!compact && <span>Another one</span>}
    </button>
  );
}

function BackButton({ onBack }) {
  return (
    <a
      className="bp-back"
      href="/#bookmarks"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey) return;
        e.preventDefault();
        onBack();
      }}
    >
      {I.back}
      Bookmarks
    </a>
  );
}

// Phone: a bottom sheet with a dim layer. Drag the handle down or tap the dim area to close.
function PhoneSheet({ title, count, onClose, children }) {
  const [dy, setDy] = useState(0);
  const start = useRef(null);
  const ref = useRef(null);
  useLayoutEffect(() => {
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = prev;
    };
  }, []);
  return createPortal(
    <div className="bp-sheet-root">
      <div className="bp-scrim" onClick={onClose} aria-hidden="true" />
      <div
        className="bp-sheet"
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title || 'Notes'}
        style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : undefined}
      >
        <div
          className="bp-grab"
          onPointerDown={(e) => {
            start.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => start.current != null && setDy(Math.max(0, e.clientY - start.current))}
          onPointerUp={() => {
            start.current = null;
            if (dy > 80) onClose();
            setDy(0);
          }}
        >
          <span />
        </div>
        <div className="bp-list__head">
          <b>
            {title || (
              <>
                Notes<span className="num">{count}</span>
              </>
            )}
          </b>
          <button type="button" className="bp-ib" aria-label="Close" onClick={onClose}>
            {I.x}
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

