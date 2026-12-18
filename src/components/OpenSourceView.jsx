import { useMemo, useState } from 'react';
import { SideList, SideMenu } from './SideList.jsx';
import { ArrowUpRightIcon } from './Icons.jsx';
import { githubRepo } from '../lib/references.js';
import { addRecent } from '../lib/search.js';
import { linkEntries, useCardMenu, useLongPress } from './CardMenu.jsx';

// Phosphor "github-logo" (Regular), the same glyph as the Figma Icon set.
function GitHubLogo() {
  return (
    <svg className="os-item__src-icon" viewBox="0 0 256 256" width="12" height="12" fill="currentColor" aria-hidden="true">
      <path d="M208.31,75.68A59.78,59.78,0,0,0,202.93,28,8,8,0,0,0,196,24a59.75,59.75,0,0,0-48,24H124A59.75,59.75,0,0,0,76,24a8,8,0,0,0-6.93,4,59.78,59.78,0,0,0-5.38,47.68A58.14,58.14,0,0,0,56,104v8a56.06,56.06,0,0,0,48.44,55.47A39.8,39.8,0,0,0,96,192v8H72a24,24,0,0,1-24-24A40,40,0,0,0,8,136a8,8,0,0,0,0,16,24,24,0,0,1,24,24,40,40,0,0,0,40,40H96v16a8,8,0,0,0,16,0V192a24,24,0,0,1,48,0v40a8,8,0,0,0,16,0V192a39.8,39.8,0,0,0-8.44-24.53A56.06,56.06,0,0,0,216,112v-8A58.14,58.14,0,0,0,208.31,75.68ZM200,112a40,40,0,0,1-40,40H112a40,40,0,0,1-40-40v-8a41.74,41.74,0,0,1,6.9-22.48A8,8,0,0,0,80,73.83a43.81,43.81,0,0,1,.79-33.58,43.88,43.88,0,0,1,32.32,20.06A8,8,0,0,0,119.82,64h32.35a8,8,0,0,0,6.74-3.69,43.87,43.87,0,0,1,32.32-20.06A43.81,43.81,0,0,1,192,73.83a8.09,8.09,0,0,0,1,7.65A41.72,41.72,0,0,1,200,104Z" />
    </svg>
  );
}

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
        <span className="os-item__src">{isGitHub(item) ? (<><GitHubLogo />GitHub</>) : item.domain}</span>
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
