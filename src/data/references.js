// ============================================================
// ALL CONTENT LIVES HERE. Edit this file to change the site.
//
// How to add a reference (one site):
//   Find the right tab and section below and add a line like:
//     { name: 'Site name', url: 'https://example.com', description: 'One short line.', tags: ['Tag', 'Tag'] },
//   `tags` is optional: 2 or 3 short words shown as chips at the top of the card.
//   Clicking a chip filters the tab by that tag.
//   `added: 'YYYY-MM-DD'` is optional: items added in the last 14 days show a "New" chip.
//   Then run `npm run previews` once so the card image gets captured.
//
// A Visuals section can also carry pictures, shown on the board as image cards (src/data/visuals.json):
//   images: [{ id: 'dot-hands', src: '/visuals/dot-hands.webp', w: 735, h: 700, alt: 'What it shows', url: 'https://…', tags: ['Dark'] }]
//   `url` is optional: the source (a Pinterest pin, say), opened by double-click, Enter or the menu's Open link.
//   `tags` is optional: words a section made from a tag matches.
//   Put the file in public/visuals/ (WebP, up to 1200px wide); `id` must be unique and stable.
//   The extension's hover button saves pictures 480px on the longest side into the Inbox section.
//
// How to add a section:
//   Inside a tab's `sections` list, add:
//     { id: 'my-section', title: 'My section', description: 'One line.', items: [ ... ] },
//   A section pill, number and count appear automatically.
//
// How to use your own preview image instead of the automatic one:
//   Either drop a 16:10 image in public/previews/ with the same file name the
//   script would use (e.g. awwwards-com.webp), or add `image` to the item:
//     { name: 'Awwwards', url: 'https://www.awwwards.com', description: '...', image: '/previews/my-image.jpg' },
//   Open Source projects use a screenshot of their site or demo (the GitHub page only when there is
//   none): 960 × 600 WebP in public/open-source/, set as `image`.
//
// The Bookmarks tab is a tree instead of sections (it works like Chrome bookmarks).
// It lives in src/data/bookmarks.json (same shape, in JSON):
//   Folder:   { type: 'folder', id: 'awards', name: 'Awards', children: [ ...folders and bookmarks... ] }
//   Bookmark: { type: 'bookmark', id: 'awwwards', name: 'Awwwards', url: 'https://…', tags: ['Tag'], thumbnail: '/previews/my.jpg' }
//   Folders nest at any depth. `thumbnail` is optional (same as `image` above); `added` works here too.
//   Ids are used in the URL (#bookmarks/galleries/awards), so keep them short, lowercase and unique inside their folder.
//
// Components items can carry a brand and a creator (shown on the card):
//   logo: '/logos/orbkit.png'                       a square mark (96px PNG in public/logos/); without it the site's favicon is used
//   creator: { name: 'Shawn', url: 'https://x.com/zzzzshawn', avatar: '/creators/zzzzshawn.webp' }
//   Without a creator only the library chip shows.
//   media: one component captured from the site (npm run component -- --url … --out slug prints this line):
//     media: { video: '/components/orbkit.mp4', poster: '/components/orbkit.webp', w: 800, h: 800, bg: '#000000' }
//     media: { image: '/components/my-still.webp', w: 800, h: 600, bg: '#ffffff' }
//   w/h set the tile's proportions, bg shows behind it while it loads. Without media the 16:10 screenshot is used.
//   `blend: true` on media captured on plain white lets the card's grey show through the white (multiply).
//   `anchor: 'top'` on a screenshot that fills its frame keeps it at the top of a wide tile (the chips go below it).
//   `site: 'MetalForge'` names where it comes from; the left chip shows it when there is no creator.
//
// How to add a social link (footer icons):
//   Add to `socials` below. Allowed ids: x | linkedin | instagram | threads | website
//   The footer hides them until SHOW_SOCIALS (below) is true.
//
// Donate window: DONATE_URL (below) is the Buy me a coffee link. While it is empty the
//   button shows but is disabled.
// ============================================================

import bookmarks from './bookmarks.json' with { type: 'json' };
import components from './components.json' with { type: 'json' };
import openSource from './open-source.json' with { type: 'json' };
import visuals from './visuals.json' with { type: 'json' };

export const tabs = [
  {
    id: 'bookmarks',
    label: 'Bookmarks',
    // The tree lives in bookmarks.json (the Trove bookmark extension commits to it).
    // A folder can hold folders and bookmarks at any depth, like Chrome bookmarks.
    children: bookmarks,
  },
  {
    id: 'components',
    label: 'Components',
    // Lives in components.json (the Trove Mac app saves, edits and deletes here).
    sections: components,
  },
  {
    id: 'open-source',
    label: 'Open Source',
    // Lives in open-source.json (the Trove Mac app saves, edits and deletes here).
    sections: openSource,
  },
  {
    id: 'visuals',
    label: 'Visuals',
    // Locked: the tab shows greyed with a lock and "Coming soon", and #visuals shows a
    // Coming soon page. The board and its data stay here; remove this line to open it again.
    locked: false,
    // The board's sections. Each holds pictures (files in public/visuals/, `url` = the source pin);
    // `items` can hold links too. The starting layout is src/data/visuals-board.json.
    // Lives in visuals.json (the Trove extension and Mac app save here; new pictures land in Inbox).
    sections: visuals,
  },
];

// Footer social icons. Allowed ids: x | linkedin | instagram | threads | website
// Hidden for now (the links come later): set SHOW_SOCIALS to true to show them.
export const SHOW_SOCIALS = false;
export const socials = [
  { id: 'x', label: 'X', url: 'https://x.com/fahmiauliyaa' },
  { id: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/in/fahmiauliya' },
  { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/mickwaz' },
  { id: 'threads', label: 'Threads', url: 'https://www.threads.net/@fahmiauliyaa' },
  { id: 'website', label: 'Website', url: 'https://fahmiauliya.com' },
];

// The Donate window's "Buy me a coffee" link (opens in a new tab). Empty = not live
// yet: the button shows, disabled.
export const DONATE_URL = '';
