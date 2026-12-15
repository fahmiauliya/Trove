import { useMemo, useRef, useState } from 'react';
import { SideList, SideTabs } from './SideList.jsx';
import { ArrowUpRightIcon } from './Icons.jsx';
import { githubRepo } from '../lib/references.js';
import { addRecent } from '../lib/search.js';
import { linkEntries, useCardMenu, useLongPress } from './CardMenu.jsx';
import PreviewImage from './PreviewImage.jsx';
import { useNearView } from '../lib/nearView.js';
import { fetchHigh, phoneSrc } from '../lib/phoneImage.js';

// The Open Source tab (Figma "Open Source · List"): on desktop the categories in
// the sidebar (All and one per section, one at a time), on phones as a row of tabs;
// then each section as a simple list, 4 per row on desktop: a 52×32 cover, the name
// and one line of description, cut with "…". A row's repo (or domain) is in its
// title, and an arrow shows on hover.
const repoLabel = (item) => {
  const r = githubRepo(item.url);
  if (r) return `${r.owner}/${r.repo}`;
  if (item.domain === 'github.com') return item.url.replace(/^https?:\/\/github\.com\//, '').split('/').slice(0, 2).join('/');
  return item.domain;
};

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

function OsRow({ item, priority, high, onMenu }) {
  const press = useLongPress(onMenu);
  const box = useRef(null);
  return (
    <a className="os-row" href={item.url} target="_blank" rel="noopener noreferrer" title={repoLabel(item)} data-key={item.key} onClick={() => addRecent(`item:${item.key}`)} onContextMenu={onMenu} {...press}>
      <span className="os-row__pic" ref={box}>
        <Picture item={item} priority={priority} high={high} box={box} phone={104} />
      </span>
      <span className="os-row__text">
        <span className="os-row__name">{item.name}</span>
        <span className="os-row__desc">{item.description}</span>
      </span>
      <span className="os-row__go" aria-hidden="true">
        <ArrowUpRightIcon width={14} height={14} />
      </span>
    </a>
  );
}

export default function OpenSourceView({ tab, itemsBySection }) {
  const [only, setOnly] = useState('all'); // 'all' or a section id
  const { openMenu, element: menuEl } = useCardMenu();
  const sections = useMemo(() => (tab.sections || []).map((section) => ({ section, items: itemsBySection.get(section.id) || [] })).filter((s) => s.items.length), [tab, itemsBySection]);
  const total = sections.reduce((n, s) => n + s.items.length, 0);
  const shown = only === 'all' ? sections : sections.filter((s) => s.section.id === only);
  const choices = sections.map(({ section, items }) => ({ id: section.id, label: section.title, n: items.length, on: only === section.id }));
  const pick = (id) => setOnly(only === id ? 'all' : id);
  let index = 0;

  return (
    <div className="bm-layout side-layout">
      <SideList id="os-side" title="Category" total={total} allOn={only === 'all'} onAll={() => setOnly('all')} items={choices} onPick={pick} />
      <div className="open-source">
        <SideTabs label="Category" allOn={only === 'all'} onAll={() => setOnly('all')} items={choices} onPick={pick} />
        <div className="bm-bar">
          <h2 className="tab-head__title">{tab.label}</h2>
          <div className="bm-tools">
            <span className="bm-count num tab-head__count">{total} projects</span>
          </div>
        </div>

        {shown.map(({ section, items }) => (
          <section key={section.id} className="os-section" aria-labelledby={`os-${section.id}`}>
            <div className="os-section__head">
              <h3 id={`os-${section.id}`}>{section.title}</h3>
              <span className="os-section__count num">{items.length}</span>
            </div>
            <div className="os-list">
              {items.map((item) => (
                <OsRow key={item.key} item={item} priority={index < 8} high={fetchHigh(index++)} onMenu={(e) => openMenu(e, linkEntries(item), item.name)} />
              ))}
            </div>
          </section>
        ))}
        {menuEl}
      </div>
    </div>
  );
}
