// 16px line icons for the Bookmarks tab (filters, sort, tile actions).
const base = { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false' };
const icon = (children, extra = {}) =>
  function Icon(props) {
    return (
      <svg width={14} height={14} {...base} strokeWidth={1.4} {...extra} {...props}>
        {children}
      </svg>
    );
  };

export const FilterIcon = icon(<path d="M2 4.5h12M4.5 8h7M7 11.5h2" />);
export const ChevIcon = icon(<path d="M4 6l4 4 4-4" />);
export const CheckIcon16 = icon(<path d="M3.5 8.5l3 3 6-7" />, { strokeWidth: 1.6 });
export const XIcon16 = icon(<path d="M4 4l8 8M12 4l-8 8" />, { strokeWidth: 1.6 });
export const SaveIcon = icon(<path d="M4 2.5h8v11l-4-3-4 3z" />);
export const SavedIcon = icon(<path d="M4 2.5h8v11l-4-3-4 3z" fill="currentColor" />);
export const LinkIcon = icon(<path d="M6.5 9.5l3-3M7 4.5l1-1a2.8 2.8 0 014 4l-1 1M9 11.5l-1 1a2.8 2.8 0 01-4-4l1-1" />);
export const DownloadIcon = icon(<path d="M8 2.5v8M4.5 7L8 10.5 11.5 7M3 13.5h10" />);
export const OpenIcon = icon(<path d="M5 11l6-6M6 5h5v5" />);
export const ImgIcon = icon(
  <>
    <rect x="2" y="3" width="12" height="10" rx="2" />
    <path d="M2.5 11l3.5-3.5 3 3 1.5-1.5 3 3" />
    <circle cx="10.5" cy="6" r="1" />
  </>,
  { strokeWidth: 1.3 }
);
export function MoreIcon(props) {
  return (
    <svg width={14} height={14} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <circle cx="3.5" cy="8" r="1.2" />
      <circle cx="8" cy="8" r="1.2" />
      <circle cx="12.5" cy="8" r="1.2" />
    </svg>
  );
}
