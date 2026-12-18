import { useEffect, useMemo, useState } from 'react';
import { SideList, SideMenu } from './SideList.jsx';
import { ArrowUpRightIcon } from './Icons.jsx';
import { githubRepo } from '../lib/references.js';
import { addRecent } from '../lib/search.js';
import { linkEntries, useCardMenu, useLongPress } from './CardMenu.jsx';

// The Open Source tab (Figma "Open Source — Desktop 1440" and "— Phone 390"): one
// view, a list of white raised cards on a #f9f9f9 page. On desktop the categories
// sit in the sidebar and the cards run 2 per row; on phones the categories are a
// plain-text "All ⌄" menu in place of the page title and the cards run 1 per row.
// A card (Figma "Open source item", Layout=Card): the name, where it lives
// (GitHub or the domain) in a small pill, an arrow at the right, and one line of
// description, cut with "…".
const isGitHub = (item) => item.domain === 'github.com';
const repoLabel = (item) => {
  const r = githubRepo(item.url);
  if (r) return `${r.owner}/${r.repo}`;
  if (item.domain === 'github.com') return item.url.replace(/^https?:\/\/github\.com\//, '').split('/').slice(0, 2).join('/');
  return item.domain;
};

function OsItem({ item, onMenu }) {
  const press = useLongPress(onMenu);
  return (
    <a className="os-item" href={item.url} target="_blank" rel="noopener noreferrer" title={repoLabel(item)} data-key={item.key} onClick={() => addRecent(`item:${item.key}`)} onContextMenu={onMenu} {...press}>
      <span className="os-item__top">
        <span className="os-item__name">{item.name}</span>
        <span className="os-item__src">{isGitHub(item) ? 'GitHub' : item.domain}</span>
        <span className="os-item__go" aria-hidden="true">
          <ArrowUpRightIcon width={12} height={12} />
        </span>
      </span>
      <span className="os-item__desc">{item.description}</span>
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

  // The page itself is #f9f9f9 here, so the white cards stand out.
  useEffect(() => {
    document.body.classList.add('is-os');
    return () => document.body.classList.remove('is-os');
  }, []);

  return (
    <div className="bm-layout side-layout">
      <SideList id="os-side" title="Category" total={total} allOn={only === 'all'} onAll={() => setOnly('all')} items={choices} onPick={pick} />
      <div className="open-source">
        <div className="bm-bar">
          <h2 className="tab-head__title">{tab.label}</h2>
          <SideMenu label="Category" total={total} allOn={only === 'all'} onAll={() => setOnly('all')} items={choices} onPick={(id) => setOnly(id)} />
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
            <div className="os-items">
              {items.map((item) => (
                <OsItem key={item.key} item={item} onMenu={(e) => openMenu(e, linkEntries(item), item.name)} />
              ))}
            </div>
          </section>
        ))}
        {menuEl}
      </div>
    </div>
  );
}
