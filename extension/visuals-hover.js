// The Trove button on images (Figma "5 · Visuals · add an image from anywhere", flow 5A).
//
// Hover an image of 200 px or more: a small black disc with the Trove mark shows in its top-right
// corner. Hover the disc: it opens to [Visuals · Inbox ▾][save]. The chip picks the section; save
// sends the picture to the worker (lib/visuals-worker.js), which shrinks it to a 480 px WebP and
// commits it to Trove. Then: Saved with Tags and Undo → Tags (chips, "Add tag…", Enter) →
// "3 tags added". A saved image shows a check disc; hovering it offers Edit and Remove.
// Option-click an image, or right-click → Add to Trove Visuals, saves straight to the Inbox.
//
// Everything is drawn in a closed shadow root so the page's styles can't reach it, and the pill
// is always black (the Trove pill rule). This runs as a classic content script; the shared
// helpers come from lib/visuals.js through a dynamic import.

(() => {
  if (window.__troveVisuals) return;
  window.__troveVisuals = true;

  const SAVED_KEY = 'trove:visuals-saved';
  const INSET = 12; // from the image's top and right edges to the 32 px pill
  const HOLD_MS = 3200; // how long a result stays after the pointer leaves
  let V = null; // lib/visuals.js
  const ready = import(chrome.runtime.getURL('lib/visuals.js')).then((m) => {
    V = m;
  });

  // ---- icons (exported from the Trove Figma file) -------------------------------------------
  const LOGO_PATHS =
    '<path d="M8.60366 11.5534C8.6145 10.4451 8.33352 9.54389 7.97611 9.54038C7.61869 9.53691 7.32015 10.4325 7.30934 11.5408C7.29849 12.649 7.57947 13.5503 7.93687 13.5538C8.29431 13.5573 8.59284 12.6617 8.60366 11.5534Z"/><path d="M6.5305 11.3017C7.13884 10.3753 7.38977 9.46521 7.091 9.26903C6.7922 9.07283 6.05684 9.66483 5.44853 10.5913C4.84018 11.5177 4.58924 12.4278 4.88803 12.624C5.18681 12.8202 5.92215 12.2282 6.5305 11.3017Z"/><path d="M4.92028 9.97266C5.93296 9.52224 6.6361 8.89234 6.49082 8.56574C6.34556 8.23915 5.40688 8.33957 4.39422 8.79001C3.38157 9.24045 2.67841 9.87035 2.82368 10.1969C2.96895 10.5235 3.90763 10.4231 4.92028 9.97266Z"/><path d="M6.36973 7.64973C6.42411 7.29644 5.58018 6.87338 4.48478 6.70478C3.38934 6.53617 2.45725 6.68589 2.40288 7.03916C2.3485 7.39244 3.19244 7.81548 4.28786 7.98409C5.38326 8.15271 6.31537 8.00298 6.36973 7.64973Z"/><path d="M6.76344 6.80825C7.00015 6.54044 6.51881 5.72832 5.68834 4.99437C4.85788 4.2604 3.99277 3.88253 3.75607 4.15036C3.51936 4.41819 4.0007 5.2303 4.83117 5.96426C5.66164 6.69822 6.52675 7.07608 6.76344 6.80825Z"/><path d="M7.54689 6.31637C7.89082 6.21905 7.92499 5.27563 7.62322 4.20919C7.32146 3.14274 6.798 2.35712 6.45407 2.45444C6.11014 2.55176 6.07597 3.49517 6.37773 4.56163C6.6795 5.62805 7.20295 6.4137 7.54689 6.31637Z"/><path d="M9.67404 4.59489C9.99679 3.53461 9.98123 2.5907 9.63928 2.48661C9.29733 2.38252 8.75849 3.15768 8.43573 4.21797C8.11301 5.27823 8.12856 6.22216 8.47051 6.32624C8.81246 6.43033 9.3513 5.65519 9.67404 4.59489Z"/><path d="M11.1924 6.02743C12.0371 5.30984 12.5342 4.5073 12.3028 4.2349C12.0713 3.9625 11.199 4.32341 10.3544 5.04097C9.50971 5.75856 9.01261 6.56111 9.24403 6.83351C9.47544 7.10591 10.3478 6.74502 11.1924 6.02743Z"/><path d="M11.6953 8.05497C12.7938 7.90799 13.6459 7.50167 13.5985 7.14737C13.5511 6.79311 12.6222 6.62506 11.5236 6.772C10.4251 6.91897 9.57298 7.32531 9.62038 7.67959C9.66779 8.03385 10.5967 8.20193 11.6953 8.05497Z"/><path d="M13.1119 10.298C13.2636 9.97438 12.573 9.33075 11.5695 8.86041C10.5659 8.39008 9.62936 8.27121 9.47767 8.59485C9.326 8.91852 10.0166 9.56216 11.0202 10.0325C12.0237 10.5028 12.9603 10.6217 13.1119 10.298Z"/><path d="M11.0014 12.6862C11.304 12.4959 11.071 11.5811 10.4811 10.6428C9.89115 9.70455 9.1676 9.0982 8.86501 9.28845C8.56243 9.4787 8.79537 10.3936 9.3853 11.3318C9.97525 12.2701 10.6988 12.8765 11.0014 12.6862Z"/>';
  const svg = (box, size, body, cls = '') => `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="${box}" aria-hidden="true">${body}</svg>`;
  const ICON = {
    logo: (size = 16) => svg('0 0 16 16', size, `<g fill="currentColor">${LOGO_PATHS}</g>`, 'logo'),
    check: (size = 16) => svg('0 0 14 14', size, '<path fill="currentColor" d="M12.1424 4.66137L5.84243 10.9614C5.78756 11.0164 5.72236 11.0601 5.65057 11.0899C5.57878 11.1197 5.50181 11.1351 5.42407 11.1351C5.34634 11.1351 5.26937 11.1197 5.19758 11.0899C5.12578 11.0601 5.06058 11.0164 5.00571 10.9614L2.24946 8.20512C2.19452 8.15018 2.15094 8.08496 2.12121 8.01317C2.09148 7.94139 2.07617 7.86446 2.07617 7.78676C2.07617 7.70906 2.09148 7.63213 2.12121 7.56034C2.15094 7.48856 2.19452 7.42334 2.24946 7.3684C2.3044 7.31346 2.36962 7.26988 2.44141 7.24015C2.51319 7.21041 2.59012 7.19511 2.66782 7.19511C2.74552 7.19511 2.82245 7.21041 2.89424 7.24015C2.96602 7.26988 3.03124 7.31346 3.08618 7.3684L5.42456 9.70678L11.3067 3.82563C11.4177 3.71468 11.5681 3.65234 11.7251 3.65234C11.882 3.65234 12.0325 3.71468 12.1434 3.82563C12.2544 3.93659 12.3167 4.08708 12.3167 4.24399C12.3167 4.40091 12.2544 4.5514 12.1434 4.66235L12.1424 4.66137Z"/>'),
    crop: () => svg('0 0 20 20', 16, '<path fill="currentColor" d="M18.1562 14.5C18.1562 14.7238 18.0674 14.9384 17.9091 15.0966C17.7509 15.2549 17.5363 15.3438 17.3125 15.3438H15.3438V17.3125C15.3438 17.5363 15.2549 17.7509 15.0966 17.9091C14.9384 18.0674 14.7238 18.1562 14.5 18.1562C14.2762 18.1562 14.0616 18.0674 13.9034 17.9091C13.7451 17.7509 13.6562 17.5363 13.6562 17.3125V15.3438H5.5C5.27622 15.3438 5.06161 15.2549 4.90338 15.0966C4.74514 14.9384 4.65625 14.7238 4.65625 14.5V6.34375H2.6875C2.46372 6.34375 2.24911 6.25486 2.09088 6.09662C1.93264 5.93839 1.84375 5.72378 1.84375 5.5C1.84375 5.27622 1.93264 5.06161 2.09088 4.90338C2.24911 4.74514 2.46372 4.65625 2.6875 4.65625H4.65625V2.6875C4.65625 2.46372 4.74514 2.24911 4.90338 2.09088C5.06161 1.93264 5.27622 1.84375 5.5 1.84375C5.72378 1.84375 5.93839 1.93264 6.09662 2.09088C6.25486 2.24911 6.34375 2.46372 6.34375 2.6875V13.6562H17.3125C17.5363 13.6562 17.7509 13.7451 17.9091 13.9034C18.0674 14.0616 18.1562 14.2762 18.1562 14.5ZM8.3125 6.34375H13.6562V11.6875C13.6562 11.9113 13.7451 12.1259 13.9034 12.2841C14.0616 12.4424 14.2762 12.5312 14.5 12.5312C14.7238 12.5312 14.9384 12.4424 15.0966 12.2841C15.2549 12.1259 15.3438 11.9113 15.3438 11.6875V5.5C15.3438 5.27622 15.2549 5.06161 15.0966 4.90338C14.9384 4.74514 14.7238 4.65625 14.5 4.65625H8.3125C8.08872 4.65625 7.87411 4.74514 7.71588 4.90338C7.55764 5.06161 7.46875 5.27622 7.46875 5.5C7.46875 5.72378 7.55764 5.93839 7.71588 6.09662C7.87411 6.25486 8.08872 6.34375 8.3125 6.34375Z"/>'),
    queued: () => svg('0 0 20 20', 16, '<path fill="currentColor" d="M10 2.40625C8.4981 2.40625 7.02993 2.85162 5.78114 3.68603C4.53236 4.52044 3.55905 5.70642 2.98429 7.094C2.40954 8.48157 2.25916 10.0084 2.55217 11.4815C2.84517 12.9545 3.56841 14.3076 4.63041 15.3696C5.69242 16.4316 7.04549 17.1548 8.51854 17.4478C9.99158 17.7408 11.5184 17.5905 12.906 17.0157C14.2936 16.441 15.4796 15.4676 16.314 14.2189C17.1484 12.9701 17.5938 11.5019 17.5938 10C17.5915 7.9867 16.7907 6.0565 15.3671 4.63287C13.9435 3.20925 12.0133 2.40848 10 2.40625ZM10 15.9062C8.83186 15.9062 7.68994 15.5599 6.71867 14.9109C5.74739 14.2619 4.99037 13.3394 4.54334 12.2602C4.09631 11.181 3.97935 9.99345 4.20724 8.84775C4.43513 7.70205 4.99765 6.64965 5.82365 5.82365C6.64966 4.99765 7.70205 4.43513 8.84775 4.20724C9.99345 3.97934 11.181 4.09631 12.2602 4.54334C13.3395 4.99037 14.2619 5.74739 14.9109 6.71866C15.5599 7.68994 15.9063 8.83185 15.9063 10C15.9046 11.5659 15.2818 13.0672 14.1745 14.1745C13.0672 15.2818 11.5659 15.9046 10 15.9062ZM14.7813 10C14.7813 10.2238 14.6924 10.4384 14.5341 10.5966C14.3759 10.7549 14.1613 10.8438 13.9375 10.8438H10C9.77623 10.8438 9.56162 10.7549 9.40338 10.5966C9.24515 10.4384 9.15625 10.2238 9.15625 10V6.0625C9.15625 5.83872 9.24515 5.62411 9.40338 5.46588C9.56162 5.30764 9.77623 5.21875 10 5.21875C10.2238 5.21875 10.4384 5.30764 10.5966 5.46588C10.7549 5.62411 10.8438 5.83872 10.8438 6.0625V9.15625H13.9375C14.1613 9.15625 14.3759 9.24514 14.5341 9.40338C14.6924 9.56161 14.7813 9.77622 14.7813 10Z"/>'),
    error: () => svg('0 0 20 20', 16, '<path fill="currentColor" d="M10 2.6875C8.55373 2.6875 7.13993 3.11637 5.9374 3.91988C4.73486 4.72339 3.7976 5.86544 3.24413 7.20163C2.69067 8.53781 2.54586 10.0081 2.82801 11.4266C3.11017 12.8451 3.80661 14.148 4.82928 15.1707C5.85196 16.1934 7.15492 16.8898 8.57341 17.172C9.99189 17.4541 11.4622 17.3093 12.7984 16.7559C14.1346 16.2024 15.2766 15.2651 16.0801 14.0626C16.8836 12.8601 17.3125 11.4463 17.3125 10C17.3105 8.06123 16.5394 6.20246 15.1685 4.83154C13.7975 3.46063 11.9388 2.68955 10 2.6875ZM12.648 11.852C12.7002 11.9043 12.7417 11.9663 12.77 12.0346C12.7983 12.1029 12.8128 12.1761 12.8128 12.25C12.8128 12.3239 12.7983 12.3971 12.77 12.4654C12.7417 12.5337 12.7002 12.5957 12.648 12.648C12.5957 12.7002 12.5337 12.7417 12.4654 12.77C12.3971 12.7983 12.3239 12.8128 12.25 12.8128C12.1761 12.8128 12.1029 12.7983 12.0346 12.77C11.9663 12.7417 11.9043 12.7002 11.852 12.648L10 10.7952L8.14797 12.648C8.09571 12.7002 8.03367 12.7417 7.96538 12.77C7.8971 12.7983 7.82391 12.8128 7.75 12.8128C7.67609 12.8128 7.60291 12.7983 7.53462 12.77C7.46634 12.7417 7.4043 12.7002 7.35203 12.648C7.29977 12.5957 7.25832 12.5337 7.23003 12.4654C7.20175 12.3971 7.18719 12.3239 7.18719 12.25C7.18719 12.1761 7.20175 12.1029 7.23003 12.0346C7.25832 11.9663 7.29977 11.9043 7.35203 11.852L9.20477 10L7.35203 8.14797C7.24649 8.04242 7.18719 7.89927 7.18719 7.75C7.18719 7.60073 7.24649 7.45758 7.35203 7.35203C7.45758 7.24648 7.60074 7.18719 7.75 7.18719C7.89927 7.18719 8.04242 7.24648 8.14797 7.35203L10 9.20477L11.852 7.35203C11.9043 7.29977 11.9663 7.25831 12.0346 7.23003C12.1029 7.20174 12.1761 7.18719 12.25 7.18719C12.3239 7.18719 12.3971 7.20174 12.4654 7.23003C12.5337 7.25831 12.5957 7.29977 12.648 7.35203C12.7002 7.40429 12.7417 7.46634 12.77 7.53462C12.7983 7.6029 12.8128 7.67609 12.8128 7.75C12.8128 7.82391 12.7983 7.8971 12.77 7.96538C12.7417 8.03366 12.7002 8.09571 12.648 8.14797L10.7952 10L12.648 11.852Z"/>'),
    image: () => svg('0 0 12 12', 12, '<path fill="currentColor" d="M6.75 4.5C6.75 4.35166 6.79399 4.20666 6.8764 4.08332C6.95881 3.95999 7.07594 3.86386 7.21299 3.80709C7.35003 3.75032 7.50083 3.73547 7.64632 3.76441C7.7918 3.79335 7.92544 3.86478 8.03033 3.96967C8.13522 4.07456 8.20665 4.2082 8.23559 4.35368C8.26453 4.49917 8.24968 4.64997 8.19291 4.78701C8.13614 4.92406 8.04001 5.04119 7.91668 5.1236C7.79334 5.20601 7.64834 5.25 7.5 5.25C7.30109 5.25 7.11032 5.17098 6.96967 5.03033C6.82902 4.88968 6.75 4.69891 6.75 4.5ZM11.0625 2.625V9.375C11.0625 9.62364 10.9637 9.8621 10.7879 10.0379C10.6121 10.2137 10.3736 10.3125 10.125 10.3125H1.875C1.62636 10.3125 1.3879 10.2137 1.21209 10.0379C1.03627 9.8621 0.9375 9.62364 0.9375 9.375V2.625C0.9375 2.37636 1.03627 2.1379 1.21209 1.96209C1.3879 1.78627 1.62636 1.6875 1.875 1.6875H10.125C10.3736 1.6875 10.6121 1.78627 10.7879 1.96209C10.9637 2.1379 11.0625 2.37636 11.0625 2.625ZM2.0625 2.8125V6.54938L3.64969 4.96219C3.82549 4.78643 4.06391 4.6877 4.3125 4.6877C4.56109 4.6877 4.79951 4.78643 4.97531 4.96219L6.90516 6.89062L7.71047 6.08578C7.88628 5.91003 8.12469 5.81129 8.37328 5.81129C8.62187 5.81129 8.86029 5.91003 9.03609 6.08578L9.9375 6.98859V2.8125H2.0625ZM2.0625 9.1875H7.60969L4.3125 5.89031L2.0625 8.14031V9.1875ZM9.9375 9.1875V8.57812L8.37328 7.01391L7.70062 7.6875L9.20062 9.1875H9.9375Z"/>'),
    caret: () => svg('0 0 12 12', 12, '<path fill="currentColor" d="M10.1479 4.89793L6.39795 8.64793C6.34569 8.70037 6.28359 8.74198 6.21522 8.77037C6.14685 8.79876 6.07354 8.81337 5.99951 8.81337C5.92548 8.81337 5.85217 8.79876 5.7838 8.77037C5.71543 8.74198 5.65333 8.70037 5.60107 8.64793L1.85107 4.89793C1.7454 4.79226 1.68604 4.64893 1.68604 4.49949C1.68604 4.35005 1.7454 4.20673 1.85107 4.10105C1.95675 3.99538 2.10007 3.93602 2.24951 3.93602C2.39895 3.93602 2.54228 3.99538 2.64795 4.10105L5.99998 7.45308L9.35201 4.10059C9.45768 3.99491 9.601 3.93555 9.75045 3.93555C9.89989 3.93555 10.0432 3.99491 10.1489 4.10059C10.2546 4.20626 10.3139 4.34958 10.3139 4.49902C10.3139 4.64847 10.2546 4.79179 10.1489 4.89746L10.1479 4.89793Z"/>'),
    tick: () => svg('0 0 12 12', 12, '<path fill="currentColor" d="M10.8979 3.77299L4.89795 9.77299C4.84569 9.82543 4.78359 9.86704 4.71522 9.89543C4.64685 9.92382 4.57354 9.93843 4.49951 9.93843C4.42548 9.93843 4.35217 9.92382 4.2838 9.89543C4.21543 9.86704 4.15333 9.82543 4.10107 9.77299L1.47607 7.14799C1.42375 7.09566 1.38224 7.03355 1.35393 6.96518C1.32561 6.89682 1.31104 6.82355 1.31104 6.74955C1.31104 6.67555 1.32561 6.60228 1.35393 6.53392C1.38224 6.46555 1.42375 6.40344 1.47607 6.35111C1.5284 6.29879 1.59051 6.25728 1.65888 6.22897C1.72724 6.20065 1.80051 6.18607 1.87451 6.18607C1.94851 6.18607 2.02178 6.20065 2.09014 6.22897C2.15851 6.25728 2.22062 6.29879 2.27295 6.35111L4.49998 8.57814L10.102 2.97705C10.2077 2.87138 10.351 2.81201 10.5004 2.81201C10.6499 2.81201 10.7932 2.87138 10.8989 2.97705C11.0046 3.08272 11.0639 3.22604 11.0639 3.37549C11.0639 3.52493 11.0046 3.66825 10.8989 3.77393L10.8979 3.77299Z"/>'),
    enter: () => svg('0 0 12 12', 10, '<path fill="currentColor" d="M9.5625 1.5V8.25C9.5625 8.39918 9.50324 8.54226 9.39775 8.64775C9.29226 8.75324 9.14919 8.8125 9 8.8125H3.60938L4.89938 10.102C4.9517 10.1544 4.99321 10.2165 5.02152 10.2848C5.04984 10.3532 5.06441 10.4265 5.06441 10.5005C5.06441 10.5745 5.04984 10.6477 5.02152 10.7161C4.99321 10.7845 4.9517 10.8466 4.89938 10.8989C4.84705 10.9512 4.78494 10.9927 4.71657 11.0211C4.64821 11.0494 4.57494 11.0639 4.50094 11.0639C4.42694 11.0639 4.35367 11.0494 4.28531 11.0211C4.21694 10.9927 4.15482 10.9512 4.1025 10.8989L1.8525 8.64891C1.80006 8.59665 1.75845 8.53455 1.73006 8.46618C1.70167 8.39781 1.68706 8.3245 1.68706 8.25047C1.68706 8.17644 1.70167 8.10313 1.73006 8.03476C1.75845 7.96639 1.80006 7.90429 1.8525 7.85203L4.1025 5.60203C4.15482 5.54971 4.21694 5.5082 4.28531 5.47989C4.35367 5.45157 4.42694 5.43699 4.50094 5.43699C4.57494 5.43699 4.64821 5.45157 4.71657 5.47989C4.78494 5.5082 4.84705 5.54971 4.89938 5.60203C4.9517 5.65436 4.99321 5.71647 5.02152 5.78484C5.04984 5.8532 5.06441 5.92647 5.06441 6.00047C5.06441 6.07447 5.04984 6.14774 5.02152 6.2161C4.99321 6.28447 4.9517 6.34658 4.89938 6.39891L3.60938 7.6875H8.4375V1.5C8.4375 1.35082 8.49676 1.20774 8.60225 1.10225C8.70774 0.996763 8.85082 0.9375 9 0.9375C9.14919 0.9375 9.29226 0.996763 9.39775 1.10225C9.50324 1.20774 9.5625 1.35082 9.5625 1.5Z"/>'),
    download: () => svg('6 5.125 12 12', 12, '<path fill="currentColor" d="M16.6875 12.25V15.25C16.6875 15.3992 16.6282 15.5423 16.5227 15.6477C16.4173 15.7532 16.2742 15.8125 16.125 15.8125H7.875C7.72582 15.8125 7.58274 15.7532 7.47725 15.6477C7.37176 15.5423 7.3125 15.3992 7.3125 15.25V12.25C7.3125 12.1008 7.37176 11.9577 7.47725 11.8523C7.58274 11.7468 7.72582 11.6875 7.875 11.6875C8.02418 11.6875 8.16726 11.7468 8.27275 11.8523C8.37824 11.9577 8.4375 12.1008 8.4375 12.25V14.6875H15.5625V12.25C15.5625 12.1008 15.6218 11.9577 15.7273 11.8523C15.8327 11.7468 15.9758 11.6875 16.125 11.6875C16.2742 11.6875 16.4173 11.7468 16.5227 11.8523C16.6282 11.9577 16.6875 12.1008 16.6875 12.25ZM11.602 12.648C11.6543 12.7004 11.7164 12.742 11.7848 12.7704C11.8531 12.7988 11.9264 12.8134 12.0005 12.8134C12.0745 12.8134 12.1478 12.7988 12.2162 12.7704C12.2846 12.742 12.3466 12.7004 12.3989 12.648L14.2739 10.773C14.3796 10.6673 14.4389 10.524 14.4389 10.3745C14.4389 10.2251 14.3796 10.0818 14.2739 9.97609C14.1682 9.87042 14.0249 9.81106 13.8755 9.81106C13.726 9.81106 13.5827 9.87042 13.477 9.97609L12.5625 10.8906V7C12.5625 6.85082 12.5032 6.70774 12.3977 6.60225C12.2923 6.49676 12.1492 6.4375 12 6.4375C11.8508 6.4375 11.7077 6.49676 11.6023 6.60225C11.4968 6.70774 11.4375 6.85082 11.4375 7V10.8906L10.523 9.97703C10.4706 9.92471 10.4085 9.8832 10.3402 9.85489C10.2718 9.82657 10.1985 9.81199 10.1245 9.81199C9.97509 9.81199 9.83177 9.87136 9.72609 9.97703C9.67377 10.0294 9.63226 10.0915 9.60395 10.1598C9.57563 10.2282 9.56106 10.3015 9.56106 10.3755C9.56106 10.5249 9.62042 10.6682 9.72609 10.7739L11.602 12.648Z"/>'),
    x: () => svg('0 0 8 8', 8, '<path d="M1.2 1.2l5.6 5.6M6.8 1.2L1.2 6.8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" fill="none"/>'),
  };

  // ---- styles -------------------------------------------------------------------------------
  const CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
.anchor { position: fixed; height: 32px; display: flex; align-items: center; justify-content: flex-end; pointer-events: none; z-index: 2147483647; opacity: 0; transition: opacity .16s ease; }
.anchor.on { opacity: 1; }
.anchor.grab { visibility: hidden; transition: none; }
.pill { position: relative; pointer-events: auto; display: flex; align-items: center; height: 32px; border-radius: 999px; overflow: hidden; white-space: nowrap;
  font: 500 12px/18px 'Trove Geist', 'Geist', system-ui, -apple-system, 'Segoe UI', sans-serif; color: #fff; letter-spacing: 0; cursor: default; user-select: none; -webkit-user-select: none;
  background: linear-gradient(180deg, #3a3a3a 0%, #171717 50%, #0a0a0a 100%);
  box-shadow: 0 .5px 1px rgba(0,0,0,.30), 0 1px 3px rgba(0,0,0,.12), inset 0 0 0 .5px rgba(0,0,0,.50), inset 0 1px 1px rgba(255,255,255,.16), inset 0 -1px 1.5px rgba(0,0,0,.40);
  transition: width .28s cubic-bezier(.2,.8,.2,1), height .28s cubic-bezier(.2,.8,.2,1); }
.pill.disc { height: 24px; width: 24px; cursor: pointer;
  background: radial-gradient(120% 80% at 50% 0%, rgba(255,255,255,.10), rgba(255,255,255,0) 60%), linear-gradient(180deg, #4a4a4a 0%, #1c1c1c 45%, #0a0a0a 100%);
  box-shadow: 0 .5px 1px rgba(0,0,0,.30), 0 1px 3px rgba(0,0,0,.12), inset 0 0 0 .5px rgba(0,0,0,.55), inset 0 1px 1px rgba(255,255,255,.28), inset 0 -1.5px 2px rgba(0,0,0,.45), 0 0 0 .75px rgba(255,255,255,.22); }
.pill.here { height: 22px; width: 22px; cursor: pointer; }
.row { display: flex; align-items: center; height: 100%; flex: none; }
.row.out { position: absolute; top: 0; right: 0; animation: out .14s ease forwards; pointer-events: none; }
.row.in { animation: in .2s ease; }
@keyframes in { from { opacity: 0; filter: blur(2px); } to { opacity: 1; filter: blur(0); } }
@keyframes out { from { opacity: 1; filter: blur(0); } to { opacity: 0; filter: blur(2px); } }
.ic { display: block; flex: none; }
.disc .row { width: 24px; justify-content: center; color: #f7f7f7; }
.disc .logo { filter: drop-shadow(0 .5px .25px rgba(255,255,255,.7)); }
.here .row { width: 22px; justify-content: center; }
.r-open { padding: 4px 5px 4px 10px; gap: 8px; }
.r-text { padding: 7px 12px 7px 10px; gap: 4px; }
.r-tags { padding: 4px 12px 4px 10px; gap: 8px; }
.chip { display: flex; align-items: center; gap: 5px; height: 24px; padding: 2px 6px 2px 8px; border-radius: 999px; border: 0; color: #fff; font: inherit; cursor: pointer;
  background: rgba(255,255,255,.12); box-shadow: inset 0 .5px 0 rgba(255,255,255,.10), inset 0 0 0 .5px rgba(255,255,255,.06); line-height: 16px; }
.save { width: 22px; height: 22px; border-radius: 999px; border: 0; padding: 0; display: grid; place-items: center; color: #0a0a0a; cursor: pointer;
  background: linear-gradient(180deg, #fff 0%, #e8e8e8 100%); box-shadow: 0 .5px 1px rgba(0,0,0,.30), inset 0 .5px 0 #fff; }
.pulse { animation: pulse 1.2s ease-in-out infinite; }
@keyframes pulse { 50% { opacity: .45; } }
.thumb { width: 14px; height: 18px; border-radius: 3px; background: #333 center / cover no-repeat; box-shadow: inset 0 0 0 .5px rgba(255,255,255,.16); flex: none; }
.label { max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
.actions { display: flex; align-items: center; gap: 8px; padding-left: 4px; }
.divider { width: 1px; height: 14px; background: #fff; opacity: .2; }
.act { border: 0; background: none; padding: 0; font: inherit; color: #fff; cursor: pointer; }
.act.muted { color: #8f8f8f; }
.act.red { color: #ff7878; }
.act.green { color: #41cb85; }
.act:focus-visible, .chip:focus-visible, .save:focus-visible { outline: 1px solid rgba(255,255,255,.6); outline-offset: 1px; }
.grey { color: #8f8f8f; }
.red-ic { color: #ff7878; }
.tags { display: flex; align-items: center; justify-content: flex-end; gap: 4px; overflow: hidden; max-width: 260px; }
.tags:empty { display: none; }
.tag { display: flex; align-items: center; gap: 4px; height: 21px; padding: 3px 6px 3px 8px; border-radius: 999px; background: rgba(255,255,255,.12); font-weight: 400; line-height: 15px; flex: none; }
.tag button { border: 0; background: none; padding: 0; color: rgba(255,255,255,.55); cursor: pointer; display: grid; place-items: center; }
.field { display: flex; align-items: center; gap: 5px; height: 24px; padding: 2px 3px 2px 8px; border-radius: 999px; background: rgba(255,255,255,.08);
  box-shadow: inset 0 .5px 0 rgba(255,255,255,.10), inset 0 0 0 .5px rgba(255,255,255,.06); flex: none; }
.field input { all: unset; width: 72px; font: 400 12px/18px 'Trove Geist', 'Geist', system-ui, sans-serif; color: #fff; caret-color: #fff; }
.field input::placeholder { color: rgba(255,255,255,.5); }
.key { width: 18px; height: 18px; border-radius: 999px; display: grid; place-items: center; background: rgba(255,255,255,.12); color: #fff; flex: none;
  box-shadow: inset 0 .5px 0 rgba(255,255,255,.10), inset 0 0 0 .5px rgba(255,255,255,.06); }
.menu { position: fixed; width: 200px; padding: 5px; border-radius: 10px; background: rgba(246,246,246,.96); pointer-events: auto; z-index: 2147483647;
  box-shadow: 0 0 0 .5px rgba(0,0,0,.08), 0 8px 24px rgba(0,0,0,.16), 0 1px 2px rgba(0,0,0,.06); backdrop-filter: blur(20px);
  font: 400 13px/18px 'Trove Geist', 'Geist', system-ui, sans-serif; color: #0a0a0a; animation: in .16s ease; max-height: 320px; overflow: auto; }
.menu .head { padding: 4px 0 2px 10px; font: 500 11px/16px 'Trove Geist', 'Geist', system-ui, sans-serif; color: #8f8f8f; }
.menu .item { display: flex; align-items: center; gap: 8px; width: 100%; height: 26px; padding: 4px 10px; border: 0; border-radius: 5px; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; }
.menu .item span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.menu .item:hover, .menu .item.on, .menu .item:focus-visible { background: #ebebeb; outline: none; }
.menu .new { display: flex; align-items: center; gap: 6px; height: 26px; padding: 0 4px 0 10px; border-radius: 5px; background: #fff; box-shadow: inset 0 0 0 1px #d4d4d4; }
.menu .new input { all: unset; flex: 1; font: inherit; color: #0a0a0a; }
.menu .new input::placeholder { color: #8f8f8f; }
.menu .new .key { background: #ebebeb; color: #0a0a0a; box-shadow: none; }
`;

  // ---- the host -----------------------------------------------------------------------------
  const host = document.createElement('trove-visuals');
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>${CSS}</style><div class="anchor"><div class="pill disc"></div></div>`;
  const anchor = root.querySelector('.anchor');
  const pill = root.querySelector('.pill');
  let menu = null;
  // Clicks and keys in the button stay out of the page's own handlers.
  for (const t of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick', 'keydown', 'keyup', 'keypress', 'input', 'contextmenu', 'wheel']) {
    host.addEventListener(t, (e) => e.stopPropagation());
  }
  const mount = () => {
    // On <html>, not <body>: a transform on the body would move a fixed-position button.
    if (!host.isConnected) document.documentElement.appendChild(host);
  };

  // Geist, loaded as bytes so the page's font rules can't block it.
  fetch(chrome.runtime.getURL('fonts/geist-latin.woff2'))
    .then((r) => r.arrayBuffer())
    .then((buf) => {
      const face = new FontFace('Trove Geist', buf, { weight: '400 500' });
      document.fonts.add(face);
      return face.load();
    })
    .catch(() => {});

  // ---- what is saved ------------------------------------------------------------------------
  let saved = {};
  chrome.storage.local.get({ [SAVED_KEY]: {} }).then((got) => {
    saved = got[SAVED_KEY] || {};
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[SAVED_KEY]) {
      saved = changes[SAVED_KEY].newValue || {};
      if (target && (view === 'disc' || view === 'here')) show(savedFor(target) ? 'here' : 'disc');
    }
  });

  // ---- images -------------------------------------------------------------------------------
  const srcOf = (img) => (V ? V.bestSrc({ currentSrc: img.currentSrc, src: img.src, srcset: img.getAttribute('srcset') || '' }) : img.currentSrc || img.src);
  const keyOf = (img) => (V ? V.imageKey(srcOf(img)) : srcOf(img));
  const savedFor = (img) => saved[keyOf(img)] || null;

  function bigImageAt(x, y) {
    let list;
    try {
      list = document.elementsFromPoint(x, y);
    } catch {
      return null;
    }
    for (const el of list) {
      if (el === host) return null;
      if (el.tagName !== 'IMG') continue;
      if (!(el.currentSrc || el.src)) continue;
      const r = el.getBoundingClientRect();
      // A small picture on top (a badge, an avatar) doesn't hide the big one under it.
      if (V && V.isBigEnough(r.width, r.height)) return el;
    }
    return null;
  }

  function infoFor(img) {
    const r = img.getBoundingClientRect();
    const link = img.closest('a[href]');
    const href = link && /^https?:/.test(link.href) && !/\.(jpe?g|png|gif|webp|avif|svg)(\?|#|$)/i.test(link.href) ? link.href : '';
    const fig = img.closest('figure')?.querySelector('figcaption')?.textContent || '';
    const alt = (img.alt || img.title || fig || document.title || '').replace(/\s+/g, ' ').trim();
    return {
      src: srcOf(img),
      key: keyOf(img),
      alt,
      url: href || location.href,
      host: location.hostname,
      rect: { x: r.left, y: r.top, w: r.width, h: r.height, vw: window.innerWidth },
      thumb: img.currentSrc || img.src,
    };
  }

  // ---- state --------------------------------------------------------------------------------
  let target = null; // the image the button belongs to
  let view = 'hidden';
  let section = { id: 'inbox', title: 'Inbox', newTitle: '' };
  let sections = null;
  let last = null; // the last save's answer: { id, key, section, tags, state, info }
  let tags = [];
  let hideTimer = 0;
  let holdTimer = 0;
  let overPill = false;
  const busy = () => ['open', 'menu', 'saving', 'tags'].includes(view) || (holdTimer && view !== 'disc' && view !== 'here');

  function place() {
    if (!target) return;
    if (!target.isConnected) {
      if (view === 'saving') return;
      hide(true);
      return;
    }
    const r = target.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const top = Math.max(4, r.top + INSET);
    const right = Math.max(4, vw - r.right + INSET);
    anchor.style.top = `${Math.round(top)}px`;
    anchor.style.right = `${Math.round(right)}px`;
    if (menu) placeMenu();
    if ((r.bottom < 0 || r.top > window.innerHeight) && !busy()) hide(true);
  }

  let raf = 0;
  function loop() {
    place();
    raf = target ? requestAnimationFrame(loop) : 0;
  }

  function attach(img) {
    if (target === img) return;
    target = img;
    mount();
    show(savedFor(img) ? 'here' : 'disc');
    anchor.classList.add('on');
    if (!raf) raf = requestAnimationFrame(loop);
  }

  function hide(now = false) {
    clearTimeout(hideTimer);
    const go = () => {
      closeMenu();
      anchor.classList.remove('on');
      target = null;
      view = 'hidden';
      clearTimeout(holdTimer);
      holdTimer = 0;
    };
    if (now) go();
    else hideTimer = setTimeout(go, 180);
  }

  // A result (Saved, tags added, an error) stays for a moment after the pointer leaves.
  function hold(ms = HOLD_MS) {
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      holdTimer = 0;
      if (overPill) return;
      if (target && pointerOnTarget()) show(savedFor(target) ? 'here' : 'disc');
      else hide();
    }, ms);
  }

  let pointer = { x: -1, y: -1 };
  const pointerOnTarget = () => target && bigImageAt(pointer.x, pointer.y) === target;

  // ---- drawing ------------------------------------------------------------------------------
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const label = () => `Visuals · ${esc(section.newTitle || section.title)}`;

  function rowFor(name, data = {}) {
    const savedLabel = `Visuals · ${esc(data.section || section.title)}`;
    switch (name) {
      case 'disc':
        return { cls: 'disc', html: `<div class="row">${ICON.logo(14)}</div>`, title: 'Save to Trove Visuals' };
      case 'here':
        return { cls: 'here', html: `<div class="row">${ICON.check(14)}</div>`, title: 'In Trove Visuals' };
      case 'open':
        return {
          html: `<div class="row r-open">${ICON.logo(16)}<button class="chip" data-act="menu" aria-haspopup="menu">${ICON.image()}<span class="label">${label()}</span>${ICON.caret()}</button><button class="save" data-act="save" title="Save (or Option-click the image)" aria-label="Save to Trove Visuals">${ICON.download()}</button></div>`,
        };
      case 'saving':
        return { html: `<div class="row r-text"><span class="pulse">${ICON.logo(16)}</span><span>Saving…</span></div>` };
      case 'saved':
      case 'screen':
        return {
          html: `<div class="row r-text">${name === 'screen' ? ICON.crop() : ICON.check()}<span class="thumb" style="background-image:url(&quot;${esc(data.thumb || '')}&quot;)"></span><span class="label">${savedLabel}</span><span class="actions"><span class="divider"></span><button class="act" data-act="tags">Tags</button><button class="act muted" data-act="undo">Undo</button></span></div>`,
          title: name === 'screen' ? 'The site blocks downloads, so Trove took the picture from the screen' : `${data.w}×${data.h} WebP · ${V?.sizeLabel(data.size) || ''}${data.was ? ` (was ${V?.sizeLabel(data.was)})` : ''}`,
        };
      case 'queued':
        return { html: `<div class="row r-text"><span class="grey">${ICON.queued()}</span><span>Saved</span></div>`, title: 'Offline: it goes to Trove when you are back online' };
      case 'tags':
        return {
          cls: 'tagging',
          html: `<div class="row r-tags">${ICON.check()}<span class="tags">${tags.map((t, i) => `<span class="tag">${esc(t)}<button data-act="untag" data-i="${i}" aria-label="Remove ${esc(t)}">${ICON.x()}</button></span>`).join('')}</span><label class="field"><input type="text" placeholder="Add tag…" maxlength="24" aria-label="Add tag" spellcheck="false" autocomplete="off"><span class="key">${ICON.enter()}</span></label></div>`,
        };
      case 'added':
        return { html: `<div class="row r-text">${ICON.check()}<span>${esc(data.text)}</span></div>` };
      case 'here-open':
        return { html: `<div class="row r-text">${ICON.check()}<span class="label">${savedLabel}</span><span class="actions"><span class="divider"></span><button class="act muted" data-act="edit">Edit</button><button class="act red" data-act="remove">Remove</button></span></div>` };
      case 'confirm':
        return { html: `<div class="row r-text">${ICON.check()}<span>Remove this save?</span><span class="actions"><span class="divider"></span><button class="act red" data-act="remove-yes">Remove</button><button class="act muted" data-act="cancel">Cancel</button></span></div>` };
      case 'removed':
        return { html: `<div class="row r-text">${ICON.logo(16)}<span>${esc(data.text || 'Removed from Trove')}</span>${data.undo ? '<span class="actions"><span class="divider"></span><button class="act muted" data-act="readd">Undo</button></span>' : ''}</div>` };
      case 'error':
        return {
          html: `<div class="row r-text"><span class="red-ic">${ICON.error()}</span><span class="label">${esc(data.text || "Couldn't save")}</span><span class="actions"><span class="divider"></span>${data.setup ? '<button class="act green" data-act="setup">Set up</button>' : '<button class="act green" data-act="retry">Retry</button>'}</span></div>`,
          title: data.detail || '',
        };
      default:
        return { html: '' };
    }
  }

  // Draw a state: the width eases from the old size to the new, the old content fades out with a
  // little blur while the new one fades in (soft, no bounce).
  function show(name, data = {}) {
    view = name;
    const next = rowFor(name, data);
    const from = pill.getBoundingClientRect().width;
    const old = pill.querySelector('.row:not(.out)');
    pill.className = `pill ${next.cls || ''}`.trim();
    pill.title = next.title || '';
    pill.style.width = '';
    const tmp = document.createElement('div');
    tmp.innerHTML = next.html;
    const row = tmp.firstElementChild;
    if (!row) return;
    pill.querySelectorAll('.row.out').forEach((n) => n.remove());
    if (old && anchor.classList.contains('on')) {
      old.classList.add('out');
      row.classList.add('in');
    } else old?.remove();
    pill.appendChild(row);
    const to = ['disc', 'here'].includes(name) ? (name === 'disc' ? 24 : 22) : row.getBoundingClientRect().width;
    if (old && from && Math.abs(from - to) > 0.5) {
      pill.style.width = `${from}px`;
      void pill.offsetWidth;
      pill.style.width = `${to}px`;
      setTimeout(() => old.remove(), 160);
    } else {
      pill.style.width = `${to}px`;
      old?.remove();
    }
    if (name === 'tags') {
      const input = row.querySelector('input');
      input.addEventListener('keydown', onTagKey);
      input.addEventListener('input', () => fitTagsWidth());
      // Typing tags is what Tags was pressed for, so the field gets the cursor.
      setTimeout(() => input.focus({ preventScroll: true }), 30);
    }
  }

  function fitTagsWidth() {
    const row = pill.querySelector('.row.r-tags:not(.out)');
    if (row) pill.style.width = `${row.getBoundingClientRect().width}px`;
  }

  // While Tags is open, a tag added or taken off changes only the chips: the field keeps the
  // cursor and the pill eases to its new width.
  function drawTags() {
    const box = pill.querySelector('.row.r-tags:not(.out) .tags');
    if (view !== 'tags' || !box) return show('tags');
    box.innerHTML = tags.map((t, i) => `<span class="tag">${esc(t)}<button data-act="untag" data-i="${i}" aria-label="Remove ${esc(t)}">${ICON.x()}</button></span>`).join('');
    const input = pill.querySelector('.row.r-tags:not(.out) input');
    input.value = '';
    input.focus({ preventScroll: true });
    fitTagsWidth();
  }

  // ---- the section menu -----------------------------------------------------------------------
  async function loadSections(fresh = false) {
    const res = await chrome.runtime.sendMessage({ type: 'visual-sections', fresh }).catch(() => null);
    if (res?.ok) sections = res.sections;
    return sections || [{ id: 'inbox', title: 'Inbox' }];
  }

  function placeMenu() {
    const chip = pill.querySelector('.chip');
    if (!chip || !menu) return;
    const r = chip.getBoundingClientRect();
    const left = Math.min(Math.max(8, r.left - 4), window.innerWidth - 208);
    let top = r.bottom + 10;
    const h = menu.offsetHeight || 170;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 10);
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
  }

  async function openMenu() {
    view = 'menu';
    const list = sections || [{ id: 'inbox', title: 'Inbox' }];
    drawMenu(list);
    if (!sections) drawMenu(await loadSections());
  }

  function drawMenu(list, typing = false) {
    if (view !== 'menu') return;
    if (!menu) {
      menu = document.createElement('div');
      menu.className = 'menu';
      menu.setAttribute('role', 'menu');
      root.appendChild(menu);
    }
    const current = section.newTitle ? '' : section.id;
    menu.innerHTML = `<div class="head">Section</div>${list
      .map((s) => `<button class="item ${s.id === current ? 'on' : ''}" role="menuitemradio" aria-checked="${s.id === current}" data-act="pick" data-id="${esc(s.id)}" data-title="${esc(s.title)}"><span>${esc(s.title)}</span>${s.id === current ? ICON.tick() : ''}</button>`)
      .join('')}${section.newTitle ? `<button class="item on" data-act="pick-new"><span>${esc(section.newTitle)}</span>${ICON.tick()}</button>` : ''}${
      typing
        ? '<label class="new"><input type="text" placeholder="Section name" maxlength="40" spellcheck="false" autocomplete="off"><span class="key">' + ICON.enter() + '</span></label>'
        : '<button class="item" data-act="new"><span>New…</span></button>'
    }`;
    placeMenu();
    if (typing) {
      const input = menu.querySelector('input');
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const title = input.value.replace(/\s+/g, ' ').trim();
          if (!title) return;
          const same = (sections || []).find((s) => s.title.toLowerCase() === title.toLowerCase());
          section = same ? { id: same.id, title: same.title, newTitle: '' } : { id: '', title, newTitle: title };
          closeMenu();
          show('open');
        } else if (e.key === 'Escape') {
          e.preventDefault();
          drawMenu(list);
        }
      });
      setTimeout(() => input.focus({ preventScroll: true }), 20);
    }
  }

  function closeMenu() {
    menu?.remove();
    menu = null;
    if (view === 'menu') view = 'open';
  }

  // ---- actions ------------------------------------------------------------------------------
  async function save(img, chosen = section, withTags = []) {
    if (!V) await ready;
    if (!img) return;
    const info = infoFor(img);
    target = img;
    closeMenu();
    show('saving');
    anchor.classList.add('on');
    clearTimeout(holdTimer);
    holdTimer = 0;
    const res = await chrome.runtime
      .sendMessage({ type: 'visual-save', ...info, sectionId: chosen.newTitle ? '' : chosen.id, newTitle: chosen.newTitle || '', tags: withTags })
      .catch((err) => ({ ok: false, message: err?.message || 'The extension was reloaded. Reload this page.' }));
    if (target !== img) return;
    if (!res?.ok) {
      last = { info, chosen };
      const setup = res?.kind === 'token';
      const noData = res?.code === 'NO_DATA';
      show('error', { text: setup ? 'GitHub token needed' : noData ? 'Visuals not on GitHub yet' : res?.kind === 'network' ? "Couldn't send" : "Couldn't save", setup, detail: res?.message || '' });
      hold(8000);
      return;
    }
    last = { ...res, key: info.key, info, chosen, tags: withTags };
    section = { id: 'inbox', title: 'Inbox', newTitle: '' };
    sections = null;
    show(res.state === 'queued' ? 'queued' : res.state === 'screen' ? 'screen' : 'saved', { ...res, thumb: info.thumb });
    hold();
  }

  async function commitTags() {
    if (!last) return;
    const res = await chrome.runtime.sendMessage({ type: 'visual-tags', id: last.id, key: last.key, tags }).catch(() => null);
    if (!res?.ok) {
      show('error', { text: "Tags didn't save", detail: res?.message || '' });
      hold(6000);
      return;
    }
    last.tags = res.tags;
    const n = res.tags.length;
    show('added', { text: n ? `${n} tag${n === 1 ? '' : 's'} added` : 'No tags' });
    hold(1800);
  }

  function onTagKey(e) {
    const input = e.currentTarget;
    if (e.key === 'Enter') {
      e.preventDefault();
      const t = input.value.trim();
      if (t) {
        tags = V.cleanTags([...tags, t]);
        drawTags();
      } else commitTags();
    } else if (e.key === 'Backspace' && !input.value && tags.length) {
      tags = tags.slice(0, -1);
      drawTags();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      // Leaving: whatever was typed is kept.
      const t = input.value.trim();
      if (t) tags = V.cleanTags([...tags, t]);
      commitTags();
    } else if (e.key === ',' || e.key === 'Tab') {
      const t = input.value.trim();
      if (t) {
        e.preventDefault();
        tags = V.cleanTags([...tags, t]);
        drawTags();
      }
    }
  }

  async function remove(readd = false) {
    if (!last && target) {
      const s = savedFor(target);
      if (s) last = { id: s.id, key: keyOf(target), section: s.section, tags: s.tags || [], info: infoFor(target), chosen: { id: s.sectionId, title: s.section, newTitle: '' } };
    }
    if (!last) return;
    show('saving');
    const res = await chrome.runtime.sendMessage({ type: 'visual-remove', id: last.id, key: last.key }).catch(() => null);
    if (!res?.ok) {
      show('error', { text: "Couldn't remove", detail: res?.message || '' });
      hold(6000);
      return;
    }
    show('removed', { text: readd ? 'Save undone' : 'Removed from Trove', undo: !readd });
    hold();
  }

  pill.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    const act = btn?.dataset.act;
    if (view === 'disc' && !act) return show('open');
    if (view === 'here' && !act) return show('here-open');
    switch (act) {
      case 'menu':
        if (view === 'menu') closeMenu();
        else openMenu();
        break;
      case 'save':
        save(target);
        break;
      case 'tags':
        tags = [...(last?.tags || [])];
        show('tags');
        break;
      case 'untag':
        tags.splice(Number(btn.dataset.i), 1);
        drawTags();
        break;
      case 'undo':
        remove(true);
        break;
      case 'edit': {
        const s = savedFor(target);
        last = { id: s?.id || '', key: keyOf(target), section: s?.section, tags: s?.tags || [], info: infoFor(target) };
        tags = [...(s?.tags || [])];
        show('tags');
        break;
      }
      case 'remove':
        show('confirm');
        break;
      case 'remove-yes':
        remove(false);
        break;
      case 'cancel':
        show('here-open');
        break;
      case 'readd':
        if (last?.chosen && target) save(target, last.chosen, last.tags || []);
        break;
      case 'retry':
        if (target) save(target, last?.chosen || section);
        break;
      case 'setup':
        chrome.runtime.sendMessage({ type: 'visual-options' }).catch(() => {});
        break;
      default:
    }
  });

  root.addEventListener('click', (e) => {
    const item = e.target.closest('.menu [data-act]');
    if (!item) return;
    if (item.dataset.act === 'pick') {
      section = { id: item.dataset.id, title: item.dataset.title, newTitle: '' };
      closeMenu();
      show('open');
    } else if (item.dataset.act === 'pick-new') {
      closeMenu();
      show('open');
    } else if (item.dataset.act === 'new') {
      drawMenu(sections || [{ id: 'inbox', title: 'Inbox' }], true);
    }
  });

  pill.addEventListener('mouseenter', () => {
    overPill = true;
    clearTimeout(hideTimer);
    if (view === 'disc') show('open');
    else if (view === 'here') show('here-open');
  });
  pill.addEventListener('mouseleave', () => {
    overPill = false;
    if (view === 'open' || view === 'here-open') {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        if (overPill || view === 'menu') return;
        if (target && pointerOnTarget()) show(savedFor(target) ? 'here' : 'disc');
        else hide();
      }, 260);
    }
  });

  // ---- the page -----------------------------------------------------------------------------
  let moveQueued = false;
  function onMove() {
    moveQueued = false;
    if (!V) return;
    if (overPill) return;
    const img = bigImageAt(pointer.x, pointer.y);
    if (img && img === target) {
      clearTimeout(hideTimer);
      return;
    }
    if (busy()) return;
    if (img) {
      clearTimeout(hideTimer);
      attach(img);
    } else if (target && view !== 'hidden') hide();
  }

  window.addEventListener(
    'mousemove',
    (e) => {
      pointer = { x: e.clientX, y: e.clientY };
      if (!moveQueued) {
        moveQueued = true;
        requestAnimationFrame(onMove);
      }
    },
    { passive: true, capture: true },
  );
  document.documentElement.addEventListener('mouseleave', () => {
    if (!busy() && !overPill) hide();
  });

  // Option-click (Alt-click) an image saves it straight to the Inbox.
  window.addEventListener(
    'click',
    (e) => {
      if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || !V) return;
      if (e.composedPath().includes(host)) return;
      const img = bigImageAt(e.clientX, e.clientY);
      if (!img) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      attach(img);
      save(img, { id: 'inbox', title: 'Inbox', newTitle: '' });
    },
    true,
  );

  // Right-click → Add to Trove Visuals: the worker says which picture; the pointer says where.
  let lastContext = null;
  window.addEventListener(
    'contextmenu',
    (e) => {
      lastContext = (V && bigImageAt(e.clientX, e.clientY)) || (e.target instanceof HTMLImageElement ? e.target : null);
    },
    true,
  );

  // Clicking elsewhere closes the menu, and leaves Tags (what was typed is kept).
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.composedPath().includes(host)) return;
      if (view === 'menu') {
        closeMenu();
        show('open');
      } else if (view === 'tags') {
        const t = pill.querySelector('.row:not(.out) input')?.value.trim();
        if (t) tags = V.cleanTags([...tags, t]);
        commitTags();
      }
    },
    true,
  );

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || view === 'hidden') return;
      if (view === 'menu') {
        closeMenu();
        show('open');
      } else if (view === 'open' || view === 'here-open' || view === 'confirm') show(view === 'open' ? 'disc' : 'here');
    },
    true,
  );

  window.addEventListener('online', () => chrome.runtime.sendMessage({ type: 'visual-online' }).catch(() => {}));

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg?.type === 'visual-hide') {
      // The worker is about to take the picture from the screen: no button in it.
      anchor.classList.add('grab');
      closeMenu();
      requestAnimationFrame(() => requestAnimationFrame(() => reply(true)));
      return true;
    }
    if (msg?.type === 'visual-show') {
      anchor.classList.remove('grab');
      return false;
    }
    if (msg?.type === 'visual-context') {
      ready.then(() => {
        const same = (img) => img && (img.currentSrc === msg.srcUrl || img.src === msg.srcUrl);
        const img = same(lastContext) ? lastContext : [...document.images].find(same) || lastContext;
        if (img) {
          attach(img);
          save(img, { id: 'inbox', title: 'Inbox', newTitle: '' });
        }
        reply(Boolean(img));
      });
      return true;
    }
    return false;
  });
})();
