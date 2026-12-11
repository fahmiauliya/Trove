// Icons for the Bookmarks v2 home, drawn from the Figma file's own icon layers
// (Icon/Lock, Icon/Close, Icon/Chevron down, the Filters lines, the arrows). They
// stroke in currentColor so the CSS sets their grey.

const base = (size, rest) => ({ width: size, height: size, viewBox: `0 0 ${size} ${size}`, fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false', ...rest });

export const V2SearchIcon = (p) => (
  <svg {...base(16, p)} strokeWidth="1.3125">
    <path d="M12 7.33333C12 9.91066 9.91066 12 7.33333 12C4.756 12 2.66667 9.91066 2.66667 7.33333C2.66667 4.756 4.756 2.66667 7.33333 2.66667C9.91066 2.66667 12 4.756 12 7.33333Z" />
    <path d="M13.3333 13.3333L11 11" />
  </svg>
);

export const V2LockIcon = (p) => (
  <svg {...base(13, p)} strokeWidth="0.947917">
    <path d="M3.79167 5.95833H9.20833C9.80664 5.95833 10.2917 6.44336 10.2917 7.04167V10.2917C10.2917 10.89 9.80664 11.375 9.20833 11.375H3.79167C3.19336 11.375 2.70833 10.89 2.70833 10.2917V7.04167C2.70833 6.44336 3.19336 5.95833 3.79167 5.95833Z" />
    <path d="M4.33333 5.95833V3.79167C4.33333 3.21703 4.56161 2.66593 4.96793 2.2596C5.37426 1.85327 5.92536 1.625 6.5 1.625C7.07464 1.625 7.62574 1.85327 8.03206 2.2596C8.43839 2.66593 8.66667 3.21703 8.66667 3.79167V5.95833" />
  </svg>
);

export const V2CloseIcon = (p) => (
  <svg {...base(16, p)} strokeWidth="1.5">
    <path d="M4 4L12 12M12 4L4 12" />
  </svg>
);

export const V2ChevronDown = (p) => (
  <svg {...base(14, p)} strokeWidth="1.225">
    <path d="M3.5 5.25L7 8.75L10.5 5.25" />
  </svg>
);

export const V2ChevronLeft = (p) => (
  <svg {...base(14, p)} strokeWidth="1.5">
    <path d="M8.75 3.5L5.25 7L8.75 10.5" />
  </svg>
);

export const V2ChevronRight = (p) => (
  <svg {...base(14, p)} strokeWidth="1.5">
    <path d="M5.25 3.5L8.75 7L5.25 10.5" />
  </svg>
);

export const V2FilterIcon = (p) => (
  <svg {...base(14, p)} strokeWidth="1.225">
    <path d="M1.75 3.9375H12.25M3.9375 7H10.0625M6.125 10.0625H7.875" />
  </svg>
);

// "Visit site" on a card: an arrow up and to the right.
export const V2ArrowUpRight = (p) => (
  <svg {...base(14, p)} strokeWidth="1.16667">
    <path d="M4.08333 9.91667L9.91667 4.08333" />
    <path d="M4.66667 4.08333H9.91667V9.33333" />
  </svg>
);

// "Buy me a coffee": opens in a new tab.
export const V2ExternalIcon = (p) => (
  <svg {...base(14, p)} strokeWidth="1.5">
    <path d="M5.25 3.0625H3.0625V10.9375H10.9375V8.75M11.375 6.125V2.625H7.875M11.375 2.625L6.5625 7.4375" />
  </svg>
);
