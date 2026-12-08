// The folder artwork, restored from the Figma-based version (Portfolio 2026,
// node 559:21238): a gradient back panel with a slanted tab and two slots, a
// white sheet peeking out, and a translucent front panel cut to the folder's
// front shape, with a soft shadow. Every inner length is in container units
// of the artwork's width (1 design unit = 0.3945cqw). The art box has the
// drawing's own proportions (253.5 × 201.64, the tab's top to the panel's
// bottom) and is exactly as wide as a link card's screenshot; it never stretches.
const FRONT_MASK = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 253.5 174.217' preserveAspectRatio='none'><path d='M0 0H73.26L74.16 .045 75.05 .18 75.92 .405 76.77 .713 77.58 1.11 78.35 1.583 104.167 19.324 104.94 19.797 105.75 20.194 106.6 20.502 107.47 20.727 108.36 20.862 109.26 20.907H243L245.715 21.267 248.25 22.317 250.425 23.982 252.09 26.157 253.14 28.692 253.5 31.407V174.217H0Z' fill='black'/></svg>\")";

export function FolderArt({ folder, className = '' }) {
  return (
    <span className={`folder__body ${className}`.trim()} aria-hidden="true">
      {/* Back panel + tab as one shape (253.5 × 233.22 design units). */}
      <svg className="folder__back" viewBox="0 9.43 253.5 201.64" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id={`folder-back-${folder.id}`} gradientUnits="userSpaceOnUse" x1="0" y1="23.32" x2="0" y2="211.07">
            <stop offset="0" stopColor="#c6c6c6" />
            <stop offset="0.05" stopColor="#c6c6c6" />
            <stop offset="0.14" stopColor="#a0a0a0" />
            <stop offset="1" stopColor="#979797" />
          </linearGradient>
        </defs>
        <path d="M0 33.82A10.5 10.5 0 0 1 10.5 23.32H149L163 11.7Q165.8 9.43 169 9.43H243A10.5 10.5 0 0 1 253.5 19.93V200.57A10.5 10.5 0 0 1 243 211.07H10.5A10.5 10.5 0 0 1 0 200.57Z" fill={`url(#folder-back-${folder.id})`} />
        <rect x="199.74" y="14.97" width="27.74" height="3.69" rx="1.5" fill="#a3a3a3" />
        <rect x="234.17" y="14.97" width="13.39" height="3.69" rx="1.5" fill="#a3a3a3" />
      </svg>
      <span className="folder__paper" />
      <span className="folder__front" style={{ WebkitMaskImage: FRONT_MASK, maskImage: FRONT_MASK }} />
    </span>
  );
}
