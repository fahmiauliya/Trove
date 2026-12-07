import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CheckIcon16, ChevIcon, FilterIcon, XIcon16 } from './BookmarkIcons.jsx';
import { PAGE_TYPES, typeLabel } from '../lib/bookmarkFilters.js';
import { FLAGS } from '../lib/flags.js';

// The Bookmarks toolbar parts: page-type pills (wrapping on desktop, one scrolling
// row on phones), the Sort menu, the inline Filters panel (desktop and tablet), the
// Filters sheet body (phones), the active tag chips and the empty result.

export function FiltersButton({ count, expanded, onClick, className = '' }) {
  return (
    <button type="button" className={`bm-tbtn ${className}`.trim()} aria-expanded={expanded} aria-haspopup="dialog" onClick={onClick}>
      <FilterIcon />
      <span>Filters</span>
      {count > 0 && (
        <span className="bm-tbtn__n" aria-label={`${count} on`}>
          {count}
        </span>
      )}
    </button>
  );
}

// With `counts`, a type with no bookmarks keeps its place but is drawn muted;
// choosing it shows the empty result. `showCounts` adds the number to each pill.
export function TypePills({ filter, onToggleType, onAll, counts = null, showCounts = true, withAll = true }) {
  return (
    <>
      {withAll && (
        <button type="button" className="bm-pill" aria-pressed={!filter.types.length} onClick={onAll}>
          All
        </button>
      )}
      {PAGE_TYPES.map(([id, label]) => (
        <button
          key={id}
          type="button"
          className={`bm-pill${counts && !counts[id] ? ' is-zero' : ''}`}
          aria-pressed={filter.types.includes(id)}
          title={counts && !counts[id] ? 'No bookmarks yet' : undefined}
          onClick={() => onToggleType(id)}
        >
          {label}
          {counts && showCounts && <span className="bm-pill__n">{counts[id]}</span>}
        </button>
      ))}
    </>
  );
}

// Phones: the page types in one row that scrolls sideways inside its own strip,
// faded at the edges; the chosen type scrolls into view.
export function PhoneTypeRow({ filter, onToggleType, onAll }) {
  const ref = useRef(null);
  const [edges, setEdges] = useState({ start: false, end: true });
  const fade = () => {
    const el = ref.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft > 2, end: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
  };
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sel = el.querySelector('.bm-pill[aria-pressed="true"]');
    if (sel && filter.types.length && (sel.offsetLeft + sel.offsetWidth > el.scrollLeft + el.clientWidth || sel.offsetLeft < el.scrollLeft)) {
      el.scrollLeft = Math.max(0, sel.offsetLeft - 48);
    }
    fade();
  }, [filter.types.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} className={`bm-prow${edges.start ? ' is-start' : ''}${edges.end ? ' is-end' : ''}`} role="group" aria-label="Page type" onScroll={fade}>
      <div className="bm-prow__in">
        <TypePills filter={filter} onToggleType={onToggleType} onAll={onAll} />
      </div>
    </div>
  );
}

// Desktop: a two-item menu, Most recent and Oldest.
export function SortMenu({ sort, onSort }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    const key = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        ref.current?.querySelector('.bm-tbtn')?.focus();
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const items = [...(ref.current?.querySelectorAll('.bm-menu__item') || [])];
        const at = items.indexOf(document.activeElement);
        items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
      }
    };
    document.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key, true);
    ref.current?.querySelector('.bm-menu__item[aria-checked="true"]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);
  const pick = (s) => {
    onSort(s);
    setOpen(false);
    ref.current?.querySelector('.bm-tbtn')?.focus();
  };
  return (
    <span className="bm-anchor" ref={ref}>
      <button type="button" className="bm-tbtn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {sort === 'oldest' ? 'Oldest' : 'Most recent'}
        <ChevIcon />
      </button>
      {open && (
        <div className="bm-pop bm-pop--menu" role="menu" aria-label="Sort">
          {[
            ['recent', 'Most recent'],
            ['oldest', 'Oldest'],
          ].map(([id, label]) => (
            <button key={id} type="button" className="bm-menu__item" role="menuitemradio" aria-checked={sort === id} onClick={() => pick(id)}>
              {label}
              {sort === id && <CheckIcon16 />}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}

function TagChoices({ tags, filter, onToggleTag, limit }) {
  const [all, setAll] = useState(false);
  const top = all ? tags : tags.slice(0, limit);
  // A selected tag always shows, even when it is not among the most used.
  const extra = all ? [] : tags.slice(limit).filter((t) => filter.tags.includes(t.slug));
  return (
    <>
      <div className="bm-fsec__head">
        <h3 className="bm-fsec__title">Tags, all must match</h3>
        {tags.length > limit && (
          <button type="button" className="bm-linkbtn" onClick={() => setAll((a) => !a)} aria-expanded={all}>
            {all ? 'Fewer tags' : `All ${tags.length} tags`}
          </button>
        )}
      </div>
      <div className="bm-pills" role="group" aria-label="Tags">
        {[...top, ...extra].map((t) => (
          <button key={t.slug} type="button" className="bm-pill" aria-pressed={filter.tags.includes(t.slug)} onClick={() => onToggleTag(t.slug)}>
            {t.label} <span className="bm-pill__n">{t.count}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function FolderChoices({ folders, currentIds, rootCount, onOpenFolder }) {
  const cur = currentIds.join('/');
  return (
    <>
      <h3 className="bm-fsec__title">Folder</h3>
      <div role="radiogroup" aria-label="Folder">
        <button type="button" className="bm-radio" role="radio" aria-checked={!cur} onClick={() => onOpenFolder([])}>
          <span className="bm-radio__dot" />
          All bookmarks
          <span className="bm-radio__n">{rootCount}</span>
        </button>
        {folders.map((f) => (
          <button key={f.ids.join('/')} type="button" className="bm-radio" role="radio" aria-checked={cur === f.ids.join('/')} style={{ paddingLeft: 8 + f.ids.length * 24 }} onClick={() => onOpenFolder(f.ids)}>
            <span className="bm-radio__dot" />
            <span className="bm-radio__label">{f.name}</span>
            <span className="bm-radio__n">{f.count}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function SavedSwitch({ filter, onSaved }) {
  if (!FLAGS.save) return null;
  return (
    <button type="button" className="bm-switch" role="switch" aria-checked={filter.saved} onClick={() => onSaved(!filter.saved)}>
      Only bookmarks I saved
      <span className="bm-switch__track" />
    </button>
  );
}

// Desktop and tablet: an inline panel under the pills, so nothing is covered and the
// results stay in view. Tags (all must match), folder, and (behind the Save flag)
// Only bookmarks I saved.
export function FiltersPanel({ filter, tags, folders, currentIds, rootCount, matchCount, on, onClose }) {
  return (
    <section className="bm-fpanel" aria-label="Filters" id="bm-filters">
      <div className="bm-fpanel__col bm-fpanel__col--wide">
        <TagChoices tags={tags} filter={filter} onToggleTag={on.toggleTag} limit={18} />
      </div>
      <div className="bm-fpanel__col">
        <FolderChoices folders={folders} currentIds={currentIds} rootCount={rootCount} onOpenFolder={on.openFolder} />
      </div>
      {FLAGS.save && (
        <div className="bm-fpanel__col">
          <h3 className="bm-fsec__title">Show</h3>
          <SavedSwitch filter={filter} onSaved={on.saved} />
        </div>
      )}
      <div className="bm-fpanel__foot">
        <span aria-live="polite">
          {matchCount} bookmark{matchCount === 1 ? '' : 's'} match
        </span>
        <span className="bm-fpanel__acts">
          <button type="button" className="bm-linkbtn" onClick={on.clear}>
            Clear all
          </button>
          <button type="button" className="bm-tbtn" onClick={onClose}>
            Done
          </button>
        </span>
      </div>
    </section>
  );
}

// Phones: the Filters sheet's content. Sort, page type, tags, folder, saved.
export function FiltersSheetBody({ filter, tags, typeCounts, folders, currentIds, rootCount, on }) {
  return (
    <>
      <div className="bm-fsec" role="radiogroup" aria-label="Sort">
        <h3 className="bm-fsec__title">Sort</h3>
        <div className="bm-pills">
          {[
            ['recent', 'Most recent'],
            ['oldest', 'Oldest'],
          ].map(([id, label]) => (
            <button key={id} type="button" className="bm-pill" role="radio" aria-checked={filter.sort === id} aria-pressed={filter.sort === id} onClick={() => on.sort(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="bm-fsec">
        <h3 className="bm-fsec__title">Page type</h3>
        <div className="bm-pills" role="group" aria-label="Page type">
          <TypePills filter={filter} onToggleType={on.toggleType} onAll={on.allTypes} counts={typeCounts} withAll={false} />
        </div>
      </div>
      <div className="bm-fsec">
        <TagChoices tags={tags} filter={filter} onToggleTag={on.toggleTag} limit={12} />
      </div>
      <div className="bm-fsec">
        <FolderChoices folders={folders} currentIds={currentIds} rootCount={rootCount} onOpenFolder={on.openFolder} />
      </div>
      {FLAGS.save && (
        <div className="bm-fsec">
          <SavedSwitch filter={filter} onSaved={on.saved} />
        </div>
      )}
    </>
  );
}

// Tags that are on: black chips with ×, and Clear all.
export function ActiveTags({ filter, labelOf, on }) {
  if (!filter.tags.length) return null;
  return (
    <div className="bm-active">
      <span className="bm-active__label">Tags</span>
      {filter.tags.map((slug) => (
        <button key={slug} type="button" className="bm-chipx" onClick={() => on.toggleTag(slug)} aria-label={`Remove tag ${labelOf(slug)}`}>
          {labelOf(slug)}
          <XIcon16 width={10} height={10} />
        </button>
      ))}
      <button type="button" className="bm-linkbtn" onClick={on.clear}>
        Clear all
      </button>
    </div>
  );
}

const joinAnd = (parts, word = 'and') => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} ${word} ${parts[parts.length - 1]}`);

// Says what's empty and why, offers each filter on its own (with counts) and one
// Clear filters button.
export function EmptyResult({ filter, labelOf, scopeName, alone, on }) {
  const types = filter.types.map(typeLabel);
  const tags = filter.tags.map(labelOf);
  const noun = types.length ? `${joinAnd(types, 'or')} pages` : 'bookmarks';
  const title = `No ${noun}${tags.length ? ` tagged ${joinAnd(tags)}` : ''}${filter.saved ? ' that you saved' : ''}`;
  // A page type nobody has used yet says so, instead of a generic "nothing matches".
  const zero = alone.filter((a) => a.key.startsWith('type:') && a.count === 0).map((a) => a.short);
  const many = !zero.length && alone.length > 1;
  const parts = alone.map((a) => `${a.count} ${a.phrase}`);
  const why = zero.length
    ? `No bookmarks are typed ${joinAnd(zero, 'or')} yet.`
    : many
      ? `${joinAnd(parts)} are in ${scopeName}, but none are ${alone.length === 2 ? 'both' : 'all of these'}.`
      : `Nothing in ${scopeName} matches this filter.`;
  return (
    <section className="bm-empty" aria-live="polite">
      <h2>{title}</h2>
      <p>{why}</p>
      {many && (
        <div className="bm-empty__row">
          {alone
            .filter((a) => a.count > 0)
            .map((a) => (
              <button key={a.key} type="button" className="bm-pill" onClick={a.only}>
                Only {a.short} <span className="bm-pill__n">{a.count}</span>
              </button>
            ))}
        </div>
      )}
      <button type="button" className="bm-button bm-button--dark" onClick={on.clear}>
        Clear filters
      </button>
    </section>
  );
}
