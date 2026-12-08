import { useMemo, useRef, useState } from 'react';
import { ArrowUpRightIcon, GitHubIcon, ListIcon, ThumbsIcon } from './Icons.jsx';
import { githubRepo, isNew } from '../lib/references.js';
import { addRecent } from '../lib/search.js';
import { linkEntries, useCardMenu, useLongPress } from './CardMenu.jsx';
import PreviewImage from './PreviewImage.jsx';
import { useNearView } from '../lib/nearView.js';
import { fetchHigh, phoneSrc } from '../lib/phoneImage.js';

// The Open Source tab: a header row (title, count and a Thumbnails / List switch
// that is remembered), category pills (All and one per section, single choice),
// then each section as big thumbnail cards or as one row per project.
// Thumbnails: the site's or demo's screenshot edge to edge in a 16:10 frame, the
// name with where it lives (GitHub or the domain), one line of description and
// up to three tags. List: a small picture, the name and line, the tags, the repo
// (or domain) and an arrow. On phones the switch shows only its icons and the
// list drops the tags and the repo.
export const VIEW_KEY = 'trove:os-view';
const readView = () => {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'thumbs';
  } catch {
    return 'thumbs';
  }
};
const saveView = (v) => {
  try {
    localStorage.setItem(VIEW_KEY, v);
  } catch {
    // Private mode or blocked storage: the switch still works for this visit.
  }
};

// Tags worth showing: "GitHub" and "Open source" say nothing on this tab.
const shownTags = (item) => (item.tags || []).filter((t) => !/^(github|open source)$/i.test(t)).slice(0, 3);
const isGitHub = (item) => item.domain === 'github.com';
const repoLabel = (item) => {
  const r = githubRepo(item.url);
  if (r) return `${r.owner}/${r.repo}`;
  if (isGitHub(item)) return item.url.replace(/^https?:\/\/github\.com\//, '').split('/').slice(0, 2).join('/');
  return item.domain;
};

function Tags({ item, className = '' }) {
  const tags = shownTags(item);
  if (!tags.length) return null;
  return (
    <span className={`os-tags ${className}`}>
      {tags.map((t) => (
        <span key={t} className="os-tag">
          {t}
        </span>
      ))}
    </span>
  );
}

// The screenshot set in the data file; without one, the usual preview chain.
// `box` is the frame around it: a screenshot that is not a priority is only
// requested once that frame comes near the screen (lib/nearView.js); phones get
// its smaller copy (lib/phoneImage.js); `phone` is its width there.
function Picture({ item, priority, high, box, phone }) {
  const near = useNearView(box, Boolean(item.image) && !priority);
  if (!item.image) return <PreviewImage item={item} className="card__img" priority={priority} high={high} lazy={!priority} iconSize={24} />;
  if (!near) return null;
  return (
    <img
      src={phoneSrc(item.image, 960, phone)}
      alt=""
      width={960}
      height={600}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority && high ? 'high' : undefined}
      decoding="async"
    />
  );
}

function OsCard({ item, priority, high, onMenu }) {
  const press = useLongPress(onMenu);
  const box = useRef(null);
  return (
    <a className="os-card" href={item.url} target="_blank" rel="noopener noreferrer" data-key={item.key} onClick={() => addRecent(`item:${item.key}`)} onContextMenu={onMenu} {...press}>
      <span className="os-card__pic" ref={box}>
        <Picture item={item} priority={priority} high={high} box={box} />
        {isNew(item.added) && <span className="os-new">New</span>}
      </span>
      <span className="os-card__meta">
        <span className="os-card__top">
          <span className="os-card__name">{item.name}</span>
          <span className="os-card__host">
            {isGitHub(item) ? (
              <>
                <GitHubIcon width={12} height={12} />
                GitHub
              </>
            ) : (
              item.domain
            )}
          </span>
        </span>
        <span className="os-card__desc">{item.description}</span>
        <Tags item={item} />
      </span>
    </a>
  );
}

function OsRow({ item, priority, high, onMenu }) {
  const press = useLongPress(onMenu);
  const box = useRef(null);
  return (
    <a className="os-row" href={item.url} target="_blank" rel="noopener noreferrer" data-key={item.key} onClick={() => addRecent(`item:${item.key}`)} onContextMenu={onMenu} {...press}>
      <span className="os-row__pic" ref={box}>
        <Picture item={item} priority={priority} high={high} box={box} phone={72} />
      </span>
      <span className="os-row__text">
        <span className="os-row__name">{item.name}</span>
        <span className="os-row__desc">{item.description}</span>
      </span>
      <Tags item={item} className="os-row__tags" />
      <span className="os-row__host">{repoLabel(item)}</span>
      <span className="os-row__go" aria-hidden="true">
        <ArrowUpRightIcon width={16} height={16} />
      </span>
    </a>
  );
}

export default function OpenSourceView({ tab, itemsBySection }) {
  const [view, setViewState] = useState(readView);
  const [only, setOnly] = useState('all'); // 'all' or a section id
  const { openMenu, element: menuEl } = useCardMenu();
  const setView = (v) => {
    setViewState(v);
    saveView(v);
  };
  const sections = useMemo(() => (tab.sections || []).map((section) => ({ section, items: itemsBySection.get(section.id) || [] })).filter((s) => s.items.length), [tab, itemsBySection]);
  const total = sections.reduce((n, s) => n + s.items.length, 0);
  const shown = only === 'all' ? sections : sections.filter((s) => s.section.id === only);
  let index = 0;

  return (
    <div className="open-source">
      <div className="bm-bar">
        <h2 className="tab-head__title">{tab.label}</h2>
        <div className="bm-tools">
          <span className="bm-count num tab-head__count">{total} projects</span>
          <div className="os-switch" role="radiogroup" aria-label="View">
            <button type="button" role="radio" className="os-switch__opt" aria-checked={view === 'thumbs'} aria-label="Thumbnails" title="Thumbnails" onClick={() => setView('thumbs')}>
              <ThumbsIcon width={16} height={16} />
              <span className="os-switch__label">Thumbnails</span>
            </button>
            <button type="button" role="radio" className="os-switch__opt" aria-checked={view === 'list'} aria-label="List" title="List" onClick={() => setView('list')}>
              <ListIcon width={16} height={16} />
              <span className="os-switch__label">List</span>
            </button>
          </div>
        </div>
      </div>

      <div className="tab-pills-row">
        <div className="bm-pills tab-pills" role="group" aria-label="Category">
          <button type="button" className="bm-pill" aria-pressed={only === 'all'} onClick={() => setOnly('all')}>
            All <span className="bm-pill__n num">{total}</span>
          </button>
          {sections.map(({ section, items }) => (
            <button key={section.id} type="button" className="bm-pill" aria-pressed={only === section.id} onClick={() => setOnly(only === section.id ? 'all' : section.id)}>
              {section.title} <span className="bm-pill__n num">{items.length}</span>
            </button>
          ))}
        </div>
      </div>

      {shown.map(({ section, items }) => (
        <section key={section.id} className="os-section" aria-labelledby={`os-${section.id}`}>
          <div className="os-section__head">
            <h3 id={`os-${section.id}`}>{section.title}</h3>
            <span className="os-section__count num">{items.length}</span>
          </div>
          {view === 'list' ? (
            <div className="os-list">
              {items.map((item) => (
                <OsRow key={item.key} item={item} priority={index < 8} high={fetchHigh(index++)} onMenu={(e) => openMenu(e, linkEntries(item), item.name)} />
              ))}
            </div>
          ) : (
            <div className="os-grid">
              {items.map((item) => (
                <OsCard key={item.key} item={item} priority={index < 8} high={fetchHigh(index++)} onMenu={(e) => openMenu(e, linkEntries(item), item.name)} />
              ))}
            </div>
          )}
        </section>
      ))}
      {menuEl}
    </div>
  );
}
