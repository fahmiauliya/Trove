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
        id: 'website-reference',
        name: 'Website Reference',
        children: [
          { type: 'bookmark', id: 'saaspo', name: 'Saaspo', url: 'https://saaspo.com', tags: ['Website'] },
          { type: 'bookmark', id: 'toools-icon-libraries', name: 'Toools · Icon libraries', url: 'https://www.toools.design/free-open-source-icon-libraries', tags: ['Icon', 'Website'] },
          { type: 'bookmark', id: 'motion', name: 'Motion', url: 'https://motion.dev', tags: ['Motion'] },
          { type: 'bookmark', id: 'variant', name: 'Variant', url: 'https://variant.com', tags: ['Website'] },
          { type: 'bookmark', id: 'base-brand', name: 'Base Brand', url: 'https://brand.base.org', tags: ['Brand'] },
          { type: 'bookmark', id: 'anime-js', name: 'Anime.js', url: 'https://animejs.com', tags: ['Code'] },
          { type: 'bookmark', id: 'lobehub-icons', name: 'LobeHub Icons', url: 'https://lobehub.com/icons', tags: ['Icon'] },
          { type: 'bookmark', id: 'gsap', name: 'GSAP', url: 'https://gsap.com', tags: ['Motion'] },
        ],
      },
      {
        type: 'folder',
        id: 'image-tools',
        name: 'Image Tools',
        children: [
          { type: 'bookmark', id: 'tooooools', name: 'Tooooools', url: 'https://www.tooooools.app', tags: ['Image tools'] },
        ],
      },
      { type: 'bookmark', id: 'kode-immersive', name: 'Kode Immersive', url: 'https://kodeimmersive.com', tags: ['3D', 'Scroll trigger', 'Agency'] },
      { type: 'bookmark', id: 'phantom', name: 'Phantom', url: 'https://phantom.com', tags: ['Trading', 'Playful', 'Colorful'] },
      { type: 'bookmark', id: 'who-is-ricky', name: 'Who is Ricky', url: 'https://www.whoisricky.lol', tags: ['Scroll trigger', '3D', 'Companion'] },
      { type: 'bookmark', id: 'leandra-isler', name: 'Leandra Isler', url: 'https://www.leandra-isler.ch/en', tags: ['Scroll trigger', 'Calm', 'Personal'] },
      { type: 'bookmark', id: 'amaterasu', name: 'Amaterasu', url: 'https://amaterasu.ai', tags: ['Scroll trigger'] },
      { type: 'bookmark', id: 'igloo-inc', name: 'Igloo Inc.', url: 'https://www.igloo.inc', tags: ['Scroll trigger', '3D'] },
      { type: 'bookmark', id: 'cartier-watches-and-wonders', name: 'Cartier · Watches and Wonders', url: 'https://www.cartier.com/fr-fr/watchesandwonders', tags: ['3D', 'Scroll trigger', 'Product'] },
      { type: 'bookmark', id: 'lele-zhang', name: 'Lele Zhang', url: 'https://lelezhang.design', tags: ['Clean', 'Pop', 'Light'] },
      { type: 'bookmark', id: 'bindplane', name: 'Bindplane', url: 'https://bindplane.com', tags: ['Product', 'Details', 'Data'] },
      { type: 'bookmark', id: 'glassflow', name: 'GlassFlow', url: 'https://www.glassflow.ai', tags: ['Grid', 'Data', 'Product', 'ASCII'] },
      { type: 'bookmark', id: 'hex', name: 'Hex', url: 'https://hex.tech', tags: ['Data', 'Grid', 'Details', 'Agent'] },
      { type: 'bookmark', id: 'trae', name: 'Trae', url: 'https://www.trae.ai', tags: ['Data', 'Agent'] },
      { type: 'bookmark', id: 'off-the-wall', name: 'Off the Wall', url: 'https://www.offthewall.studio', tags: ['Studio', 'Clean', 'Motion'] },
      { type: 'bookmark', id: 'humbleops', name: 'HumbleOps', url: 'https://humbleops.com', tags: ['Factory'] },
      { type: 'bookmark', id: 'speakeasy', name: 'Speakeasy', url: 'https://www.speakeasy.com', tags: [] },
      { type: 'bookmark', id: 'playerzero', name: 'PlayerZero', url: 'https://playerzero.ai', tags: ['Agent', 'Pixel', 'Data', 'Grid'] },
      { type: 'bookmark', id: 'layer9', name: 'Layer9', url: 'https://layer9.com', tags: ['Agent'] },
      { type: 'bookmark', id: 'assurestor', name: 'Assurestor', url: 'https://www.assurestor.com', tags: ['Agent'] },
      { type: 'bookmark', id: 'lightfield', name: 'Lightfield', url: 'https://lightfield.com', tags: ['Clean', 'Product', 'Simple'] },
      { type: 'bookmark', id: 'rollups', name: 'Rollups', url: 'https://rollups.com', tags: ['Motion', 'Grid', 'Clean', 'Paper'] },
      { type: 'bookmark', id: 'browser-use', name: 'Browser Use', url: 'https://browser-use.com', tags: [] },
      { type: 'bookmark', id: 'layerzero', name: 'LayerZero', url: 'https://layerzero.network', tags: ['Layout', 'Clean', 'Outline', 'Finance'] },
      { type: 'bookmark', id: 'posthog', name: 'PostHog', url: 'https://posthog.com', tags: ['Window'] },
      { type: 'bookmark', id: 'flexboom', name: 'Flexboom', url: 'https://flexboom.co/info', tags: ['Studio', 'Motion', 'Scroll trigger'] },
      { type: 'bookmark', id: 'elevenlabs', name: 'ElevenLabs', url: 'https://elevenlabs.io', tags: ['Clean', 'Details', 'Grid'] },
      { type: 'bookmark', id: 'firecrawl', name: 'Firecrawl', url: 'https://www.firecrawl.dev', tags: ['Grid', 'Motion', 'Data'] },
      { type: 'bookmark', id: 'dinidu-missaka', name: 'Dinidu Missaka', url: 'https://www.dinidumissaka.com', tags: ['Personal'] },
      { type: 'bookmark', id: 'patio', name: 'Patio', url: 'https://patio.so', tags: ['Grid', 'Software', 'Playful', 'Pixel'] },
      { type: 'bookmark', id: 'nitex', name: 'Nitex', url: 'https://nitex.com', tags: ['Studio', 'Layout', 'Scroll trigger'] },
      { type: 'bookmark', id: 'uniswap', name: 'Uniswap', url: 'https://app.uniswap.org/?intro=true', tags: ['Crypto', 'Trade'] },
      { type: 'bookmark', id: 'wildy-riftian', name: 'Wildy Riftian', url: 'https://www.wildyriftian.com', tags: ['Personal', '3D', 'Scroll trigger'] },
      { type: 'bookmark', id: 'eat-hungry-tiger', name: 'Eat Hungry Tiger', url: 'https://www.eathungrytiger.com', tags: ['Scroll trigger', 'Product', 'Bold'] },
      { type: 'bookmark', id: 'time-reimagined', name: 'Time Reimagined', url: 'https://time-reimagined.heredesign.com/lobby', tags: [] },
      { type: 'bookmark', id: 'j-vers', name: 'J-Vers', url: 'https://www.j-vers.com', tags: ['Bold'] },
      { type: 'bookmark', id: 'composio', name: 'Composio', url: 'https://composio.dev', tags: ['Details', 'Security', 'Grid', 'Motion'] },
      { type: 'bookmark', id: '8bit', name: '8bit', url: 'https://www.8bit.ai', tags: ['Scroll trigger', 'Effect'] },
      { type: 'bookmark', id: 'instant-commerce', name: 'Instant Commerce', url: 'https://instantcommerce.io', tags: ['Grid', 'Commerce'] },
      { type: 'bookmark', id: 'for-ai', name: 'For AI', url: 'https://forai.design', tags: ['Studio', 'Monochrome', 'Layout', '3D'] },
      { type: 'bookmark', id: 'e2b', name: 'E2B', url: 'https://e2b.dev', tags: ['Agent', 'Grid', 'Isometric'] },
      { type: 'bookmark', id: 'black-algo', name: 'Black Algo', url: 'https://blackalgo.com', tags: ['Details', 'Grid', 'Trade'] },
      { type: 'bookmark', id: 'euveka', name: 'Euveka', url: 'https://www.euveka.com', tags: ['Scroll trigger', 'Personal', 'Product'] },
      { type: 'bookmark', id: 'blitzit-help-center', name: 'Blitzit Help Center', url: 'https://www.blitzit.app/help-center/home', tags: ['To-do', 'Product', 'Gradient'] },
      { type: 'bookmark', id: 'function-health', name: 'Function Health', url: 'https://www.functionhealth.com', tags: ['Glass', 'Outline'] },
      { type: 'bookmark', id: 'tolans', name: 'Tolans', url: 'https://www.tolans.com', tags: ['Mascot', 'Playful'] },
      { type: 'bookmark', id: 'jimo-product-tours', name: 'Jimo · Product tours', url: 'https://jimo.ai/product/product-tours', tags: ['Pop', 'Clean'] },
      { type: 'bookmark', id: 'manychat', name: 'Manychat', url: 'https://com.manychat.com', tags: ['Nav'] },
      { type: 'bookmark', id: 'luzia-conzeta', name: 'Luzia Conzeta', url: 'https://luziaconzeta.net/work', tags: ['Canvas', 'Personal'] },
      { type: 'bookmark', id: 'duroc', name: 'Duroc', url: 'https://duroc.ma', tags: ['3D', 'Scroll trigger'] },
      { type: 'bookmark', id: 'synced', name: 'Synced', url: 'https://synced.design/work', tags: ['Personal'] },
      { type: 'bookmark', id: 'rainmaker', name: 'Rainmaker', url: 'https://www.rainmaker.com', tags: ['Brand', 'Classical'] },
      { type: 'bookmark', id: 'morpho', name: 'Morpho', url: 'https://morpho.org', tags: ['Grid', 'Outline', 'Infrastructure', 'Interaction'] },
      { type: 'bookmark', id: 'evangeline', name: 'Evangeline', url: 'https://evangeline.design', tags: ['Personal'] },
      { type: 'bookmark', id: 'griflan', name: 'Griflan', url: 'https://griflan.com', tags: ['Studio'] },
      { type: 'bookmark', id: 'oryzo', name: 'Oryzo', url: 'https://oryzo.ai', tags: ['Scroll trigger', 'Product', 'Studio'] },
      { type: 'bookmark', id: 'springs-estate', name: 'Springs Estate', url: 'https://springs.estate', tags: ['Scroll trigger', 'Layout', 'Infrastructure'] },
      { type: 'bookmark', id: 'alejandro-mejias', name: 'Alejandro Mejías', url: 'https://www.alejandromejias.com.au', tags: ['Personal', '3D'] },
      { type: 'bookmark', id: 'ang-studio', name: 'Ang Studio', url: 'https://ang-studio.com', tags: ['Studio'] },
      { type: 'bookmark', id: 'toyfight', name: 'Toyfight', url: 'https://toyfight.co', tags: ['Studio', 'Pixel', 'Clean'] },
      { type: 'bookmark', id: 'akaru', name: 'Akaru', url: 'https://www.akaru.fr', tags: ['Studio', 'Scroll trigger'] },
      { type: 'bookmark', id: 'rxk-studio', name: 'RXK Studio', url: 'https://rxkstudio.com', tags: ['Scroll trigger'] },
      { type: 'bookmark', id: 'fruitful', name: 'Fruitful', url: 'https://www.fruitful.com', tags: ['Scroll trigger', 'Paycheck', 'Clean', 'Interactive'] },
      { type: 'bookmark', id: 'aristide-benoist', name: 'Aristide Benoist', url: 'https://aristidebenoist.com', tags: ['Personal', 'Scroll trigger', 'Gallery'] },
      { type: 'bookmark', id: 'active-theory', name: 'Active Theory', url: 'https://activetheory.net/work', tags: ['3D', 'Studio', 'Scroll trigger'] },
      { type: 'bookmark', id: 'surya-aditya', name: 'Surya Aditya', url: 'https://surya-aditya.com', tags: ['Personal', 'Layout'] },
      { type: 'bookmark', id: 'basstone-nyc', name: 'Basstone NYC', url: 'https://basstonenyc.com', tags: [] },
      { type: 'bookmark', id: 'partnom', name: 'Partnom', url: 'https://partnom.com', tags: ['Nav', 'Studio', 'Motion'] },
      { type: 'bookmark', id: 'heyday-studio', name: 'Heyday Studio', url: 'https://heydaystudio.fr/projets', tags: ['Studio', 'Branding'] },
      { type: 'bookmark', id: 'off-menu', name: 'Off Menu', url: 'https://www.offmenu.design', tags: ['Studio', 'Motion'] },
      { type: 'bookmark', id: 'charter-labs', name: 'Charter Labs', url: 'https://www.charterlabs.io', tags: ['Scroll trigger', 'Mobile mockup', 'Finance'] },
      { type: 'bookmark', id: 'supabase', name: 'Supabase', url: 'https://supabase.com', tags: ['Details', 'Motion'] },
      { type: 'bookmark', id: 'augen', name: 'Augen', url: 'https://augen.pro', tags: ['Blur', 'Clean', 'Tech'] },
      { type: 'bookmark', id: 'highnote', name: 'Highnote', url: 'https://highnote.com', tags: ['Finance', 'Clean', 'Gradient'] },
      { type: 'bookmark', id: 'qude-audio', name: 'Qude Audio', url: 'https://qude.audio', tags: ['Studio'] },
      { type: 'bookmark', id: 'cantor8', name: 'Cantor8', url: 'https://www.cantor8.io', tags: ['Outline', 'Enterprise'] },
      { type: 'bookmark', id: 'outtake', name: 'Outtake', url: 'https://www.outtake.ai', tags: ['Grid', 'Outline', 'Isometric', 'Agent', 'Security'] },
      { type: 'bookmark', id: 'bequant', name: 'Bequant', url: 'https://www.bequant.com', tags: ['Outline', 'Grid', 'Network'] },
      { type: 'bookmark', id: 'tars', name: 'Tars', url: 'https://tars.pro', tags: ['Grid', 'Grainy'] },
      { type: 'bookmark', id: 'gilion', name: 'Gilion', url: 'https://www.gilion.com', tags: ['Wide'] },
      { type: 'bookmark', id: 'wild-week-athens', name: 'Wild Week · Athens', url: 'https://week.wild.plus/athens-26', tags: ['Event', 'Scroll trigger'], added: '2026-10-24' },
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
          { name: 'Gradient border button', url: 'https://framer.university/resources/gradient-border-button', description: 'A button whose border is a moving gradient, as a Framer component.', tags: ['Button', 'Gradient'], added: '2026-10-24' },
          { name: 'Conic animation', url: 'https://www.framer.com/marketplace/components/conic-animation/', description: 'A conic-gradient light that sweeps around a button.', tags: ['Button', 'Gradient'], added: '2026-10-24' },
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
          { name: 'Crafting Apps', url: 'https://getartcraft.com/apps', description: 'Fourteen free creative apps built in Rust, from image editing to CAD.', tags: ['Design tool', 'Video', 'Rust'], added: '2026-11-01' },
        ],
      },
      {
        id: 'ai',
        title: 'AI & agents',
        description: 'Open-source AI tools, agents and coding skills.',
        items: [
          { name: 'Karpathy skills', url: 'https://github.com/multica-ai/andrej-karpathy-skills', description: 'One CLAUDE.md that steers Claude Code away from common LLM coding mistakes.', tags: ['Claude Code', 'Skills', 'GitHub'], added: '2026-11-01' },
          { name: 'Superpowers', url: 'https://github.com/obra/superpowers', description: 'A skills library and working method for coding agents.', tags: ['Claude Code', 'Skills', 'Agents'], added: '2026-11-01' },
          { name: 'MoneyPrinterTurbo', url: 'https://github.com/harry0703/MoneyPrinterTurbo/blob/main/README-en.md', description: 'Makes short HD videos from a topic, with script, voice and subtitles.', tags: ['Video', 'AI', 'GitHub'], added: '2026-11-01' },
          { name: 'MiroFish', url: 'https://github.com/666ghj/MiroFish', description: 'A swarm of AI agents that simulates people to forecast outcomes.', tags: ['Agents', 'Simulation', 'GitHub'], added: '2026-11-01' },
        ],
      },
    ],
  },
  {
    id: 'visuals',
    label: 'Visuals',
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
export const socials = [
  { id: 'x', label: 'X', url: 'https://x.com/fahmiauliyaa' },
  { id: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/in/fahmiauliya' },
  { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/mickwaz' },
  { id: 'threads', label: 'Threads', url: 'https://www.threads.net/@fahmiauliyaa' },
  { id: 'website', label: 'Website', url: 'https://fahmiauliya.com' },
];
