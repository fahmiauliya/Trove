# Trove — design & dev log

## Current state (25 October 2026)

| | |
|---|---|
| Live repo | GitHub `fahmiauliya/Trove` main at `c816694` (pushed 25 October; a fresh clone installs and builds) |
| Local dev | `127.0.0.1:5194` (`npx vite --host 127.0.0.1 --port 5194 --strictPort` in `trove/`) |
| Navigation | One row in light liquid glass: orb mark, tabs pill, search icon |
| Bookmarks | 88: Website Reference folder (8), Image Tools folder (1), then 79 sites |
| Components | 11 finds tiles (9 captured clips or stills, 2 Framer screenshots) |
| Open Source | 11 |
| Visuals | 60 pictures: Classic 14, Clean & Clear 24, Tech & Data 14, 8 loose; starting board saved in `src/data/visuals-board.json` |

Not in the code yet: the owner's newest board arrangement (an "Avatar" section, Tech & Data moved beside Classic) lives only in their browser; this file itself is uncommitted.

The sections below are the session logs, newest last.

---

# Session log — 21 October 2026

Everything below happened in one working session on the Trove site (`trove/`, dev server on `127.0.0.1:5194`). All commits are authored as Fahmi Auliya with Claude as co-author, and only touch the `trove/` folder. Times are WITA (UTC+8).

## Commits, in order

| Time  | Commit    | What it did |
|-------|-----------|-------------|
| 07:46 | `84cab5c` | Components cards show the library's logo beside the name and a creator line (avatar + name linking to their profile, or the domain). OrbKit added with its icon and the SHDR-01 orb as preview. `isNew` reads `YYYY-MM-DD` as a local date (UTC parse made today's item look future at UTC+8). |
| 08:20 | `b887295` | Components tab rebuilt as a finds-style masonry (like bencho.dev/finds): one real component per library captured from its own site, a looping video where it moves and a still where it does not. New `scripts/capture-component.mjs` (`npm run component`). Twelve libraries captured plus OrbKit. `Card.jsx` lost the `brand` layout. |
| 08:22 | `8f179d7` | At the user's request every Components item except OrbKit was removed, with their clips, logos, avatars and screenshots. The section became `finds`. |
| 08:30 | `236d69d` | Added **Highlight search** (bencho.dev find by sucodee, Bencho's own clip) and **Border beam** (libraries.dev/beam by Jakub Antalik, the search input captured as a 2:1 clip). OrbKit's tags became `Orb`. |
| 08:32 | `b6507a3` | Components tag pills take the card tags' soft look: 24px, `--surface` fill, gray text, hairline and dark text on hover, active black with ✕. |
| 08:57 | `80d9865` | Six more components: Card swap and Rolling counter (Bencho bench, Lorenzo Cabra), Paper texture (Paper Shaders), Image FX (Libraries.dev), Holo sticker (MetalForge, no creator named), Particle Object (Canvas UI, David Haz). Multi-select tags. Script gained `--click "<css>@1,2,3"` and `--orbit <r>`. The two Bencho links had their `utm_source=designeer.xyz` stripped. |
| 12:16 | `f369756` | Tile chips go soft: 32px, white, gray regular text, faint shadow, 20px avatar/logo; New chip to match. |
| 12:22 | `e985936` | Chips moved out of the picture into a foot row under the media, so nothing covers the component. |
| 12:39 | `29e630f` | Multi-select corrected: a tile shows only when it has **all** selected tags (the first version showed any). Empty state says "No components with all of these tags." |
| 12:47 | `9e90290` | Media inset in the tile with its own 10px corners (8px padding), placement math uses the inset width. Image FX, Paper texture and Card swap re-captured at 0.7× (`--zoom` / `--shrink`); Holo re-captured alone on its canvas at a 1200px-tall viewport. |
| 14:09 | `54e057a` | Tiles take their media's background colour; luminance below 0.4 gives a dark tile (no line, translucent white chips, light text, white focus ring). Grid cards without a description drop the empty reserved line: the name sits at the bottom and the image area grows with the screenshot centred. |
| 15:17 | `2d0ab14` | Visuals board: data sections can carry `images` served from `public/visuals/`. Image style lost Unsplash, Cosmos and Are.na (and their screenshots) and gained three pictures: dot-matrix hands, chromatic flower, ASCII swimmer. |
| 19:00 | `7ce99bc` | Image style gained the two Kyron reference pictures (watercolour ruins, posters). |

**Pushed to GitHub:** `git subtree split --prefix trove -b trove-main` then `git push https://github.com/fahmiauliya/Trove.git trove-main:refs/heads/main`. Main moved from `177286a` to `1253743`, which is the split of `2d0ab14`. The last commit, `7ce99bc`, is **not pushed yet**.

**Dev server:** stopped at the end of the session; port 5194 is free.

## The Components tab now

- Nine tiles in data-file order: OrbKit, Highlight search, Border beam, Card swap, Rolling counter, Paper texture, Image FX, Holo sticker, Particle Object. All carry `added: '2026-10-21'`, so they show a "New" chip for 14 days.
- Each item has `logo`, optional `creator { name, url, avatar }`, and `media` (`{ video, poster, w, h, bg }` or `{ image, w, h, bg }`). Files live in `public/components/`, `public/logos/` (96px PNG), `public/creators/` (64px WebP).
- `ComponentsGrid.jsx` places tiles itself (4 columns from 1200px, 3 from 860, 2 from 560, else 1; 16px gaps; shortest column first) from the sizes in the data, so nothing shifts while media loads. Tile height = inset media height + 9px frame top and bottom + 40px foot (8px gap + 32px chips).
- Tile = card in the media's own colour, 1px `--line` (transparent on dark tiles), 16px corners, 8px padding; media with 10px corners; foot row with the creator chip left and the library chip right. Chips are 32px, 13px regular text, 20px marks.
- Videos play while a quarter is on screen and the tab is visible, pause otherwise; reduced motion keeps the poster and plays on hover. The poster is the first frame.
- Tag pills: 10 most used plus "More ▾"; any number can be on; a tile needs every selected tag; the selection lives in the URL as `?tag=search,clean`; Escape clears; the More button lists its own selected tags and its ✕ clears only those.
- Right-click (long press on touch): Open site ↗, Copy link. Search's "Show in Trove" scrolls to the tile and pulses a ring.

## The capture script

`node scripts/capture-component.mjs` (or `npm run component -- …`, which adds `--gpu`).

- `--url`, `--selector <css>` (+ `--index n`, `--up n`, `--solo`, `--zoom f`) or `--clip x,y,w,h`; `--ratio w:h`; `--pad px`; `--seconds n` (0 = still); `--prep "<js>"`; `--hide "<css>"`; `--css`; `--wait ms`; `--hover <css>`; `--click "<css>@1,2.5,4"`; `--orbit r` (pointer circles the stage centre); `--shrink f` (scale the result inside its corner colour); `--viewport WxH` (default 1280x800; app-style pages such as Bencho's bench and MetalForge lay out from the viewport height, so pass 1280x900 to match a 900-tall probe); `--dark`; `--headed`; `--verbose`.
- Why it is built this way: Playwright's recorder and the CDP screencast only give 1× frames, so frames are taken one by one with `Page.captureScreenshot` under CDP virtual time (`Emulation.setVirtualTimePolicy`, 1/30 s per frame), which gives true 2× frames at an exact 30 fps however heavy the page. `--gpu` launches the full Chromium (`channel: 'chromium'`) with `--use-angle=metal`; SwiftShader took ~3 minutes for 6 s of OrbKit, Metal takes ~10 s.
- CDP screenshot clips are in page coordinates: the script adds `scrollX/Y`.
- Output: `public/components/<slug>.mp4` (H.264, 800px wide, crf 23) and `<slug>.webp`; it prints the `media:` line. Heavy clips (Motion, Holo, Particle) were re-encoded at crf 29–30 afterwards.

Exact commands used for the current clips are in the commit messages and the README; the notable ones:

```
--url https://orbkit.zzzzshawn.cloud/ --selector canvas --index 2 --up 2 --solo --ratio 1:1 --seconds 6
--url https://libraries.dev/beam --prep "window.scrollTo(0,300)" --clip 764,530,344,44 --pad 48 --ratio 2:1 --seconds 6
--viewport 1280x900 --url "https://bencho.dev/?c=card-swap&theme=light" --clip 290,270,370,400 --pad 50 --ratio 1:1 --seconds 8 --shrink 0.7
--viewport 1280x900 --url "https://bencho.dev/?c=rolling-counter&theme=light" --clip 393,421,182,58 --pad 60 --ratio 16:10 --click ".dtl-stage .rct-btn[aria-label='More']@1,2,3,4.5" --seconds 6
--url https://shaders.paper.design/paper-texture --selector canvas --zoom 0.7 --solo --pad 65 --ratio 16:9 --seconds 0
--url https://libraries.dev/image --selector .image-gen-shader --up 1 --zoom 0.7 --pad 80 --ratio 1:1 --seconds 6
--viewport 1280x1200 --url https://metalforge.xyz/holo --selector canvas --solo --pad 0 --ratio 1:1 --orbit 0.35 --seconds 8
--url https://canvasui.dev/docs/components/particle-object --wait 4000 --prep "<remove the fixed newsletter popup>" --selector canvas --pad 0 --ratio 3:2 --orbit 0.3 --seconds 6
```

Highlight search is Bencho's own file (`media.bencho.dev/finds/sucodeee-highlight-search.mp4`, 1018×720) re-encoded to 800×566.

## The Visuals board

- A data section can list `images: [{ id, src, w, h, alt }]`; `defaultLayout.js` turns each into an image card (`picture:<id>`, `src` instead of an IndexedDB `imageKey`) inside the section's masonry. `mergeWithData` adds and removes them by id on load and never touches uploads, text or copies the visitor made. `CanvasItem` shows `item.src || images[item.imageKey]` and uses `item.alt`; deleting a picture never touches the image store.
- Image style now holds five pictures (`public/visuals/`): dot-hands 735×700, chromatic-flower 736×920, ascii-swimmer 736×1104, kyron-ruins 1200×933, kyron-posters 1200×933. The Visuals tab count reads 11 because it counts links.
- Verified: a fresh board builds the pictures; a saved board that still had the three old links swaps them for the pictures on load.

## Style names given for the Kyron images

Watercolour-and-ink capriccio of Greek ruins in the Grand Tour manner. Three-word names offered: Neoclassical Watercolour Brand, Grand Tour Fintech, Antique Ledger Modern, Classical Crypto Heritage, Sepia Temple Minimalism.

## Decisions the user made during the session

- "Just simple preview, don't make it hard": no subagent pipeline; one script, one capture per item. Saved as the `keep-it-simple` memory.
- Keep only OrbKit, then add items one by one with their tags.
- Multi-select tags narrow (all tags), not widen.
- Chips off the picture, into a foot row; media with its own corners; adaptive dark tiles.
- Grid cards without a description put the name at the bottom.
- Image style on Visuals: links out, pictures in.

## Verification done

Playwright scripts in the session scratchpad (not in the repo): tile geometry against media proportions, videos playing only on screen, reduced motion, right-click menu, tag filter and URL form, search reveal pulse, mobile single column, CLS logger (0 on the Components tab after the inset fix, 0.0001 on Bookmarks from the pill font swap), Visuals fresh and merged boards, no 4xx requests. `npm run build` passed after every commit.

## Still open

- ~~Push `7ce99bc` (Kyron pictures) to GitHub.~~ Done 25 October with everything after it.
- Card swap was shrunk after capture; the bench's faint blurred backdrop ends at the inner edge of the padding.
- MetalForge names no maker, so Holo sticker shows only the site chip.
- On narrow tiles a long creator name truncates (e.g. "Lorenzo Ca…" next to "Rolling counter"); the library chip keeps its name by design.
- Long-pending data decisions from earlier rounds remain untouched: React Aria docs URL, Godly → recent.design, Screenlane → pageflows.com, Scrnshts → screensdesign.com, cmdk → github.com/dip/cmdk, Phosphor owner page, Sonner README image.
- The root `README.md` edit and the `Performance Dashboard/` folder are the user's own uncommitted work and were left alone.

## Notes added 24 October 2026

- **State unchanged since 21 October.** No Trove code changed after `7ce99bc`. GitHub main is still `1253743` (the split of `2d0ab14`); `7ce99bc` is still unpushed. The dev server on 5194 was stopped on 22 October.
- **The component clips play faster than the real sites.** Learned while building the Dot Illustration video exporter: CDP virtual time freezes `performance.now` and `Date.now` but never fires `requestAnimationFrame` in headless Chrome. `capture-component.mjs` steps frames with CDP virtual time, so any clip whose motion runs on rAF timestamps advanced at the capture's wall-clock pace, faster than on the real site. The fix, if it matters: install an in-page clock before the page loads (replace `performance.now`, `Date.now` and `requestAnimationFrame`, step it 1/30 s per frame), as `Dot Illustration/scripts/export-video.mjs` does.
- **Frame size limit.** Node's built-in WebSocket drops a CDP message of a few MB. The capture script uses Playwright, so it is unaffected, but a raw-CDP script taking large screenshots should use `--remote-debugging-pipe`.
- The session log in the Code Explore root (`trove-session-2026-10-21.md`) became this file.

---

# Session log — 24 and 25 October 2026

All commits authored as Fahmi Auliya, touching only `trove/`. Times WITA (UTC+8).

## Commits, in order

| Time (24 Oct) | Commit | What it did |
|---|---|---|
| 18:03 | `28fce7b` | One navigation row, Logo \| Tabs \| Search: three dark pills side by side; the separate tabs bar is gone; content starts at 104px instead of 152px; search opens as one surface across the row; phones get round logo and search pills and a scrolling tabs track with faded ends. |
| 19:54 | `2c56d86` | Bookmarks replaced: Website Reference (8) and Image Tools (1) folders first, then 78 sites; tracking params stripped, tags normalised. Two Framer components added. Previews re-encoded lighter (see Previews). |
| 20:09 | `cf9e316` | Wild Week · Athens bookmark (tags Event, Scroll trigger; no tags were given). |
| 20:18 | `781ae9c` | Five Pinterest pins in Visuals; data pictures can carry a `url` (right-click › Open link). |
| 20:19 | `88f2f80` | Nine more pins (the first commit attempt only carried the images and was amended). |
| 20:26 | `73884b1` | Navigation as orb mark \| tabs pill \| search icon: no "Trove" text, no ⌘K hint, no pills around the mark and icon. `TroveOrb` gained a `tone` (dark tiles on the page, easing to white when search opens). |
| 20:35 | `7275821` | The owner's Visuals board saved as everyone's starting board; data rewritten to match it; frosted discs behind the mark and icon. |
| 20:38 | `665ea22` | The board's dot pattern keeps a 12–24px spacing at any zoom. |
| 20:40 | `4d40073` | Navigation in light liquid glass (see Navigation). |
| 21:32 | `652b220` | 27 pins (18 in Clean & Clear, 9 in Classic); sections matched by title; a grown section pushes the next one down. |
| 21:41 | `7c8f84c` | 14 pins in a new dark Tech & Data section. |
| 23:07 | `ea79079` | Visuals zooms out to 10% and loads light thumbnails. |

Pushed on 25 October: `git subtree split --prefix trove -b trove-main`, then `git push https://github.com/fahmiauliya/Trove.git trove-main:refs/heads/main`. Main moved `1253743` → `c816694`.

## Navigation

- One centred row, 36px tall (44px on phones): the orb mark in a round glass disc, the tabs pill, the search icon in a matching disc. Mark and icon are the same width, so the pill sits exactly in the middle.
- **`.glass` material** (in `styles.css`): `rgba(255,255,255,.58)` tint, `backdrop-filter: blur(18px) saturate(1.8)`, a 1px specular rim drawn by a masked `::after` gradient (bright top left and bottom right), an inner top highlight, a faint inner bottom shade, and a soft lift shadow. The blur is fixed on each element and never toggles.
- Tabs: labels `rgba(17,17,17,.72)`, dark on hover and when active; the active tab sits on a bright white lens (`rgba(255,255,255,.78)` with its own highlight and shadow) that slides 200ms.
- The orb is 26px with `tone="dark"` on the page (near-black tiles, alpha 0.18–1) and eases to white tiles (~180ms) when search opens. The search icon is 18px; ⌘K stays in its label and tooltip.
- Search still opens on the row: the dark results surface spreads across it and extends down, the tabs and icon fade, the mark's glass clears, the field starts 39px in.
- Phones: the tabs track scrolls with masked fading ends, counts hidden, the thumb re-measures when tab widths change.
- Offsets that depended on the old two-row header were moved: body padding 104px (96 on phones), tag chip, scroll fade (88px), folder scroll offset, the Visuals canvas's top safe area (80).

## Bookmarks and Components

- Bookmarks tree: folders `website-reference` (Saaspo, Toools icon libraries, Motion, Variant, Base Brand, Anime.js, LobeHub Icons, GSAP) and `image-tools` (Tooooools) at the top, then the sites in the order given, ending with Wild Week · Athens. Tags were normalised: "scrol trigger" → Scroll trigger, "3d" → 3D, "Insfrastructure" → Infrastructure, "playfull" → Playful. Names were written by hand from the sites.
- Components gained Gradient border button (framer.university) and Conic animation (Framer marketplace), shown with screenshots, tags Button and Gradient.

## Previews

- `scripts/capture-previews.mjs` now saves each preview at a locked height of 300px with the width following the image (480 × 300 for a screenshot), WebP q70. The folder went from 1.8 MB to 1.1 MB (mean 7.8 KB); the whole Bookmarks tab scrolled to the end loads 87 previews, 695 KB.
- When the browser is turned away (bot check, timeout) the script downloads the site's own `og:image` / `twitter:image` at the same height.
- Bad captures replaced by hand: share images for Who is Ricky, Amaterasu, Igloo, RXK Studio, Active Theory, Kode Immersive and Function Health (loader screens, blank pages, "browser not supported", an enter gate, a cookie banner); Cartier, 8bit and Luzia Conzeta re-captured with Google Chrome on the GPU and a 9s wait (Cartier after accepting its cookie dialog). The 14 removed bookmarks' previews were deleted.

## Visuals board

- **Pictures from Pinterest.** For each pin, the page's `og:image` (a 736px image) is rewritten to `i.pinimg.com/originals/…` for the full size, saved as `public/visuals/pin-<id>.webp` (1000px wide max, q80) and listed in its data section with `w`, `h`, a written `alt` and `url: https://www.pinterest.com/pin/<id>/`. Pins already on the board are skipped. 55 pins so far.
- **Sections in the data:** Classic (lilac) 14, Clean & Clear (paper) 24, Tech & Data (ink) 14, Image style 8. The Fonts, Colors and Illustration style links were removed with their previews when the owner removed them from the board. The Visuals tab counts links plus pictures.
- **Saved starting board.** `src/data/visuals-board.json` is the owner's board, read from their browser: Chrome's Profile 2 holds the dev site's storage; its `Local Storage` folder was copied to a scratch profile and read with a headless Chrome (`launchPersistentContext`), never touching the real browser. Section ids were renamed to `section:classic` and `section:clean-clear`. `startingBoard()` in `defaultLayout.js` gives every new visitor (and Reset canvas) this board, merged with the data.
- **Merging new data into a board** (`mergeWithData`): a picture goes into the board section with the same id or, failing that, the same title; a missing section is made under everything, in the column of the lowest section; afterwards any section that a grown section runs into moves down to the default gap (`pushApart`).
- **Dots:** spacing on screen stays between 12 and 24px at any zoom (`dotStep`), anchored to the board.
- **Zoom:** 10–200%; the buttons and ⌘± step 5 points below 30%, 10 above.
- **Thumbnails:** `npm run thumbs` (`scripts/visual-thumbs.mjs`) makes `public/visuals/thumbs/<name>.webp`, 400px wide, q70. The board shows a thumbnail until a picture is drawn wider than about 380 device pixels (about 75% zoom on a 2× screen), then the full file. Zoomed out, the board loads 0.67 MB of pictures instead of 4.28 MB.
- Board edits stay in the visitor's browser; the owner asks for them to be saved to the code when wanted.

## Decisions the owner made

- Answers should be short and simple (saved as the `answer-simply` memory).
- Bookmarks folders first, the rest after; previews light, with a locked height and a free width.
- The brand is the orb symbol alone and search a bare icon, then both and the tabs in polished Apple-like glass rather than solid grey.
- Pictures are grouped by style on the board; board arrangement is saved to the code only on request.

## Gotchas found

- Pinterest pages also contain Pinterest's own logo on `i.pinimg.com`; take the `og:image` meta, not the first image link.
- Pinterest refuses bursts of parallel requests; fetch one pin at a time with a short pause and retries.
- `sips` can't write WebP and this ffmpeg build has no `drawtext`; contact sheets are made with sharp.
- A shell `&&` chain kept going after a failed data step and committed only the images; the commit was amended.
- The old dark pill style carried the border radius; the glass class needs its own `border-radius`.

## Verification done

Playwright scripts in the session scratchpad: navigation geometry (pill centred within 1px), hover, search open and close with focus returning to the icon, phones; the Bookmarks tab fully scrolled with no placeholders and no fallback requests; fresh and owner boards loading the same sections and counts; Open link opening the pin; zoomed-out and zoomed-in picture sources; `npm run build` after every commit; a fresh clone of the pushed repo installs and builds.

## Still open

- Save the owner's newest board arrangement (Avatar section) to the code when asked.
- Commit this file if it should live in the repo.
- Component clips captured with CDP virtual time may play faster than the real sites (see the 24 October note above).
- Still in the data and still undecided: cmdk (`github.com/pacocoursey/cmdk`, now `github.com/dip/cmdk`), Phosphor's owner page (`github.com/phosphor-icons`), Sonner's README image. The Godly, Screenlane, Scrnshts and React Aria questions are moot: those items were removed.

---

# Session log — 7 December 2026: Save to Trove extension

- **Bookmarks tree moved** from `src/data/references.js` to `src/data/bookmarks.json` (same shape; `references.js` imports it), so a tool can edit it as JSON. The site looks the same.
- **`extension/`**: a Manifest V3 Chrome extension for the owner. The popup is the designer's mockup (Trove tokens, Geist bundled, glass only on the two top-bar discs, gear for settings) with the product owner's two changes: a real gear icon and subfolders reachable from the folder chip row (chevron in, back chip out). States: Ready, Saving, Saved, Already saved (edit and Save changes), errors (connection: Try again; token: Fix token), first-time setup, and the options page.
- **Saving** is one commit through the Git Data API (blobs, tree, commit, update ref; re-planned if the branch moved) carrying `public/previews/<slug>.webp` and the JSON. It runs in the service worker, so Esc during a save doesn't cancel it. Token: fine-grained, Trove repo only, Contents read and write, kept in `chrome.storage.local`.
- **Site:** `?show=<bookmark id>` with a `#bookmarks/…` hash scrolls to that card and pulses it (the extension's "See it in Trove").
- **Learned:** in the popup, reading back an encoded Blob (`OffscreenCanvas.convertToBlob` then `blob.arrayBuffer()`) can stall while the popup window opens; `canvas.toDataURL('image/webp', 0.7)` gives the base64 directly.
- **Tests:** `npm test` (unit, fake GitHub) and `npm run test:e2e` (the extension loaded unpacked in Playwright's Chromium, every state, screenshots).
- **No setup step (later the same day):** the extension reads `extension/config.local.json` (`{ "token", "repo", "branch" }`, git-ignored, made by hand on the owner's Mac) and opens straight on Ready; its values win over the options page, which stays as the fallback. `npm test` and a pre-commit hook (`.githooks/`, set by `npm install`) refuse any commit holding a GitHub token or that file.
