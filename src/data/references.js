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
// A Visuals section can also carry pictures, shown on the board as image cards:
//   images: [{ id: 'dot-hands', src: '/visuals/dot-hands.webp', w: 735, h: 700, alt: 'What it shows', url: 'https://…' }]
//   `url` is optional: the source (a Pinterest pin, say), opened by double-click, Enter or the menu's Open link.
//   Put the file in public/visuals/ (WebP, up to 1200px wide); `id` must be unique and stable.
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
    sections: [
      {
        id: 'classic',
        title: 'Classic',
        description: 'Embossed paper, watercolour ruins and other classical textures.',
        items: [],
        images: [
          { id: 'pin-200832464625713111', src: '/visuals/pin-200832464625713111.webp', w: 1000, h: 1500, alt: 'An embossed stamp over misty green mountains', url: 'https://www.pinterest.com/pin/200832464625713111/' },
          { id: 'pin-710794753726242126', src: '/visuals/pin-710794753726242126.webp', w: 900, h: 1200, alt: 'Embossed ribbon pattern pressed into blue paper', url: 'https://www.pinterest.com/pin/710794753726242126/' },
          { id: 'kyron-ruins', src: '/visuals/kyron-ruins.webp', w: 1200, h: 933, alt: 'Kyron: watercolour capriccio of Greek ruins framing a temple over a lake (neoclassical watercolour brand)' },
          { id: 'kyron-posters', src: '/visuals/kyron-posters.webp', w: 1200, h: 933, alt: 'Kyron posters: watercolour ruins, bronze coins, serif headline on umber and cream' },
          { id: 'pin-405112929001365700', src: '/visuals/pin-405112929001365700.webp', w: 1000, h: 1250, alt: 'Embossed white paper ornament framing a photo in a cross', url: 'https://www.pinterest.com/pin/405112929001365700/' },
          { id: 'pin-976577500483448429', src: '/visuals/pin-976577500483448429.webp', w: 1000, h: 1810, alt: 'An ornate gold temple poster: refined elegance, quiet luxury', url: 'https://www.pinterest.com/pin/976577500483448429/' },
          { id: 'pin-200832464625716515', src: '/visuals/pin-200832464625716515.webp', w: 1000, h: 1500, alt: 'An embossed seagull stamp over a misty coastline', url: 'https://www.pinterest.com/pin/200832464625716515/' },
          { id: 'pin-685813849550260558', src: '/visuals/pin-685813849550260558.webp', w: 720, h: 900, alt: 'Aritzia stamp: a scallop shell on deep blue', url: 'https://www.pinterest.com/pin/685813849550260558/' },
          { id: 'pin-433893745374003609', src: '/visuals/pin-433893745374003609.webp', w: 736, h: 920, alt: 'Flora Milou: a cream envelope with a string-and-button closure', url: 'https://www.pinterest.com/pin/433893745374003609/' },
          { id: 'pin-155514993383075853', src: '/visuals/pin-155514993383075853.webp', w: 1000, h: 1778, alt: 'A green wax seal on a ribbon with handwritten script', url: 'https://www.pinterest.com/pin/155514993383075853/' },
          { id: 'pin-1017602478394808570', src: '/visuals/pin-1017602478394808570.webp', w: 1000, h: 1333, alt: 'A green wax seal on an envelope: How do we package our products?', url: 'https://www.pinterest.com/pin/1017602478394808570/' },
          { id: 'pin-386183736822497137', src: '/visuals/pin-386183736822497137.webp', w: 736, h: 1308, alt: 'A tall luxury card on stacked paper over soft fabric', url: 'https://www.pinterest.com/pin/386183736822497137/' },
          { id: 'pin-310185493109921273', src: '/visuals/pin-310185493109921273.webp', w: 1000, h: 1317, alt: 'Suomi Finland: an embossed crest on cream paper', url: 'https://www.pinterest.com/pin/310185493109921273/' },
          { id: 'pin-384705993249038289', src: '/visuals/pin-384705993249038289.webp', w: 735, h: 467, alt: 'Wild Week Athens: blue lettering and a marble frieze', url: 'https://www.pinterest.com/pin/384705993249038289/' },
        ],
      },
      {
        id: 'clean-clear',
        title: 'Clean & Clear',
        description: 'Calm, airy interfaces.',
        items: [],
        images: [
          { id: 'pin-444097213278721437', src: '/visuals/pin-444097213278721437.webp', w: 1000, h: 1413, alt: 'Guide and Learn cards with dotted loaders over a cloudy photo', url: 'https://www.pinterest.com/pin/444097213278721437/' },
          { id: 'pin-403564816633484533', src: '/visuals/pin-403564816633484533.webp', w: 828, h: 1035, alt: 'A voice app with a coral daily card and dark controls', url: 'https://www.pinterest.com/pin/403564816633484533/' },
          { id: 'pin-333829391151470268', src: '/visuals/pin-333829391151470268.webp', w: 1000, h: 772, alt: 'A contract review assistant answering about board approval', url: 'https://www.pinterest.com/pin/333829391151470268/' },
          { id: 'pin-1001206560924462877', src: '/visuals/pin-1001206560924462877.webp', w: 736, h: 1029, alt: 'A new-message notification over a soft blurred sky', url: 'https://www.pinterest.com/pin/1001206560924462877/' },
          { id: 'pin-991917886697939387', src: '/visuals/pin-991917886697939387.webp', w: 1000, h: 1000, alt: 'A product spec page with a phone mockup', url: 'https://www.pinterest.com/pin/991917886697939387/' },
          { id: 'pin-467600373836146108', src: '/visuals/pin-467600373836146108.webp', w: 1000, h: 1137, alt: 'An AI assistant chat: I can help you find what you need', url: 'https://www.pinterest.com/pin/467600373836146108/' },
          { id: 'pin-668292032250961566', src: '/visuals/pin-668292032250961566.webp', w: 736, h: 776, alt: 'A dark blue hero, Handle everything that happens after you deploy, over a globe of dots', url: 'https://www.pinterest.com/pin/668292032250961566/' },
          { id: 'pin-1829656093956118', src: '/visuals/pin-1829656093956118.webp', w: 1000, h: 1000, alt: 'A phone Live Activity: a Work session with a green timer', url: 'https://www.pinterest.com/pin/1829656093956118/' },
          { id: 'pin-919860292655572347', src: '/visuals/pin-919860292655572347.webp', w: 736, h: 922, alt: 'Northern Powergrid sidebar: Models, Workflows and Metrics over a soft photo', url: 'https://www.pinterest.com/pin/919860292655572347/' },
          { id: 'pin-991917886702092805', src: '/visuals/pin-991917886702092805.webp', w: 640, h: 853, alt: 'Silver and copper coins with a blue wax seal', url: 'https://www.pinterest.com/pin/991917886702092805/' },
          { id: 'pin-449445237836166852', src: '/visuals/pin-449445237836166852.webp', w: 1000, h: 1125, alt: 'An earnings overview dashboard with a to-do list', url: 'https://www.pinterest.com/pin/449445237836166852/' },
          { id: 'pin-662240320255148594', src: '/visuals/pin-662240320255148594.webp', w: 1000, h: 971, alt: 'An Operator agent panel reporting leads by week', url: 'https://www.pinterest.com/pin/662240320255148594/' },
          { id: 'pin-959337158177725799', src: '/visuals/pin-959337158177725799.webp', w: 391, h: 506, alt: 'An AI chat building an e-commerce store step by step', url: 'https://www.pinterest.com/pin/959337158177725799/' },
          { id: 'pin-449445237837352912', src: '/visuals/pin-449445237837352912.webp', w: 1000, h: 1000, alt: 'A bookmarks app sidebar beside people’s posts', url: 'https://www.pinterest.com/pin/449445237837352912/' },
          { id: 'pin-1112459545460434905', src: '/visuals/pin-1112459545460434905.webp', w: 736, h: 736, alt: 'Glossy blue spheres stacked over a blue gradient', url: 'https://www.pinterest.com/pin/1112459545460434905/' },
          { id: 'pin-494762709087600648', src: '/visuals/pin-494762709087600648.webp', w: 1000, h: 1000, alt: 'A soft blue flower-shaped mascot with two eyes', url: 'https://www.pinterest.com/pin/494762709087600648/' },
          { id: 'pin-234539093088172625', src: '/visuals/pin-234539093088172625.webp', w: 736, h: 552, alt: 'Six 3D avatar tiles with iridescent rims on black', url: 'https://www.pinterest.com/pin/234539093088172625/' },
          { id: 'pin-1017250634622856190', src: '/visuals/pin-1017250634622856190.webp', w: 736, h: 552, alt: 'A company details form over a blue water texture', url: 'https://www.pinterest.com/pin/1017250634622856190/' },
          { id: 'pin-415034921943022023', src: '/visuals/pin-415034921943022023.webp', w: 1000, h: 750, alt: 'A floating editor toolbar of small icons', url: 'https://www.pinterest.com/pin/415034921943022023/' },
          { id: 'pin-748512400621240363', src: '/visuals/pin-748512400621240363.webp', w: 736, h: 1104, alt: 'Alex’s workspace: a glowing orange mood card', url: 'https://www.pinterest.com/pin/748512400621240363/' },
          { id: 'pin-569494315407247994', src: '/visuals/pin-569494315407247994.webp', w: 1000, h: 1000, alt: 'A timeline of past AI prompts by day', url: 'https://www.pinterest.com/pin/569494315407247994/' },
          { id: 'pin-387661480447546561', src: '/visuals/pin-387661480447546561.webp', w: 1000, h: 922, alt: 'A reading app with notes over a desert photo', url: 'https://www.pinterest.com/pin/387661480447546561/' },
          { id: 'pin-350577152264779028', src: '/visuals/pin-350577152264779028.webp', w: 1000, h: 1000, alt: 'A rich-text composer with file attachments', url: 'https://www.pinterest.com/pin/350577152264779028/' },
          { id: 'pin-331436853850439885', src: '/visuals/pin-331436853850439885.webp', w: 736, h: 736, alt: 'A live feed of orders and notifications', url: 'https://www.pinterest.com/pin/331436853850439885/' },
        ],
      },
      {
        id: 'tech-data',
        title: 'Tech & Data',
        description: 'HUD marks, data charts, dot-matrix type and scans.',
        items: [],
        images: [
          { id: 'pin-730286895902371240', src: '/visuals/pin-730286895902371240.webp', w: 736, h: 556, alt: 'Course structure: blue cards with sparkle icons on a grid', url: 'https://www.pinterest.com/pin/730286895902371240/' },
          { id: 'pin-233483561927611257', src: '/visuals/pin-233483561927611257.webp', w: 1000, h: 1367, alt: 'Voice AI at the speed of thought: a dark page with a waveform dome', url: 'https://www.pinterest.com/pin/233483561927611257/' },
          { id: 'pin-786792997447801485', src: '/visuals/pin-786792997447801485.webp', w: 335, h: 480, alt: 'A face behind a HUD of rings and measurements', url: 'https://www.pinterest.com/pin/786792997447801485/' },
          { id: 'pin-786792997447801483', src: '/visuals/pin-786792997447801483.webp', w: 736, h: 920, alt: 'Dot-matrix words over a sepia landscape', url: 'https://www.pinterest.com/pin/786792997447801483/' },
          { id: 'pin-786792997441929522', src: '/visuals/pin-786792997441929522.webp', w: 736, h: 920, alt: 'A red-to-blue polar chart with labelled axes on black', url: 'https://www.pinterest.com/pin/786792997441929522/' },
          { id: 'pin-354306695710157537', src: '/visuals/pin-354306695710157537.webp', w: 1000, h: 1333, alt: 'Four silver data cards with radial and grid diagrams', url: 'https://www.pinterest.com/pin/354306695710157537/' },
          { id: 'pin-786792997447801488', src: '/visuals/pin-786792997447801488.webp', w: 1000, h: 1135, alt: 'hummus.studio: a dot-matrix mark over a grassy hillside', url: 'https://www.pinterest.com/pin/786792997447801488/' },
          { id: 'pin-786792997445267489', src: '/visuals/pin-786792997445267489.webp', w: 736, h: 1104, alt: 'Motion tracking: a walking figure marked with orange points', url: 'https://www.pinterest.com/pin/786792997445267489/' },
          { id: 'pin-786792997441712761', src: '/visuals/pin-786792997441712761.webp', w: 735, h: 1156, alt: 'A glowing diamond in a starfield beside a column of text', url: 'https://www.pinterest.com/pin/786792997441712761/' },
          { id: 'pin-786792997441456372', src: '/visuals/pin-786792997441456372.webp', w: 735, h: 1040, alt: 'HUD rings and arcs on black', url: 'https://www.pinterest.com/pin/786792997441456372/' },
          { id: 'pin-786792997441531814', src: '/visuals/pin-786792997441531814.webp', w: 736, h: 736, alt: 'A sheet of crosshair and reticle marks on black', url: 'https://www.pinterest.com/pin/786792997441531814/' },
          { id: 'pin-786792997441653528', src: '/visuals/pin-786792997441653528.webp', w: 736, h: 414, alt: 'An orbit diagram of rings and points on black', url: 'https://www.pinterest.com/pin/786792997441653528/' },
          { id: 'pin-786792997447819003', src: '/visuals/pin-786792997447819003.webp', w: 500, h: 660, alt: 'An x-ray hand with scan labels', url: 'https://www.pinterest.com/pin/786792997447819003/' },
          { id: 'pin-786792997447816144', src: '/visuals/pin-786792997447816144.webp', w: 1000, h: 1429, alt: 'A blurred type poster: Contemporary Art Futura', url: 'https://www.pinterest.com/pin/786792997447816144/' },
        ],
      },
      {
        id: 'image-style',
        title: 'Image style',
        description: 'Image treatments worth keeping.',
        items: [],
        images: [
          { id: 'dot-hands', src: '/visuals/dot-hands.webp', w: 735, h: 700, alt: 'Dithered dot-matrix hands, "Create with no limitations"' },
          { id: 'pin-826480969174410420', src: '/visuals/pin-826480969174410420.webp', w: 1000, h: 1250, alt: 'ODE: two AI landing pages, a pink glow and a red cover', url: 'https://www.pinterest.com/pin/826480969174410420/' },
          { id: 'pin-1027383733725953587', src: '/visuals/pin-1027383733725953587.webp', w: 1000, h: 667, alt: 'Doconomy brand guidelines: the logotype page', url: 'https://www.pinterest.com/pin/1027383733725953587/' },
          { id: 'chromatic-flower', src: '/visuals/chromatic-flower.webp', w: 736, h: 920, alt: 'White flower on black with chromatic aberration, by @dashapichkur' },
          { id: 'ascii-swimmer', src: '/visuals/ascii-swimmer.webp', w: 736, h: 1104, alt: 'Swimmer rendered in ASCII blocks on deep blue' },
          { id: 'pin-1039909370235427421', src: '/visuals/pin-1039909370235427421.webp', w: 1000, h: 1125, alt: 'Unbox: a report card above an iridescent glass blob', url: 'https://www.pinterest.com/pin/1039909370235427421/' },
          { id: 'pin-994240055256501181', src: '/visuals/pin-994240055256501181.webp', w: 1000, h: 1250, alt: 'A heart rate variability chart in warm orange light', url: 'https://www.pinterest.com/pin/994240055256501181/' },
          { id: 'pin-827888344047539583', src: '/visuals/pin-827888344047539583.webp', w: 1000, h: 1778, alt: 'An app sidebar and cards floating over a cloudy sky', url: 'https://www.pinterest.com/pin/827888344047539583/' },
        ],
      },
    ],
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
