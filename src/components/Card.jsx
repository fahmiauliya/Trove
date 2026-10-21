import { createContext, useContext } from 'react';
import PreviewImage from './PreviewImage.jsx';
import { isNew, tagSlug } from '../lib/references.js';
import { addRecent } from '../lib/search.js';
import { useLongPress } from './CardMenu.jsx';

// The active tag filter, shared with every card on the list pages.
// { tag: 'gallery' | null, setTag(slug | null) }
export const TagFilterContext = createContext({ tag: null, setTag: () => {} });

// One reference as a gray tile: tag chips on top, the screenshot in the
// middle, and the name plus one line (the description, or `meta` such as
// "in Galleries") at the bottom. Every part keeps a fixed height, so all
// cards in a grid are the same size: a 24px tag row (kept even without tags),
// an image area holding the 16:10 screenshot (centred when the area is taller,
// as in grids that also hold folders), a one-line name and, when there is
// one, one line of description. Without it the name sits at the bottom and
// the image area takes the room.
// Stretched-link pattern: the name is the link and covers the whole card;
// the tag buttons sit above it. On the canvas (`interactive={false}`) the
// tags are plain text and the card has no link overlay. `onMenu(e)` opens a
// menu on right-click or a long press.
export default function Card({ item, interactive = true, showImage = true, priority = false, meta = null, onMenu = null }) {
  const tags = (item.tags || []).slice(0, 3);
  const filter = useContext(TagFilterContext);
  const fresh = isNew(item.added);
  const showTags = interactive || tags.length > 0 || fresh;
  const line = meta ?? item.description ?? '';
  const press = useLongPress((e) => onMenu && onMenu(e));

  return (
    <article className={`card${interactive ? '' : ' card--static'}`} data-key={interactive ? item.key : undefined} {...(onMenu ? press : {})} onContextMenu={onMenu ? (e) => onMenu(e) : undefined}>
      {showTags && (
        <div className="card__tags">
          {tags.map((tag) => {
            const slug = tagSlug(tag);
            const active = filter.tag === slug;
            return interactive ? (
              <button
                key={tag}
                type="button"
                className={`card__tag${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => filter.setTag(active ? null : slug)}
                title={active ? 'Clear filter' : `Show only "${tag}"`}
              >
                {tag}
              </button>
            ) : (
              <span key={tag} className={`card__tag${active ? ' is-active' : ''}`}>
                {tag}
              </span>
            );
          })}
          {fresh && <span className="card__new">New</span>}
        </div>
      )}
      <span className="card__frame">
        <span className="card__shot">
          <span className="card__clip">{showImage && <PreviewImage item={item} className="card__img" priority={priority} lazy={!priority} iconSize={24} />}</span>
        </span>
      </span>
      <div className="card__text">
        {interactive ? (
          <a className="card__name" href={item.url} target="_blank" rel="noopener noreferrer" onClick={() => addRecent(`item:${item.key}`)}>
            {item.name}
          </a>
        ) : (
          <span className="card__name">{item.name}</span>
        )}
        {line && <span className={`card__desc${meta ? ' card__desc--meta' : ''}`}>{line}</span>}
      </div>
    </article>
  );
}
