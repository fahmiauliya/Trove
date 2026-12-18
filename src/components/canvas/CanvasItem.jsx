import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Card from '../Card.jsx';
import { LockIcon } from '../Icons.jsx';
import { labelColors, labelMetrics } from './labelColors.js';
import { SECTION_PAD, darken, sectionColors, sectionPath, tabTitle } from './sections.js';
import { RIBBON_BASE_W, RIBBON_FOLD, RIBBON_LIMITS, ribbonLayout, ribbonPath, ribbonStatus, ribbonWidth } from './ribbon.js';
import { TEXT_LINE, TEXT_PAD_X, TEXT_PAD_Y, textColors, textFontSize } from './text.js';

// One thing on the board: a label, a link card, an uploaded image or a picture from the data file.
// Positioning is done by the parent (world coordinates); this only draws it.
export default function CanvasItem({ item, selected, editing, imageUrl, dragging, visible = true, childCount = 0, flash = false, dimmed = false, ribbonEditing = false, geom = null, childSelected = false, dropGhost = null, tagMatch = null, tagStayIn = '', children = null, onPointerDown, onEditInput, onDoubleClick, onContextMenu, onMeasure, onEditCommit, onEditCancel, onOpen, onRibbonCommit, onRibbonCancel }) {
  const [tip, setTip] = useState(false);
  const ref = useRef(null);
  const editRef = useRef(null);

  // Labels size themselves to their text and link cards to their content;
  // report the real size back so selection and snapping use it.
  useLayoutEffect(() => {
    if (item.type === 'image' || item.type === 'section' || !ref.current) return;
    const w = ref.current.offsetWidth;
    const h = ref.current.offsetHeight;
    if (item.type === 'text') {
      if (Math.abs(w - (item.mw || 0)) > 0.5 || Math.abs(h - (item.mh || 0)) > 0.5) onMeasure(item.id, w, h);
      return;
    }
    if (Math.abs(w - item.w) > 0.5 || Math.abs(h - item.h) > 0.5) onMeasure(item.id, w, h);
  }, [item.type, item.text, item.w, item.h, item.mw, item.mh, item.id, item.fontSize, item.fixedW, item.size, item.fill, item.weight, item.align, onMeasure, editing]);

  // Focus and select the text when inline editing starts. The editable span
  // owns its text from here on, so re-renders never move the caret.
  useEffect(() => {
    if (!editing || !editRef.current) return;
    const el = editRef.current;
    el.textContent = item.type === 'section' ? item.title || '' : item.text;
    el.focus();
    if (item.type === 'text') el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const label = item.type === 'label' || item.type === 'text' ? item.text : item.type === 'link' ? item.name : item.type === 'section' ? `${item.title || 'Section'} section` : item.caption || 'Image';

  function onKeyDown(e) {
    if (editing) return;
    if (e.key === 'Enter' && item.url) {
      e.preventDefault();
      onOpen(item);
    }
  }

  const chip = item.type === 'label' ? labelColors(item.color) : null;
  const tx = item.type === 'text' ? textColors(item) : null;
  const metrics = item.type === 'label' ? labelMetrics(item.fontSize || 14) : null;
  const section = item.type === 'section' && geom ? { ...sectionColors(item.color), g: geom } : null;
  // Children sit inside their section's padded body; everything else uses world coordinates.
  const pos = item.parentId ? { x: SECTION_PAD + (item.cx || 0), y: SECTION_PAD + (item.cy || 0) } : { x: item.x, y: item.y };
  const style = section
    ? {
        transform: `translate(${section.g.x}px, ${section.g.y - section.g.tabH}px)`,
        width: section.g.w,
        height: section.g.tabH + section.g.h,
        zIndex: dragging ? 100000 : item.z,
      }
    : {
        transform: `translate(${pos.x}px, ${pos.y}px)`,
        width: item.type === 'label' ? (item.fixedW ? item.w : 'auto') : item.type === 'text' ? (typeof item.w === 'number' ? item.w : 'auto') : item.w,
        height: item.type === 'image' ? item.h : 'auto',
        zIndex: dragging ? 100000 : item.z,
      };
  if (tx) {
    Object.assign(style, {
      background: tx.bg,
      color: tx.text,
      borderColor: tx.border,
      fontSize: textFontSize(item),
      lineHeight: TEXT_LINE,
      fontWeight: item.weight || 500,
      textAlign: item.align || 'left',
      padding: item.fill === 'filled' ? `${TEXT_PAD_Y}px ${TEXT_PAD_X}px` : 0,
      borderWidth: item.fill === 'filled' ? 1 : 0,
      whiteSpace: typeof item.w === 'number' ? 'pre-wrap' : 'pre',
    });
  }
  Object.assign(style, {
    ...(chip
      ? {
          background: chip.bg,
          color: chip.text,
          borderColor: chip.border,
          fontSize: metrics.fontSize,
          lineHeight: metrics.lineHeight,
          padding: `${metrics.padY}px ${metrics.padX}px`,
          borderRadius: metrics.radius,
        }
      : {}),
  });

  return (
    <div
      ref={ref}
      className={`citem citem--${item.type}${selected ? ' is-selected' : ''}${item.locked ? ' is-locked' : ''}${editing ? ' is-editing' : ''}${dimmed ? ' is-dimmed' : ''}${flash ? ' is-flash' : ''}${childSelected ? ' has-child-selected' : ''}${dropGhost ? ' is-drop-target' : ''}${item.parentId ? ' is-child' : ''}${tagMatch ? ` is-tag-${tagMatch}` : ''}`}
      style={style}
      role="group"
      aria-label={label}
      tabIndex={0}
      data-item-id={item.id}
      onPointerDown={(e) => onPointerDown(e, item)}
      onDoubleClick={(e) => onDoubleClick(e, item)}
      onContextMenu={(e) => onContextMenu(e, item)}
      onKeyDown={onKeyDown}
    >
      {item.type === 'label' &&
        (editing ? (
          <span
            key="edit"
            ref={editRef}
            className="citem__label-edit"
            contentEditable
            suppressContentEditableWarning
            spellCheck="false"
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                e.preventDefault();
                onEditCommit(item, editRef.current.textContent.trim());
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onEditCancel();
              }
            }}
            onBlur={() => onEditCommit(item, editRef.current?.textContent.trim() ?? item.text)}
            onPointerDown={(e) => e.stopPropagation()}
          />
        ) : (
          <span key="text" className="citem__label">{item.text}</span>
        ))}

      {item.type === 'text' &&
        (editing ? (
          <span
            key="edit"
            ref={editRef}
            className="ctext__edit citem__label-edit"
            contentEditable
            suppressContentEditableWarning
            spellCheck="false"
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') {
                e.preventDefault();
                onEditCommit(item, editRef.current.textContent);
              } else if (e.key === 'Enter') {
                // Enter and Shift+Enter add a line; a click outside or Esc finishes.
                e.preventDefault();
                document.execCommand('insertText', false, '\n');
              }
            }}
            onBlur={() => onEditCommit(item, editRef.current?.textContent ?? item.text)}
            onPointerDown={(e) => e.stopPropagation()}
          />
        ) : (
          <span key="text" className="ctext__text">
            {item.text}
          </span>
        ))}

      {item.type === 'link' && <Card item={{ ...item, key: item.id }} interactive={false} showImage={visible} />}

      {item.type === 'image' && tagMatch === 'stay' && (
        <span className="tag-stay" aria-hidden="true">
          In {tagStayIn || 'a section'} · stays
        </span>
      )}
      {item.type === 'image' && (
        <>
          <span className="icard">
            {imageUrl && visible ? (
              <img className="citem__img" src={imageUrl} alt={item.alt || item.caption || ''} draggable={false} />
            ) : (
              <span className="citem__img citem__img--missing" style={{ aspectRatio: item.ratio || 1.6 }} />
            )}
          </span>
          {item.ribbon && <Ribbon item={item} editing={ribbonEditing} tip={tip} setTip={setTip} onCommit={onRibbonCommit} onCancel={onRibbonCancel} />}
        </>
      )}

      {section && (
        <>
          <svg
            className="section__svg"
            width={section.g.w}
            height={section.g.tabH + section.g.h}
            viewBox={`0 0 ${section.g.w} ${section.g.tabH + section.g.h}`}
            aria-hidden="true"
            data-tab
          >
            <path className="section__shape" d={sectionPath(section.g.w, section.g.h, section.g.tabH, section.g.tabX, section.g.tabW, section.g.curve, section.g.corner)} fill={section.bg} stroke={flash ? darken(section.bg) : 'rgba(0,0,0,0.06)'} strokeWidth={flash ? 2 : 1} />
            {/* hover / selected stroke along the same path (2px at any zoom) */}
            <path className="section__outline" d={sectionPath(section.g.w, section.g.h, section.g.tabH, section.g.tabX, section.g.tabW, section.g.curve, section.g.corner)} fill="none" vectorEffect="non-scaling-stroke" />
            {childCount === 0 && !item.collapsed && (
              <rect className="section__empty-outline" x={12} y={section.g.tabH + 12} width={section.g.w - 24} height={section.g.h - 24} rx={10} fill="none" stroke={section.text} strokeOpacity="0.2" strokeWidth="1.5" strokeDasharray="6 6" />
            )}
            {dropGhost && !item.collapsed && (
              <>
                <rect x={12} y={section.g.tabH + 12} width={section.g.w - 24} height={section.g.h - 24} rx={10} fill="none" stroke={darken(section.bg)} strokeWidth="2" strokeDasharray="8 6" />
                <rect x={SECTION_PAD + dropGhost.cx} y={section.g.tabH + SECTION_PAD + dropGhost.cy} width={dropGhost.w} height={dropGhost.h} rx={16} fill="rgba(0,0,0,0.12)" />
              </>
            )}
          </svg>
          <span
            className="section__title"
            style={{ top: 0, left: section.g.tabX, height: section.g.tabH, width: section.g.tabW, fontSize: section.g.fs, color: section.text }}
            data-tab
          >
            {editing ? (
              <span
                key="edit"
                ref={editRef}
                className="section__edit citem__label-edit"
                contentEditable
                suppressContentEditableWarning
                spellCheck="false"
                data-placeholder="Type a tag…"
                onInput={() => onEditInput?.(item, editRef.current?.textContent ?? '')}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    onEditCommit(item, editRef.current.textContent.trim());
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    onEditCancel();
                  }
                }}
                onBlur={() => onEditCommit(item, editRef.current?.textContent.trim() ?? item.title)}
                onPointerDown={(e) => e.stopPropagation()}
              />
            ) : (
              <span key="text" className="section__text" data-tab-text>
                {tabTitle(item)}
                <span className="section__count num">{childCount}</span>
              </span>
            )}
          </span>
          <div className="section__body" style={{ top: section.g.tabH, width: section.g.w, height: section.g.h, overflow: item.collapsed ? 'hidden' : 'visible' }}>
            {childCount === 0 && !item.collapsed && (
              <span className="section__hint" style={{ color: section.text }}>
                Drop images or cards here
              </span>
            )}
            {children}
          </div>
        </>
      )}

      {item.locked && (
        <span className="citem__lock" aria-hidden="true">
          <LockIcon width={12} height={12} />
        </span>
      )}
    </div>
  );
}


// The metal bookmark ribbon over an image's top edge. One SVG path, scaled with
// the image (width = clamp(48, image width × 0.22, 96)).
function Ribbon({ item, editing, tip, setTip, onCommit, onCancel }) {
  const r = item.ribbon;
  const status = ribbonStatus(r.status);
  const lines = r.lines && r.lines.length ? r.lines : ['New'];
  const width = ribbonWidth(item.w);
  const scale = width / RIBBON_BASE_W;
  const layout = ribbonLayout(lines);
  const height = layout.height * scale;
  const uid = `rb-${item.id.replace(/[^a-z0-9]/gi, '')}`;
  const sideStyle = r.side === 'left' ? { left: 24 * scale } : { right: 24 * scale };
  const path = ribbonPath(layout.height);
  const inputs = useRef([]);

  // Inline editor: three stacked inputs in the ribbon shape.
  useEffect(() => {
    if (!editing) return undefined;
    const first = inputs.current[0];
    first?.focus();
    first?.select();
    const onDown = (e) => {
      if (!e.target.closest?.(`[data-ribbon-edit="${item.id}"]`)) onCommit(item, inputs.current.map((i) => i?.value ?? ''));
    };
    const t = setTimeout(() => document.addEventListener('pointerdown', onDown, true), 0);
    return () => {
      clearTimeout(t);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, [editing, item, onCommit]);

  return (
    <span className="ribbon" style={{ width, height, top: -RIBBON_FOLD * scale, ...sideStyle }} data-ribbon onMouseEnter={() => setTip(true)} onMouseLeave={() => setTip(false)} title={undefined}>
      <svg className="ribbon__svg" width={width} height={height} viewBox={`0 0 ${RIBBON_BASE_W} ${layout.height}`} aria-label={`${status.name} ribbon: ${lines.join(' ')}`} role="img">
        <defs>
          <linearGradient id={`${uid}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={status.light} />
            <stop offset="1" stopColor={status.dark} />
          </linearGradient>
          <linearGradient id={`${uid}-shine`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0.6" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${uid}-fold`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity="0.12" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </linearGradient>
          <clipPath id={`${uid}-clip`}>
            <path d={path} />
          </clipPath>
        </defs>
        <path d={path} fill={`url(#${uid}-fill)`} />
        <g clipPath={`url(#${uid}-clip)`}>
          <rect x="0" y="0" width={RIBBON_BASE_W / 3} height={layout.height} fill={`url(#${uid}-shine)`} />
          <rect x="0" y="0" width={RIBBON_BASE_W} height={RIBBON_FOLD} fill={`url(#${uid}-fold)`} />
          <path d={path} fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2" />
        </g>
        <path d={path} fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth="1" />
        {!editing && (
          <g fill={status.text} fontFamily="Geist, system-ui, sans-serif" fontWeight="500" textAnchor="middle">
            <text x={RIBBON_BASE_W / 2} y={layout.line1Y} fontSize="20" letterSpacing="-0.2">
              {lines[0]}
            </text>
            {lines.length > 1 && <line x1={RIBBON_BASE_W * 0.15} x2={RIBBON_BASE_W * 0.85} y1={layout.dividerY} y2={layout.dividerY} stroke="currentColor" strokeOpacity="0.3" style={{ color: status.text }} />}
            {lines.slice(1).map((l, i) => (
              <text key={i} x={RIBBON_BASE_W / 2} y={layout.lineYs[i]} fontSize="12">
                {l}
              </text>
            ))}
          </g>
        )}
      </svg>
      {editing && (
        <span className="ribbon__edit" data-ribbon-edit={item.id} style={{ paddingTop: (RIBBON_FOLD + 4) * scale, color: status.text }} onPointerDown={(e) => e.stopPropagation()}>
          {[0, 1, 2].map((i) => (
            <input
              key={i}
              ref={(el) => (inputs.current[i] = el)}
              className={`ribbon__input${i === 0 ? ' ribbon__input--big' : ''}`}
              style={{ fontSize: (i === 0 ? 20 : 12) * scale, height: (i === 0 ? 24 : 15.6) * scale, marginTop: i === 1 ? 13 * scale : 0 }}
              defaultValue={lines[i] || ''}
              maxLength={RIBBON_LIMITS[i]}
              placeholder={i === 0 ? 'Ref' : ''}
              aria-label={`Ribbon line ${i + 1} (max ${RIBBON_LIMITS[i]} characters)`}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onCommit(item, inputs.current.map((x) => x?.value ?? ''));
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  onCancel();
                }
              }}
            />
          ))}
        </span>
      )}
      {tip && !editing && <span className="ribbon__tip floating">{status.name}</span>}
    </span>
  );
}
