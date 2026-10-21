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
//   images: [{ id: 'dot-hands', src: '/visuals/dot-hands.webp', w: 735, h: 700, alt: 'What it shows' }]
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
//
// The Bookmarks tab is a tree instead of sections (it works like Chrome bookmarks):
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
//
// How to add a social link (footer icons):
//   Add to `socials` below. Allowed ids: x | linkedin | instagram | threads | website
// ============================================================

export const tabs = [
  {
    id: 'bookmarks',
    label: 'Bookmarks',
    // A tree like Chrome bookmarks. A folder can hold folders and bookmarks at any depth.
    children: [
      {
        type: 'folder',
        id: 'galleries',
        name: 'Galleries',
        children: [
          {
            type: 'folder',
            id: 'awards',
            name: 'Awards',
            children: [{ type: 'bookmark', id: 'awwwards', name: 'Awwwards', url: 'https://www.awwwards.com', tags: ['Awards', 'Gallery', 'Web design'] }],
          },
          { type: 'bookmark', id: 'siteinspire', name: 'SiteInspire', url: 'https://www.siteinspire.com', tags: ['Gallery', 'Web design', 'Filters'] },
          { type: 'bookmark', id: 'land-book', name: 'Land-book', url: 'https://land-book.com', tags: ['Landing pages', 'Gallery', 'By industry'] },
          { type: 'bookmark', id: 'minimal-gallery', name: 'Minimal Gallery', url: 'https://minimal.gallery', tags: ['Minimal', 'Gallery', 'Web design'] },
          { type: 'bookmark', id: 'godly', name: 'Godly', url: 'https://godly.website', tags: ['Motion', 'Gallery', 'Web design'] },
          { type: 'bookmark', id: 'lapa-ninja', name: 'Lapa Ninja', url: 'https://www.lapa.ninja', tags: ['Landing pages', 'Gallery', 'Free'] },
        ],
      },
      {
        type: 'folder',
        id: 'landing-pages',
        name: 'Landing pages',
        children: [
          { type: 'bookmark', id: 'saaspo', name: 'Saaspo', url: 'https://www.saaspo.com', tags: ['SaaS', 'Landing pages', 'Gallery'] },
          { type: 'bookmark', id: 'landingfolio', name: 'Landingfolio', url: 'https://www.landingfolio.com', tags: ['Landing pages', 'Templates', 'Gallery'] },
          { type: 'bookmark', id: 'saas-landing-page', name: 'SaaS Landing Page', url: 'https://saaslandingpage.com', tags: ['SaaS', 'Landing pages'] },
          { type: 'bookmark', id: 'one-page-love', name: 'One Page Love', url: 'https://onepagelove.com', tags: ['One page', 'Gallery', 'Templates'] },
        ],
      },
      {
        type: 'folder',
        id: 'apps',
        name: 'Apps',
        children: [
          { type: 'bookmark', id: 'mobbin', name: 'Mobbin', url: 'https://mobbin.com', tags: ['Mobile', 'Web', 'User flows'] },
          { type: 'bookmark', id: 'screenlane', name: 'Screenlane', url: 'https://screenlane.com', tags: ['Mobile', 'Screens', 'Search'] },
          { type: 'bookmark', id: 'scrnshts', name: 'Scrnshts', url: 'https://scrnshts.club', tags: ['App Store', 'Screenshots', 'Mobile'] },
        ],
      },
      {
        type: 'folder',
        id: 'portfolios',
        name: 'Portfolios',
        children: [
          { type: 'bookmark', id: 'folios-gallery', name: 'Folios Gallery', url: 'https://folios.gallery', tags: ['Portfolios', 'Directory'] },
          { type: 'bookmark', id: 'wall-of-portfolios', name: 'Wall of Portfolios', url: 'https://www.wallofportfolios.in', tags: ['Portfolios', 'Product', 'Engineering'] },
        ],
      },
    ],
  },
  {
    id: 'components',
    label: 'Components',
    sections: [
      {
        id: 'finds',
        title: 'Finds',
        description: 'Components and interactions worth a closer look.',
        items: [
          { name: 'OrbKit', url: 'https://orbkit.zzzzshawn.cloud', description: 'WebGL shader orbs for AI and voice agent states, as shadcn components.', tags: ['Orb'], logo: '/logos/orbkit.png', creator: { name: 'Shawn', url: 'https://x.com/zzzzshawn', avatar: '/creators/zzzzshawn.webp' }, added: '2026-10-21', media: { video: '/components/orbkit.mp4', poster: '/components/orbkit.webp', w: 800, h: 800, bg: '#000000' } },
          { name: 'Highlight search', url: 'https://bencho.dev/finds/sucodeee-highlight-search', description: 'A component search whose highlight slides from row to row under the pointer.', tags: ['Search', 'Clean'], logo: '/logos/bencho.png', creator: { name: 'sucodee', url: 'https://x.com/sucodeee', avatar: '/creators/sucodeee.webp' }, added: '2026-10-21', media: { video: '/components/highlight-search.mp4', poster: '/components/highlight-search.webp', w: 800, h: 566, bg: '#f7f5f1' } },
          { name: 'Border beam', url: 'https://libraries.dev/beam', description: 'An animated glow that rides the border of any card, button or input.', tags: ['Search', 'Beam', 'Clean'], logo: '/logos/libraries-dev.png', creator: { name: 'Jakub Antalik', url: 'https://x.com/jakubantalik', avatar: '/creators/jakubantalik.webp' }, added: '2026-10-21', media: { video: '/components/border-beam.mp4', poster: '/components/border-beam.webp', w: 800, h: 400, bg: '#171717' } },
          { name: 'Card swap', url: 'https://bencho.dev/?c=card-swap&theme=light', description: 'A stack of photo cards in depth: every few seconds the front one goes to the back.', tags: ['Card', 'Stacked'], logo: '/logos/bencho.png', creator: { name: 'Lorenzo Cabra', url: 'https://x.com/cabralorenzo', avatar: '/creators/cabralorenzo.webp' }, added: '2026-10-21', media: { video: '/components/card-swap.mp4', poster: '/components/card-swap.webp', w: 800, h: 800, bg: '#f1f1f2' } },
          { name: 'Rolling counter', url: 'https://bencho.dev/?c=rolling-counter&theme=light', description: 'A number whose digits roll like an odometer, column by column.', tags: ['Stepper', 'Clean'], logo: '/logos/bencho.png', creator: { name: 'Lorenzo Cabra', url: 'https://x.com/cabralorenzo', avatar: '/creators/cabralorenzo.webp' }, added: '2026-10-21', media: { video: '/components/rolling-counter.mp4', poster: '/components/rolling-counter.webp', w: 800, h: 500, bg: '#f1f1f2' } },
          { name: 'Paper texture', url: 'https://shaders.paper.design/paper-texture', description: 'Paper grain, folds and wrinkles over any image, as a shader.', tags: ['Shader', 'Paper'], logo: '/logos/paper-shaders.png', creator: { name: 'Paper', url: 'https://paper.design', avatar: '/creators/paper-design.webp' }, added: '2026-10-21', media: { image: '/components/paper-texture.webp', w: 800, h: 450, bg: '#ffffff' } },
          { name: 'Image FX', url: 'https://libraries.dev/image', description: 'A churning pixel mosaic that dissolves into the finished image.', tags: ['Load', 'Pixel'], logo: '/logos/libraries-dev.png', creator: { name: 'Jakub Antalik', url: 'https://x.com/jakubantalik', avatar: '/creators/jakubantalik.webp' }, added: '2026-10-21', media: { video: '/components/image-fx.mp4', poster: '/components/image-fx.webp', w: 800, h: 800, bg: '#121212' } },
          { name: 'Holo sticker', url: 'https://metalforge.xyz/holo', description: 'A holographic foil sticker that shifts under the pointer.', tags: ['Holo', 'Sticker'], logo: '/logos/metalforge.png', added: '2026-10-21', media: { video: '/components/holo-sticker.mp4', poster: '/components/holo-sticker.webp', w: 800, h: 800, bg: '#000000' } },
          { name: 'Particle Object', url: 'https://canvasui.dev/docs/components/particle-object', description: 'Any model, SVG or image rebuilt as particles that scatter under the cursor.', tags: ['Particle', 'Object'], logo: '/logos/canvas-ui.png', creator: { name: 'David Haz', url: 'https://x.com/davidhaz', avatar: '/creators/davidhdev.webp' }, added: '2026-10-21', media: { video: '/components/particle-object.mp4', poster: '/components/particle-object.webp', w: 800, h: 534, bg: '#ffffff' } },
        ],
      },
    ],
  },
  {
    id: 'open-source',
    label: 'Open Source',
    sections: [
      {
        id: 'ui',
        title: 'UI building blocks',
        description: 'Open-source React components on GitHub.',
        items: [
          { name: 'Radix Primitives', url: 'https://github.com/radix-ui/primitives', description: 'Accessible, unstyled React primitives.', tags: ['React', 'Accessible', 'GitHub'] },
          { name: 'shadcn/ui', url: 'https://github.com/shadcn-ui/ui', description: 'Source for the shadcn/ui components.', tags: ['React', 'Components', 'GitHub'] },
          { name: 'cmdk', url: 'https://github.com/pacocoursey/cmdk', description: 'Fast command menu for React.', tags: ['Command menu', 'React', 'GitHub'] },
          { name: 'Sonner', url: 'https://github.com/emilkowalski/sonner', description: 'Toast component for React.', tags: ['Toast', 'React', 'GitHub'] },
          { name: 'Vaul', url: 'https://github.com/emilkowalski/vaul', description: 'Drawer component for React.', tags: ['Drawer', 'React', 'GitHub'] },
        ],
      },
      {
        id: 'icons',
        title: 'Icons',
        description: 'Free icon sets you can use anywhere.',
        items: [
          { name: 'Lucide', url: 'https://github.com/lucide-icons/lucide', description: 'Clean, consistent open-source icons.', tags: ['Icons', 'SVG', 'Open source'] },
          { name: 'Phosphor', url: 'https://github.com/phosphor-icons', description: 'Flexible icon family in six weights.', tags: ['Icons', 'Six weights', 'Open source'] },
          { name: 'Tabler Icons', url: 'https://github.com/tabler/tabler-icons', description: 'Large set of free MIT-licensed SVG icons.', tags: ['Icons', 'MIT', 'SVG'] },
        ],
      },
      {
        id: 'tools',
        title: 'Tools',
        description: 'Open-source design and drawing tools.',
        items: [
          { name: 'Penpot', url: 'https://github.com/penpot/penpot', description: 'Open-source design and prototyping.', tags: ['Design tool', 'Prototyping', 'Open source'] },
          { name: 'Excalidraw', url: 'https://github.com/excalidraw/excalidraw', description: 'Hand-drawn style whiteboard.', tags: ['Whiteboard', 'Drawing', 'Open source'] },
          { name: 'tldraw', url: 'https://github.com/tldraw/tldraw', description: 'Infinite canvas SDK for React.', tags: ['Canvas', 'SDK', 'React'] },
        ],
      },
    ],
  },
  {
    id: 'visuals',
    label: 'Visuals',
    sections: [
      {
        id: 'fonts',
        title: 'Fonts',
        description: 'Typefaces, free and paid.',
        items: [
          { name: 'Google Fonts', url: 'https://fonts.google.com', description: 'Free, open-source font library.', tags: ['Fonts', 'Free', 'Open source'] },
          { name: 'Fontshare', url: 'https://www.fontshare.com', description: 'Free quality fonts by Indian Type Foundry.', tags: ['Fonts', 'Free', 'Foundry'] },
          { name: 'Uncut', url: 'https://uncut.wtf', description: 'Curated free and open-source typefaces.', tags: ['Fonts', 'Free', 'Curated'] },
          { name: 'Pangram Pangram', url: 'https://pangrampangram.com', description: 'Independent foundry with free trials.', tags: ['Fonts', 'Foundry', 'Free trials'] },
        ],
      },
      {
        id: 'colors',
        title: 'Colors',
        description: 'Palettes and color tools.',
        items: [
          { name: 'Coolors', url: 'https://coolors.co', description: 'Fast color palette generator.', tags: ['Palettes', 'Generator', 'Colors'] },
          { name: 'Realtime Colors', url: 'https://www.realtimecolors.com', description: 'Preview palettes on a real layout.', tags: ['Palettes', 'Live preview', 'Colors'] },
          { name: 'Radix Colors', url: 'https://www.radix-ui.com/colors', description: 'Accessible color scales for UI.', tags: ['Color scales', 'Accessible', 'Colors'] },
        ],
      },
      {
        id: 'image-style',
        title: 'Image style',
        description: 'Image treatments worth keeping.',
        items: [],
        // Pictures shown on the board as image cards (files in public/visuals/).
        images: [
          { id: 'dot-hands', src: '/visuals/dot-hands.webp', w: 735, h: 700, alt: 'Dithered dot-matrix hands, "Create with no limitations"' },
          { id: 'chromatic-flower', src: '/visuals/chromatic-flower.webp', w: 736, h: 920, alt: 'White flower on black with chromatic aberration, by @dashapichkur' },
          { id: 'ascii-swimmer', src: '/visuals/ascii-swimmer.webp', w: 736, h: 1104, alt: 'Swimmer rendered in ASCII blocks on deep blue' },
          { id: 'kyron-ruins', src: '/visuals/kyron-ruins.webp', w: 1200, h: 933, alt: 'Kyron: watercolour capriccio of Greek ruins framing a temple over a lake (neoclassical watercolour brand)' },
          { id: 'kyron-posters', src: '/visuals/kyron-posters.webp', w: 1200, h: 933, alt: 'Kyron posters: watercolour ruins, bronze coins, serif headline on umber and cream' },
        ],
      },
      {
        id: 'illustration-style',
        title: 'Illustration style',
        description: 'Illustration libraries and styles.',
        items: [
          { name: 'unDraw', url: 'https://undraw.co', description: 'Open-source illustrations, any color.', tags: ['Illustrations', 'Free', 'SVG'] },
          { name: 'Open Peeps', url: 'https://www.openpeeps.com', description: 'Hand-drawn people illustrations.', tags: ['Illustrations', 'People', 'Hand-drawn'] },
          { name: 'Humaaans', url: 'https://www.humaaans.com', description: 'Mix-and-match people illustrations.', tags: ['Illustrations', 'People', 'Mix and match'] },
          { name: 'Blush', url: 'https://blush.design', description: 'Customizable illustrations by many artists.', tags: ['Illustrations', 'Customizable', 'Artists'] },
        ],
      },
    ],
  },
];

// Footer social icons. Allowed ids: x | linkedin | instagram | threads | website
export const socials = [
  { id: 'x', label: 'X', url: 'https://x.com/fahmiauliyaa' },
  { id: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/in/fahmiauliya' },
  { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/mickwaz' },
  { id: 'threads', label: 'Threads', url: 'https://www.threads.net/@fahmiauliyaa' },
  { id: 'website', label: 'Website', url: 'https://fahmiauliya.com' },
];
