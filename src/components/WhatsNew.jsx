import { useEffect } from 'react';
import { useSearch } from './Search.jsx';
import { modLabel } from '../lib/platform.js';
import { bookmarkPath, navigate } from '../lib/bookmarkRoute.js';
import { pageTypeOf, typeLabel } from '../lib/bookmarkFilters.js';
import { phoneSrc } from '../lib/phoneImage.js';
import {
  KINDS,
  entries,
  entryBookmarks,
  entryComponents,
  entryPath,
  findEntry,
  formatDate,
  isNewEntry,
  kindLabel,
  listPath,
  markSeen,
} from '../lib/updates.js';

// What's new (Designer's option A, the timeline): /whats-new lists every entry,
// newest first, with filter chips (All, Bookmarks, Components, Open Source, Site);
// /whats-new/<id> is one entry on its own page, with a back link and the next older
// entry. Entries come from src/data/updates.json (see src/lib/updates.js).

// In-app links: a real href (open in a new tab works), moved with pushState on a plain click.
function go(e, url, state) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  navigate(url, { state });
  window.scrollTo({ top: 0 });
}

function Arrow() {
  return <span aria-hidden="true"> →</span>;
}

// The line above the title: "Bookmarks · 3 new".
function kindLine(entry) {
  const n = (entry.bookmarks || entry.components || []).length;
  return [kindLabel(entry.kind), n ? `${n} new` : null].filter(Boolean).join(' · ');
}

function EntryLink({ entry }) {
  const search = useSearch();
  const link = entry.link;
  if (!link) return null;
  if (link.action === 'search') {
    return (
      <button type="button" className="wn-more" onClick={() => search?.openSearch()}>
        {link.label} {modLabel('K')}
        <Arrow />
      </button>
    );
  }
  const href = `/${link.to || ''}`;
  return (
    <a className="wn-more" href={href} onClick={(e) => go(e, href)}>
      {link.label}
      <Arrow />
    </a>
  );
}

function Pictures({ entry, full }) {
  const bms = entryBookmarks(entry);
  if (bms.length) {
    return (
      <ul className={`wn-bms${full ? ' wn-bms--full' : ''}`} style={{ '--n': bms.length }}>
        {bms.map(({ item, src }) => (
          <li key={item.id}>
            <a className="wn-bm" href={bookmarkPath(item.id)} onClick={(e) => go(e, bookmarkPath(item.id))}>
              <span className="wn-bm__pic" style={{ background: item.edge || undefined }}>
                {src && <img src={phoneSrc(src, 960, full ? undefined : 120)} alt="" loading="lazy" decoding="async" />}
              </span>
              <span className="wn-bm__name">{item.name}</span>
              {full && item.pageType && <span className="wn-bm__type">{typeLabel(pageTypeOf(item))}</span>}
            </a>
          </li>
        ))}
      </ul>
    );
  }
  const comps = entryComponents(entry);
  if (comps.length) {
    return (
      <ul className={`wn-comps${full ? ' wn-comps--full' : ''}`}>
        {comps.map(({ item, src }) => (
          <li key={item.name}>
            <a className="wn-comp" href={item.url} target="_blank" rel="noopener noreferrer">
              <span className="wn-comp__pic" style={{ background: item.media?.bg || undefined }}>
                {src && <img src={src} alt="" loading="lazy" decoding="async" className={item.media?.blend ? 'is-blend' : undefined} />}
              </span>
              <span className="wn-bm__name">{item.name}</span>
            </a>
          </li>
        ))}
      </ul>
    );
  }
  if (!entry.pictures?.length) return null;
  return (
    <div className="wn-shots">
      {entry.pictures.map((p) => (
        <img key={p.src} className="wn-shot" src={phoneSrc(p.src, p.w)} width={p.w} height={p.h} alt={p.alt || ''} loading="lazy" decoding="async" />
      ))}
    </div>
  );
}

function Empty({ title, text, action }) {
  return (
    <div className="wn-empty" role="status">
      <p className="wn-empty__title">{title}</p>
      <p className="wn-empty__text">{text}</p>
      {action}
    </div>
  );
}

function List({ kind }) {
  const all = entries();
  const shown = kind ? all.filter((e) => e.kind === kind) : all;
  const count = (k) => all.filter((e) => e.kind === k).length;
  const chips = [[null, 'All', all.length], ...KINDS.map(([k, label]) => [k, label, count(k)])];
  useEffect(() => {
    document.title = "What's new · Trove";
  }, []);
  return (
    <>
      <header className="wn-head">
        <h1>What&apos;s new</h1>
        <p>New bookmarks, components, projects and site changes.</p>
      </header>
      {all.length > 0 && (
        <div className="wn-chips" role="group" aria-label="Show updates for">
          {chips.map(([k, label, n]) => (
            <button key={label} type="button" className="wn-chip" aria-pressed={kind === k} onClick={() => navigate(listPath(k), { replace: true })}>
              {label}
              <span className="wn-chip__n num">{n}</span>
            </button>
          ))}
        </div>
      )}
      {all.length === 0 ? (
        <Empty title="Nothing here yet" text="New bookmarks, components and changes will show up here." />
      ) : shown.length === 0 ? (
        <Empty
          title={`No ${kindLabel(kind)} updates yet`}
          text="Try another tab, or see everything."
          action={
            <button type="button" className="wn-empty__btn" onClick={() => navigate(listPath(null), { replace: true })}>
              Show all updates
            </button>
          }
        />
      ) : (
        <ol className="wn-list">
          {shown.map((entry) => {
            const fresh = isNewEntry(entry);
            return (
              <li key={entry.id} className="wn-entry" data-id={entry.id}>
                <div className="wn-when">
                  <time dateTime={entry.date}>{formatDate(entry.date)}</time>
                  {fresh && <span className="wn-new">New</span>}
                </div>
                <div className="wn-body">
                  <p className="wn-kind">{kindLine(entry)}</p>
                  <h2 className="wn-title">
                    <a href={entryPath(entry.id)} onClick={(e) => go(e, entryPath(entry.id), { fromList: window.location.pathname + window.location.search })}>
                      {entry.title}
                    </a>
                  </h2>
                  <p className="wn-text">{entry.text}</p>
                  <Pictures entry={entry} />
                  <EntryLink entry={entry} />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}

function One({ id }) {
  const all = entries();
  const entry = findEntry(id);
  const i = all.indexOf(entry);
  const older = i >= 0 ? all[i + 1] : null;
  const newer = i > 0 ? all[i - 1] : null;
  useEffect(() => {
    document.title = entry ? `${entry.title} · What's new · Trove` : "What's new · Trove";
  }, [entry]);
  const back = (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const from = window.history.state?.fromList;
    if (from) window.history.back();
    else {
      navigate(listPath(null));
      window.scrollTo({ top: 0 });
    }
  };
  return (
    <article className="wn-one">
      <a className="wn-back" href={listPath(null)} onClick={back}>
        <span aria-hidden="true">←</span>What&apos;s new
      </a>
      {!entry ? (
        <Empty title="This update is not here" text="It may have moved. All updates are on the What's new page." />
      ) : (
        <>
          <p className="wn-one__meta">
            <time dateTime={entry.date}>{formatDate(entry.date)}</time> · {kindLine(entry)}
          </p>
          <h1 className="wn-one__title">{entry.title}</h1>
          <p className="wn-one__text">{entry.text}</p>
          <Pictures entry={entry} full />
          <EntryLink entry={entry} />
          {(older || newer) && (
            <nav className="wn-pager" aria-label="More updates">
              {newer ? (
                <a className="wn-pager__link" href={entryPath(newer.id)} onClick={(e) => go(e, entryPath(newer.id))}>
                  <small>Newer</small>
                  <span><span aria-hidden="true">← </span>{newer.title}</span>
                </a>
              ) : <span />}
              {older && (
                <a className="wn-pager__link wn-pager__link--older" href={entryPath(older.id)} onClick={(e) => go(e, entryPath(older.id))}>
                  <small>Older</small>
                  <span>{older.title}<span aria-hidden="true"> →</span></span>
                </a>
              )}
            </nav>
          )}
        </>
      )}
    </article>
  );
}

export default function WhatsNew({ id, kind }) {
  // Opening the page (the list or one entry) clears the dot on the What's new links.
  useEffect(() => {
    markSeen();
  }, []);
  return <main className="wn container--wide">{id ? <One key={id} id={id} /> : <List kind={kind} />}</main>;
}
