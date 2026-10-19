import { useRef } from 'react';
import Card from './Card.jsx';
import { useRowHeightCheck } from '../lib/layoutChecks.js';

// A section label (title left, item count right) followed by its grid of cards.
// The first 8 cards load their screenshots eagerly; the rest lazily.
export default function ReferenceSection({ section, items }) {
  const gridRef = useRef(null);
  useRowHeightCheck(gridRef, [items]);
  return (
    <section className="ref-section" aria-labelledby={`section-${section.id}`}>
      <div className="ref-section__label">
        <h2 id={`section-${section.id}`}>{section.title}</h2>
        <span className="ref-section__count num">{items.length}</span>
      </div>
      <div className="card-grid" ref={gridRef}>
        {items.map((item, i) => (
          <Card key={item.key} item={item} priority={i < 8} />
        ))}
      </div>
    </section>
  );
}
