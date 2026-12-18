# Trove

A free website that lists design references as a grid of screenshot cards. Four tabs (Bookmarks, Components, Open Source, and Visuals, locked for now), search, a random pick (⌘E) and a request form (from the search dialog's empty state). The Bookmarks tab works like Chrome bookmarks: folders inside folders, opened on the same page. The look follows the Figma file Portfolio 2026 (frame 559:21211): one centred navigation row in light liquid glass (`.glass`: a 58% white tint over an 18px backdrop blur with 1.8× saturation, a 1px specular rim lit at the top left and bottom right, an inner top highlight and a soft lift shadow): the orb mark in a 36px glass disc, the tabs pill with dark labels and a bright white lens sliding behind the active tab, and the search icon in a matching disc, so the pill sits exactly in the middle (on phones the discs are 44px and the tabs scroll with faded ends), a 14px title and paragraph, gray tiles with the screenshot at 75% of the width, and a one-row footer.

Built with React + Vite, plain JavaScript and one CSS file. No backend.

## Run it

```sh
npm install
npm run dev
```

Open http://localhost:5194/. To make a production build: `npm run build` (output in `dist/`).

## Add or change content

Everything lives in `src/data/references.js`, except the Bookmarks tree (`src/data/bookmarks.json`), the Components sections (`src/data/components.json`), the Open Source sections (`src/data/open-source.json`) and the Visuals sections (`src/data/visuals.json`). Those four are JSON in the same shape, so the bookmark extension and the Trove Mac app can commit to them. The comment at the top of `references.js` shows the shape.

- **Add a picture to the Visuals board:** the easiest way is the extension: hover any big image in Chrome and press the Trove button in its corner (or right-click → Add to Trove Visuals, or Option-click it). It saves a 480px WebP to `public/visuals/` and lists it in the Inbox section of `src/data/visuals.json`, with optional tags. By hand: drop a WebP (up to 1200px wide) in `public/visuals/` and list it in the section's `images` in `src/data/visuals.json` with a stable `id`, its `w`/`h`, an `alt` line and optional `tags`.
- **Add a reference** (Components, Open Source, Visuals): find the tab and section, then add a line like
  `{ name: 'Site', url: 'https://example.com', description: 'One short line.', tags: ['Tag', 'Tag'] }`. Components items can add `logo`, `creator` and `media` (see the Components section).
  `tags` is optional: 2 or 3 short words shown as chips at the top of the card. Clicking a chip filters the tab by that tag (the filter also lives in the URL as `?tag=gallery`).
- **Add a bookmark or folder** (Bookmarks tab): the easiest way is the extension (see "Save to Trove" below). By hand: the tab holds a `children` tree instead of sections, in `src/data/bookmarks.json`. A folder is `{ type: 'folder', id: 'awards', name: 'Awards', children: [ … ] }` and a bookmark is `{ type: 'bookmark', id: 'awwwards', name: 'Awwwards', url: 'https://…', tags: ['Tag'], thumbnail: '/previews/my.jpg' }` (`thumbnail` optional, like `image`). Folders nest at any depth. Ids appear in the URL (`#bookmarks/galleries/awards`), so keep them short and unique inside their folder. Bookmark cards show one tall picture, the name and the page type: no tags (they live in Filters) and no description.
- **"New" chip:** add `added: 'YYYY-MM-DD'` to an item. For 14 days after that date the card shows a "New" chip. Leave it out on older items.
- **Bookmarks v2 fields** (both optional, both written by the extension): `pageType` is one of `landing, portfolio, blog, ecommerce, about, career, sign-up, pricing, case-study, blog-post, product-listing, product-page, other` (`src/lib/bookmarkFilters.js`); a bookmark without one shows only under All and Other. `sections: [{ src, at, w, h }]` holds the top capture (`at: 0`) and up to two lower parts of the page (`at` is the share of the page height), stored as `public/previews/sections/<slug>-<n>.webp` at 720 × 450. `tall` is the card's picture: one 960 × 1440 WebP of the top of the page, `public/previews/<slug>-tall.webp`. It is read loosely (`'/previews/x-tall.webp'`, `'x-tall.webp'`, `{ src }` or `true` for the usual path; `src/lib/bookmarkPicture.js`). The card is 2:3 and always shows the page from its top: the tall picture, else the top capture and sections one under the other, else the older preview, each at full width and never zoomed; a picture that fails to load gives way to the next, and with none it says "Preview not available". A card never shows a grey gap: below a picture shorter than the card, the rest takes the page's bottom-edge colour, `edge: "#rrggbb"` from the data or else sampled from the picture's last rows in the browser. `trimmed: true` (empty bands cut from the capture) needs nothing on the site. Cards have no "New" chip. Filters live in the URL: `?type=landing&tags=grid,clean&sort=oldest` (an older `?tag=` link still works), and Esc turns off the filter added last.
- **shadcn/ui (Bookmarks tab only):** components live in `src/components/ui` (plain `.jsx`, added with `npx shadcn@latest add <name>`; `components.json` has `"tsx": false`). They use Trove's icons from `src/components/Icons.jsx`, not lucide. Tailwind is loaded only by the Bookmarks view (`src/styles/bookmarks.css`): no preflight reset, all of it in the `tw` cascade layer so Trove's own styles win, only `src/components/ui` scanned for classes, and shadcn's colours and radii mapped to Trove's tokens. After `shadcn add`, check the new file imports `cn` from `@/lib/utils` and swap any lucide icon for a Trove one.
- **Add a section:** inside a tab's `sections`, add `{ id, title, description, items: [] }`. The label and count appear automatically. The section `description` is kept in the data but is not shown on the page.
- **Add a social link:** add to `socials`. Allowed ids: `x`, `linkedin`, `instagram`, `threads`, `website`.

Tab counts, section counts, search and the random pick all read from this file. Nothing is hard-coded.

## What's new (/whats-new)

A timeline of what changed, newest first, with chips for All, Bookmarks, Components, Open Source and Site (`?kind=site`). Each entry has its own page at `/whats-new/<id>` with a back link and the next older entry (`vercel.json` sends these paths to the app). "What's new" sits after About Trove on the returning-visit intro line ("See what's new" under the intro on a first visit) and in the footer. A blue dot follows the link until the visitor opens the page; the newest entry date they have seen is kept in `localStorage` (`trove:whats-new-seen`), so the dot comes back when a newer entry is added. Without storage the dot always shows.

**Add an entry:** add an object to `src/data/updates.json` (order inside one date is kept; the newest date goes first on the page):

```json
{
  "id": "short-unique-id",
  "date": "2026-12-08",
  "kind": "bookmarks",
  "title": "3 new bookmarks",
  "text": "One or two short lines in simple words.",
  "bookmarks": ["linear", "otaku-desu"],
  "link": { "label": "See all in Bookmarks", "to": "#bookmarks" },
  "source": "the commit or PR it comes from (not shown)"
}
```

- `kind`: `bookmarks`, `components`, `open-source` or `site`. `date`: the day it went live on `main`.
- Pictures, one of: `bookmarks` (bookmark ids from `bookmarks.json`; their names and pictures come from the data), `components` (component names as in `components.json`), or `pictures: [{ "src": "/whats-new/x.webp", "w": 960, "h": 600, "alt": "…" }]` for screenshots. Screenshots of Trove are 960 × 600 WebP at quality 70 in `public/whats-new/`; `node scripts/whats-new-shots.mjs` retakes them (add a new one to its list). Phones get a 720px copy, like the other pictures.
- `link` (optional): `to` is a tab hash (`#components`, `#open-source`, …), or `"action": "search"` to open search.
- `npm test` checks every entry: unique id, real date and kind, and that its bookmarks, components and pictures exist.

## The Bookmarks tab

- **Folders:** the top level shows folders first, then loose bookmarks. Clicking a folder swaps the grid at once (subfolders first, then its bookmarks) and a breadcrumb above the grid (Bookmarks / Galleries / Awards, every part clickable) shows where you are. The URL hash carries the path (`#bookmarks/galleries/awards`), so the browser back button and a refresh land in the same folder. The old `#websites` hash redirects to `#bookmarks`. The tab count is every bookmark in every folder.
- **Folder card:** the same box and parts as a link card: a 24px chip row ("Folder" with a 12px icon, and the count), the folder artwork from the Figma design (Portfolio 2026, node 559:21238: a gradient back panel with a slanted tab and two slots, a white sheet peeking out, a translucent front panel cut to the folder's front shape, and a soft shadow) exactly as wide as a link card's screenshot and in the drawing's own proportions (253.5 × 201.64, never stretched; a dev check warns if the width or ratio drifts), then the name and "Folder · 6 bookmarks". Folder cards are therefore taller than 16:10 link cards: a grid with folders gives every card the folder's image-area height and centres the screenshots in it, so rows and text line up; grids without folders keep the 16:10 area. Hover only tints the card; nothing in the artwork moves.
- **Search:** see the Search section below.
- **Cards:** every card in a grid has the same box: 16px padding all around, a 24px tag row (kept even without tags), a fixed 16:10 image box 12px below it, the name 12px below that and, when there is one, a line 2px under the name (the description, or where the item lives); without it the name sits at the bottom and the image area takes the room, the screenshot centred in it. Hover only moves the image inside its box, the name underline, the background and a pre-rendered shadow layer. Images seen once in the session paint at once; new ones fade in after decoding; a folder's screenshots preload on hover or focus and the top-level folders' in idle time. `scrollbar-gutter: stable` and a metrics-matched fallback face for Geist keep the page still. In development a layout-shift logger prints every shift and the running CLS to the console (`window.__cls`).
- **Tag filter:** picking a tag on a bookmark card lists every bookmark in the tab with that tag from all folders in one flat grid, in folder order (a folder's own bookmarks, then its subfolders), with "Bookmarks / #Tag ✕" and the count above and "in Galleries / Awards" under each name; another tag replaces it, the active tag or the ✕ clears it and returns to the folder you were in, and the tag lives in the URL as `?tag=slug`. A right-click (long press on touch) on a card offers Open folder (goes to the card's folder, clears the tag, scrolls to the card and pulses a 2px ring), Open site and Copy link.
- **Tag pills:** every state (default, hover, selected, selected + hover, keyboard focus) uses the same 22px box with a 1px border; only the colors change, over 150ms, so toggling never shifts the layout.

## Preview images

Each card shows a screenshot of its site. The images are made automatically.

1. Install Chromium once: `npx playwright install chromium`
2. After adding links, run `npm run previews`. It opens each new site, takes a screenshot and saves it as `public/previews/<slug>.webp` at a locked height of 300 px with the width following the image (480 × 300 for a screenshot), WebP quality 70: about 8 KB each, sharp at 2× in a card. Existing images are skipped. When a site turns the browser away (a bot check or a timeout), the script downloads the site's own share image (`og:image` / `twitter:image`) instead, at the same height.
3. `npm run previews:force` retakes every image.

The file name is the URL without `https://` and `www.`, with everything that isn't a letter or digit turned into `-`. Example: `https://www.awwwards.com` becomes `awwwards-com.webp`.

Some sites block automatic browsers with a bot check. The script refuses to save the check page and reports `✗ name: blocked by a bot check`. For those:

1. Try again with your installed Google Chrome in a visible window, which passes most checks:
   `npm run previews -- --headed --only lapa-ninja,saaspo-com` (slugs are the file names without `.webp`).
2. If a site still blocks, drop your own 16:10 image in `public/previews/` with the same file name, or set `image: '/previews/my-image.jpg'` on the item in the data file. A screenshot of the page in the Wayback Machine works well for this.

Ad and tracker requests are blocked during capture so banners don't end up in the images.

If a local image is missing, the card falls back to the thum.io screenshot service (free, limited to about 1,000 loads a month), and after that to a gray placeholder with the favicon and domain. The step that worked is remembered per item, so failed images are not requested again.

**GitHub repos** (`github.com/{owner}/{repo}`) don't get a screenshot. The script asks the GitHub API for the README and uses its first real showcase image (at least 600px wide, wider than tall); if there is none it uses the repo's social preview. The result is saved uncropped and listed in `public/previews/manifest.json` with its source (`readme` images are shown cropped to 16:10, `social` cards are shown whole). The API allows 60 requests an hour without a token; set `GITHUB_TOKEN=ghp_…` in the environment to raise that. Owner-only links such as `github.com/phosphor-icons` keep a screenshot, and the log suggests the likely main repo.

Commit the generated images so the live site serves them as normal files.

**Loading.** Only the first cards of a grid load at once; every other picture (and each Components clip) is requested when its card comes within 400px of the screen (`src/lib/nearView.js`), and its box keeps its size until then, so nothing moves. On phones only the first card asks for a high fetch priority. Phones with a 2× screen (or less) get a 720px-wide copy of the tall Bookmarks pictures, the Open Source screenshots and the Components posters: `npm run build` writes them to `dist/sm/<folder>/<name>.webp` (the dev server makes them on request), nothing to commit (`src/lib/phoneImage.js`, `scripts/lib/phone-images.mjs`). Desktops, tablets and 3× phones load the full files as before.

## A bookmark's page (/bookmarks/&lt;id&gt;)

Clicking a card opens the bookmark's own page (`/bookmarks/<id>`; `vercel.json` sends these paths to the app). It follows the Figma pages "Bookmark page v2" and "Bookmark page v2 · Phone + states". The v2 top bar sits at the top (Back on the left, Donate and Submit on the right) and the tabs and search float at the bottom, as on the Bookmarks home. Back (the button, the browser's back or Esc) returns to the grid at the same scroll spot and filters, with a brief ring on the card.

- **The head (800px column):** the name, then the site and the saved date ("linear.app · Saved Dec 7"); Copy link (copies the page's link, "Link copied") and Visit site (the site in a new tab); the Note switch on the left and the page type and tags on the right as chips (each opens Bookmarks filtered by it). On phones everything stacks: the buttons under the name, the chips under the switch.
- **The picture:** the top of the page in a 4:5 box (the tall 960 × 1440 capture at full width), fading out at the bottom under "See full page". A grey box while it loads; a failed one shows the cards' "Preview not available".
- **The full view:** "See full page" (or a click on the picture) opens the whole capture on a dark page, 960px wide (edge to edge on phones), with the site's icon, name and domain, Visit site and Close at the top. Esc or Close closes it and the focus returns to "See full page".
- **Notes:** `notes: [{ id, text, date, x, y }]` on the bookmark in `src/data/bookmarks.json`; x and y are the spot in % of the tall picture. The Note switch (shown when there are notes, or for the owner) shows the note cards above the picture, the extension's note first, and the pins on the picture, which is then shown whole. A pin opens its note in a card next to it (above the bar on phones) with previous/next through the pins; a pinned note's number jumps to its pin. `?note=2` opens the page with the switch on at pin 2 (search's "In your notes" does this).
- **Owner only:** with the switch on, adding (click a spot, type, ⌘↵), editing and deleting (at once, with Undo for 5 s) need the Save to Trove extension in the browser (see below); everyone else reads. Changes show at once for the owner (kept in this browser until the site has rebuilt) and for everyone about a minute later. In development `?owner=1` shows the owner's view without the extension (changes stay in the browser).

## Save to Trove: the bookmark extension

A Chrome extension for the owner only. On any website, click its button: the popup (Extension v3) shows the page's screenshot, a **Note** toggle (off by default; on, it opens a note box of up to 50 characters, saved on the bookmark) and **Save**. Nothing else is asked: the name is the page title, the folder is the last one used (the top level the first time) and the page type is guessed from the address. Save (or Enter) fills the button while saving, then it reads Saved, a Saved badge sits on the picture and the popup closes after a second. Save makes **one commit** to this repo through the GitHub API: the screenshot as `public/previews/<slug>.webp` (480 × 300, WebP quality 70, the same slug rule as above) and the new entry in `src/data/bookmarks.json` with `added: today`, so the card shows the "New" chip. The popup also sends the page's type (guessed from the address) and one tall picture of the top of the page in the card's 2:3 shape (`public/previews/<slug>-tall.webp`, 960 × 1440 WebP at quality 75, from 1440 × 2160 CSS px of page), saved in the entry as `tall`. It scrolls the page slowly first so lazy images and scroll-in animations are drawn, then takes it one screen at a time (Chrome allows about two captures a second), with fixed and sticky elements only in the first screen and scrollbars hidden, and puts the reader back where they were. A page that keeps the window still and scrolls its own container is scrolled through that container (the largest scrollable element). A picture that comes out blank is taken again when you save, and left out if it stays blank; one with a large empty band (content that had not drawn) is taken once more, slower. Cookie and consent banners (OneTrust, Cookiebot, Didomi, Usercentrics and the like, or any fixed bar, modal or toast about cookies with an accept, reject or close button) are hidden with CSS while capturing, never clicked, and brought back afterwards (`extension/lib/page.js`). `npm run test:timing` measures a save against the fake GitHub. Vercel rebuilds from `main` and the bookmark is on the live site about a minute later. There is no database and nothing to edit by hand.

- **Already saved:** the popup compares URLs without `https://`, `www.`, the trailing slash, the `#hash` and `utm_` parameters. A site that is already in Trove opens with "✓ Already in Trove · saved 6 Dec" and **Open in Trove ↗** under the note box, and the button reads **Update**: it saves today's screenshot, tall picture and note on that entry in one commit instead of adding it twice.
- **Loading screens:** if the screenshot is almost one flat colour (99 % of its pixels within a few shades of the most common colour, as on a site's loading screen), the popup waits 1.5 s and takes it again, up to 3 tries. If it is still flat, the last one is kept with a note on it ("Looks blank, the page may still be loading.") and a **Retake** button: one click (or Enter on the focused button) takes a fresh screenshot of the tab, and the note goes once it is no longer flat (the old screenshot crossfades to the new one); if it is still flat the note changes to "Still looks blank. Try again in a moment."
- **Folders:** the chip row scrolls sideways; a chevron on a folder that holds folders steps into it, and the back chip steps out. "+ New" makes a folder (created by the save). The last folder used is picked next time.
- **The check on the icon:** once a page is saved (or a popup finds it already in Trove), that tab's Trove icon shows a small dark check and its tooltip reads "Saved to Trove" (`extension/icons/saved-16.png`, `saved-32.png`, made by `npm run icons:saved`). The extension can't see where a tab goes (it has no "tabs" permission), so the check comes off when that tab loads another page, and comes back when the popup is opened on a saved page.
- **Keys:** Enter saves (also in the note), ⌘ Enter always saves, Esc closes. Closing the popup while it saves doesn't stop the save, even straight after pressing Save; the tab's icon gets the check when it lands. A save that did not reach GitHub keeps a ! on the toolbar button (its tooltip names it) and shows a notification until it is saved; open the popup on that page to see why, with Try again.
- **Note (optional):** an "Add a note (optional)" box under the tags. Empty, Enter still saves at once; typing grows it to three lines (280 characters at most), Shift+Enter starts a new line, Enter saves and the button reads "Save with note". The note goes into the same commit as the bookmark's `notes`, with no spot on the picture: the bookmark page lists it first, with a pen icon, and the owner can place it later.
- **Open in Trove** (after a save, or on a bookmark already in Trove) opens the bookmark's own page, `https://trove-collection.vercel.app/bookmarks/<id>`. Straight after a save it adds `?new=1`: until Vercel has rebuilt (about a minute) the page says "Adding this bookmark… refresh in a minute" instead of "not found".
- **Notes from the site:** the content script `extension/trove-page.js` runs only on the Trove site and a local dev server (`127.0.0.1`, `localhost`). It tells the bookmark page that this browser is the owner's (a token is set) and passes the page's note changes to `extension/lib/notes.js`, which commits them with the token. The token never reaches the page.
- **Visuals: the Trove button on images** (`extension/visuals-hover.js`, `extension/lib/visuals-worker.js`, Figma "5 · Visuals · add an image from anywhere"). On any site, hovering an image of 200 px or more shows a small black disc with the Trove mark in its top-right corner (icons and avatars get none). Hovering the disc opens it to **Visuals · Inbox ▾** and a save button; the chip picks another section, or **New…** names one. Saving downloads the picture, shrinks it to 480 px on its longest side as a WebP at quality 0.7 with no metadata (about 16 KB), and commits the file to `public/visuals/` and its line to the Inbox of `src/data/visuals.json` as one commit. The pill then shows **✓ thumbnail Visuals · Inbox | Tags Undo**; **Tags** opens chips and an "Add tag…" field (Enter adds one, Enter on the empty field saves them; any number, none is fine). A saved image shows a check disc; hovering it offers **Edit** (its tags) and **Remove** (asks first). **Option-click** an image, or right-click → **Add to Trove Visuals**, saves straight to the Inbox. A site that refuses the download gets the visible part of the image from the screen (crop icon); offline, the picture waits in the extension (clock icon) and goes up when the connection is back. Everything is in a closed shadow root and the pill is always black. `npm run test:visuals` walks every state in Chromium against a fake GitHub (in the cloud: `TROVE_CHROMIUM=/opt/pw-browsers/chromium`).

### How to install the extension

1. **Load it.** In Chrome open `chrome://extensions`, switch on **Developer mode** (top right), click **Load unpacked** and pick the `extension` folder of this repo. Pin "Save to Trove" from the puzzle-piece menu so its button stays in the toolbar.
2. **Make the GitHub token** (once). It lets the extension write to the Trove repo and nothing else.
   1. Go to **https://github.com/settings/personal-access-tokens/new** (GitHub → your photo → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token).
   2. **Token name:** `Save to Trove`. **Expiration:** your choice (when it runs out, the popup says "GitHub didn't accept the token"; make a new one the same way).
   3. **Resource owner:** your account (`fahmiauliya`).
   4. **Repository access:** **Only select repositories**, then pick **fahmiauliya/Trove**. Only that one.
   5. **Permissions → Repository permissions → Contents: Read and write.** Leave everything else as it is (GitHub adds Metadata: Read-only by itself).
   6. Click **Generate token** and copy it (it starts with `github_pat_`). GitHub shows it only once.
   
   **Shortcut: the gh login token also works.** If this Mac is signed in to the GitHub CLI, run `gh auth token` in Terminal and use what it prints (it starts with `gho_`) instead of making a fine-grained token. Any GitHub token kind is accepted (`github_pat_`, `ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_`). Note that the gh token can reach every repo that login can, not only Trove.
3. **Give it the token: the easy way, a local file.** In the repo's `extension` folder, create a file named exactly **`config.local.json`** (next to `manifest.json`; `config.local.example.json` shows the shape) with:

   ```json
   {
     "token": "…your token (github_pat_…, ghp_… or gho_…)…",
     "repo": "fahmiauliya/Trove",
     "branch": "main"
   }
   ```

   Then press the reload icon on the extension's card in `chrome://extensions`. The popup now opens straight on the card, with no setup screen. `repo` and `branch` can be left out (they default to `fahmiauliya/Trove` and `main`). Values in this file win over anything saved on the options page. The file is git-ignored, and `npm test` plus a pre-commit hook refuse any commit that holds a token or this file, so it stays on this Mac.
4. **Or the fallback: the options page.** Without the file, the first click says "Connect Trove once": press **Open setup** (or right-click the button → Options), paste the token, leave Repository as `fahmiauliya/Trove` and click **Test and save**. "Connected to fahmiauliya/Trove" with the number of bookmarks means it works. That token is kept in this browser only (`chrome.storage.local`).
5. **Pick the branch.** `main` (the default) publishes: Vercel rebuilds the site from it. To try the extension without touching the site, use a test branch such as `bookmark-test` (it must already exist on GitHub): set `"branch": "bookmark-test"` in the file and reload the extension, or type it on the options page. Switch back to `main` when you're done.

If GitHub ever refuses the token (expired or revoked), the popup says "GitHub didn't accept the token" and, when it came from the file, names `extension/config.local.json`: make a new token as in step 2, put it in the file and reload the extension. The token is never written to the repo, to logs or into the page, and the extension only talks to `api.github.com`. To cut it off everywhere, delete it on the same GitHub page.

### Working on the extension

Plain JavaScript modules, no build step: `extension/popup.*` (the popup), `extension/options.*`, `extension/background.js` (runs the save, so closing the popup doesn't stop it) and `extension/lib/` (`core.js` the tree logic, `github.js` the Git Data API calls: blobs, tree, commit, update ref, retried if the branch moved, `image.js` the 480 × 300 WebP, `popup-view.js` what each popup state shows, `saved-icon.js` the check on the icon). `npm run test:popup` renders every popup state with the chrome APIs stubbed and saves screenshots (`--out <dir>`). After a change, press the reload icon on the extension's card in `chrome://extensions`.

- `npm test`: unit tests for the slug, URL matching, duplicates, the JSON edits, where settings come from (`config.local.json` present, missing, bad, winning over the options page) and the commit logic against a fake GitHub (no network). It also fails if any tracked file holds a GitHub token or `extension/config.local.json`.
- Token guard: `npm install` points git at `.githooks/`, whose pre-commit hook runs `node scripts/check-secrets.mjs --staged` and refuses a commit with a token or the local token file.
- `npm run test:site`: starts Vite on port 5196 and checks the site in Chromium: every selected chip passes 4.5:1 contrast (desktop and the phone Filters sheet at 360 and 390), `?tag=` becomes `?tags=`, Esc turns off the last filter, the hover actions stay 8px below the nav, nothing scrolls sideways on phones, the Visuals lock (tooltip, Coming soon page, no board, no search scope, all tabs fit at 360 and 390), the Open Source view switch being remembered (also with blocked storage), balanced Components columns with chips 12px in, and the intro and footer lining up with the grid.
- `npm run test:e2e -- --out <folder>`: loads the extension unpacked in Playwright's Chromium, opens real sites and walks every popup state against the fake GitHub, writing a screenshot of each state. Nothing is sent to GitHub.

## The Components tab

Components has a header row like Bookmarks (the title, "11 components" and a Most recent / Oldest menu: the newest `added` date first, and among the same date the one added to the data file later), a row of tag pills (All, the 10 most used tags, the rest under "More ▾"; the Bookmarks pill look; any number of tags can be on at once and a tile shows only when it has all of them, kept in the URL as `?tag=search,clean`; on phones the pills are one row that scrolls sideways) and under it a masonry of tiles, like a finds board. Each tile is **one component from the library**, captured on its own site: a short looping video when the component moves, a still when it does not. The media fills the tile edge to edge with 16px corners, on the colour it was captured on. A tile keeps its media's proportions, except media wider than 1.45:1, which sits whole in a fixed 5:4 tile (centred, or at the top with `anchor: 'top'` for a screenshot that fills its frame), so the chips land on the tile's colour and never on the component. Media captured on plain white takes `blend: true` and is multiplied onto the grey card colour. Two chips sit 12px from the bottom and side edges of every tile: **who made it** (avatar or initial and name, linking to their profile; without a creator, the site's logo and `site` name) on the left, and the **library's logo with the component's name** (linking to the site) on the right; the left one gives way first, both end in an ellipsis when the tile is narrow, and their tooltips name the domain. A dark colour gives dark translucent chips with white text. Right-click (long press on touch) offers Open site and Copy link; items added in the last 14 days get a soft "New" chip top-left.

Tiles are placed in code (4 columns from 1200px, 3 from 860px, 2 from 560px, else 1; 16px gaps) from the sizes written in the data file, so nothing moves while media loads: each tile first goes into the shortest column, then tiles move or swap between columns while that shortens the longest one, so no column ends more than about one tile below another. Videos play only while at least a quarter of the tile is on screen and the tab is visible; with `prefers-reduced-motion` they stay on their poster and play only while hovered. The poster is usually the video's first frame; Highlight search uses its own still (`highlight-search-still.webp`).

## The Open Source tab

A header row (the title, "16 projects" and a **Thumbnails / List** switch whose choice is kept in `localStorage` under `trove:os-view`; storage that is blocked just means it is not remembered), category pills (All and one per section with their counts; one at a time) and the sections. **Thumbnails:** big cards, 4 per row above 1024px, 2 on tablets, 1 on phones; the screenshot of the project's site or demo fills a 16:10 frame from its top (GitHub's page only when there is no demo; files are 960 × 600 WebP in `public/open-source/`, set as `image`), then the name with where it lives (GitHub or the domain), one line of description and up to three tags ("GitHub" and "Open source" are left out). A card alone in its row keeps the column's width, on the left. **List:** one row per project in a bordered box: a small picture, the name and line, the tags, the repo (`owner/repo`) or domain and an arrow. On phones the switch shows only its icons and the list drops the tags and the repo.

## The Visuals tab (locked)

Visuals is locked for now (`locked: true` on the tab in `src/data/references.js`). The tab stays in the bar, greyed with a lock (on phones only the lock, so all four tabs fit at 360px; below 460px the orb mark steps aside to make room), and hover, focus or a tap shows "Coming soon". The old `#visuals` link shows a Coming soon page with buttons to Bookmarks and Components; the board never renders, the 4 key does nothing, and search has no Visuals scope or results. The board's code and data are untouched (the canvas is loaded only when the tab is open): remove `locked: true` to open it again.

**Capturing a component** (needs Chromium once: `npx playwright install chromium`):

```
npm run component -- --url https://orbkit.zzzzshawn.cloud --selector canvas --index 2 --up 2 --solo --ratio 1:1 --seconds 6 --out orbkit
npm run component -- --url https://example.com/docs/card --clip 444,330,392,350 --pad 36 --ratio 1:1 --seconds 0 --out example
```

`--selector` (plus `--index`, `--up` to climb to the card around an element, `--solo` to hide everything else, `--zoom 0.7` to show it smaller with more room) or `--clip x,y,w,h` picks the component; `--ratio` and `--pad` shape the stage around it; `--shrink 0.7` scales the result down inside its background colour; `--click "<css>@1,2,3"` clicks at those seconds and `--orbit 0.3` circles the pointer for hover effects; `--seconds 0` makes a still. The script uses your GPU (`--gpu` is in the npm script) and takes every frame at 2x under virtual time, so a 6s video is exactly 180 frames at 30fps however heavy the page. It writes `public/components/<slug>.webp` (and `.mp4`, H.264, 800px wide) and prints the `media: { … }` line to paste onto the item: `media: { video, poster, w, h, bg }` or `media: { image, w, h, bg }`. `w`/`h` set the tile's proportions and `bg` is the colour shown behind it while it loads. Items without `media` show their 16:10 screenshot. Logos are 96px PNGs in `public/logos/`, avatars 64px WebPs in `public/creators/`.

## The Visuals canvas

(Locked for now, see above.) The Visuals tab is a full-screen board instead of a grid, under the floating navigation row. Its content comes from the data file: each data section can list links (`items`) and **pictures** (`images: [{ id, src, w, h, alt, url }]`, files in `public/visuals/`, `url` the source such as a Pinterest pin, opened from the menu's Open link). Pictures appear as image cards, exactly like uploaded ones but served from the site, so every visitor sees them. The data holds three sections of pictures: Classic, Clean & Clear and Image style. The **starting board** is `src/data/visuals-board.json`, a saved copy of the owner's board (sections, positions, loose pictures); a visitor without a board of their own gets it, plus any data link or picture not on it, placed in its section. To update it, the owner arranges the board in their browser and asks for it to be saved to the code. The bars sit at the bottom: tools in the middle (+ Section, + Text, Upload image; they switch to the selection's controls while something is selected), the Sections list and zoom on the right, and an "i" button on the left with credits, social links, shortcuts and the board backup.

- **Move around:** scroll, hold Space and drag, or drag with the middle mouse button (one finger pans on touch). Pinch or ⌘/Ctrl + scroll to zoom (10–200%; the buttons step 5 points below 30%, 10 above). Data pictures load a 400px thumbnail from `public/visuals/thumbs/` (made by `npm run thumbs`) until they are drawn wider than about 380 device pixels, then the full file. The zoom bar has −, +, a snap-to-grid toggle and fit-to-content.
- **Select:** click, Shift + click, drag on empty space for a box (Shift + drag adds to the selection; a box that touches a section takes the section, not its cards), ⌘/Ctrl + A. The selection is drawn in the neutral text color: a 1.5px outline 4px outside the item that follows the item's corner radius, with the resize handles centered on its corners; sections stroke their own shape. Drag to move, handles to resize, arrow keys to nudge (Shift for 8px). Hold ⌘/Ctrl to drag without snapping.
- **Add:** "+ Section" adds an empty section below the last one and lets you name it. "+ Text" adds free text (double-click to edit, Enter for a new line, Esc to finish; filled or transparent background, color, S/M/L/XL, weight and alignment from the selection bar; drag a side handle to set a wrap width). "Upload image" adds images as white moodboard cards (also drag files onto the board, or paste). PNG, JPG, WebP, GIF and AVIF up to 10MB, 20 per drop; images are scaled to at most 1600px and stored as WebP. Inside a section, image cards flow in a masonry grid. Right-click an image for Add ribbon (then Edit text, Status, Side and Remove ribbon), Duplicate, Copy and Remove.
- **Sections:** the cards live inside colored sections laid out in a column. Each section sizes itself to its cards (32px padding, 280px cards, 24px gaps, up to 4 per row); drag its side handles to change the number of columns. Drag a card or image into a section's body to file it where the ghost shows; drag it out to remove it. "Tidy up" re-grids the contents, "Collapse" shrinks the section to its tab, and the menu also offers 8 colors, 4 tab sizes, the tab side, duplicate and delete (which can keep the items). The Sections button in the zoom bar (or ⌘J) lists every section; pick one to jump to it. The tab hugs its name; only a name wider than the section itself is cut with an ellipsis. Free text and images are kept clear of the sections.
- **Ribbons:** an uploaded image can carry a bookmark ribbon with up to 3 short lines (4, 8 and 8 characters) and a status: Saved (grey), Inspiration (blue), To review (yellow) or Favorite (red). Right-click the image, use the ribbon button in the selection bar, press R, or double-click the ribbon to edit it. The "i" popover can dim every image that doesn't have a chosen status.
- **Phones:** the options open as bottom sheets. Tap an item to select it, then drag to move it; one finger on empty space pans, two fingers pinch, and a long press opens the options.
- **Arrange:** the toolbar at the bottom and the right-click menu offer Edit, Duplicate (⌘D), Copy (⌘C), Open link, Bring to front (⌘]), Send to back (⌘[), Align and Distribute, Lock (⌘L) and Remove (Delete or Backspace; Esc deselects). ⌘V pastes the copied items (the right-click menu on empty space pastes them there), and Option + drag duplicates: the original stays and the copy follows the pointer. A copy of a card or image that lives in a section goes into that section's grid right after its original and the section grows to fit; a free copy lands 16px down-right of its original. Shortcuts stay off while you type in a field or edit text. ⌘Z / ⌘⇧Z undo and redo.
- **Saving:** every change is saved in the visitor's own browser 300ms after the last edit (layout in localStorage under `rooted:visuals-canvas:v5`, uploaded images as bytes in IndexedDB so they come back after a refresh or a tab switch). A small "Saved" note right of the tool bar reads "Saving…" while a save is pending. Older layouts (v1 to v4) are converted on first load.
- **Backup:** the "i" popover has "Export board" (downloads `trove-board-YYYY-MM-DD.json` with the layout and the uploaded images as data URLs) and "Import board" (replaces the current board with a backup after a confirmation). Other people don't see those changes. "Reset canvas" in the right-click menu on empty space restores the default. If the data file gains or loses a Visuals link or picture, the board picks that up on the next load without touching text, uploaded images or copies the visitor made.

## Search

Open it with the search icon, ⌘/Ctrl + K, or `/` (when not typing in a field). The navigation row never changes size or position: the results surface paints the dark material across the whole row at once, the tabs and the search icon fade out (120ms), the orb eases from dark tiles to white ones (about 180ms) and stays, and the input (placeholder "Search Trove…") and a ✕ come in beside it. The results are the row extending downward as one surface: the pill's material stays on the top row, the rest is the pill's flat base color with a 1px light divider, and the hairline, shadow and bottom bevel run around the whole shape (18px top and 20px bottom corners). It is revealed with a `clip-path` from the top edge down (180ms) and hidden the same way (150ms); the tabs fade in place and the page dims behind. The shape is as wide as the row (about 620px) with a fixed `min(520px, 100dvh − 120px)` results height, so typing never resizes it. Inside, in light-on-gray styles: the scope chips row, the list (40px rows, the name with an ellipsis and the location on the right capped at 40%) and a 220px compact preview (a 196px-wide 16:10 image, the name, two lines and one white "Open" button); no preview under 640px. The list and the preview scroll on their own, the key bar stays at the bottom, and page scrolling is locked on `html` with `scrollbar-gutter: stable`, so nothing shifts sideways.

- **Scopes:** All · Bookmarks · Components · Open Source (· Visuals, while it is not locked), each with its number of matches. Tab / Shift + Tab cycles them. The default is All, or the current tab when you open search on Components, Open Source or Visuals.
- **Empty state:** Recent (the last 5 things opened from search or clicked on cards, kept in `localStorage` under `trove:recent`, with a Clear link), the top-level bookmark folders with their counts, the Visuals sections with a bordered color dot and their counts, and the 12 most-used tags. The first row is always highlighted, so the preview always shows something; with no results the preview shows the message, a "Did you mean …?" suggestion, the top tags and "Request it".
- **In your notes:** a group after Bookmarks for bookmark notes whose text matches (only the note's own text is searched). Each row shows the bookmark's name, then the pin number and the note (2 lines, 3 on phones) with the matched words underlined; the preview shows the part of the picture around the pin, "Note 2 · Landing", the whole note and "Open at note", which opens `/bookmarks/<id>?note=2`.
- **Results** are grouped Folders · Bookmarks · In your notes · Components · Open Source · Visuals · Tags, with an icon per type (favicon, folder, section color dot, "T" for canvas text, "#" for tags), the matching characters in medium weight with a soft underline, and the location (the folder or section) on the right in 12px. In the All scope each group shows 5 rows and a "Show all N in …" row that switches to that scope.
- **Matching:** lowercase, accents stripped, "-", "." and "/" ignored. Name ×5, tags ×3, folder or section ×2, description and domain ×1. Exact, then name prefix, word prefix, substring, then typo-tolerant (Damerau–Levenshtein: 1 edit for words of 4+ letters, 2 for 8+), so "awwards" finds Awwwards. Every word must match (AND). `#gallery` or a picked tag becomes a chip in the input that limits results to that tag (several combine with AND); Backspace on an empty input removes the last chip. The Visuals canvas's sections, link cards and text items are read from the saved board every time search opens.
- **Preview:** the highlighted row's image (a folder shows its artwork, a Visuals section its color, canvas text as it looks, a tag a "#"), the name, two lines (the description or the location) and one "Open" button that does what ↵ does. With no results the preview shows the message, a "Did you mean …?" suggestion, tag chips and "Request it".
- **Actions:** ↵ or a click opens a link in a new tab (and adds it to Recent), opens a folder, or switches to Visuals and pans to the section or text. ⌘/Ctrl + ↵ ("Show in Trove") goes to the item's tab and folder, scrolls the card into view and pulses a 2px blue ring for 1.2s. A tag row adds the tag chip and keeps search open; everything else closes it. No results shows "Did you mean …?" when a close name exists, and a "Request it" link.
- **Phones:** the pill becomes the input at the top (16px text) and the results open as a full-screen sheet with 52px rows, scope chips scrolling sideways and no preview; a long press on a link offers "Show in Trove" and "Copy link"; the keyboard's Search key opens the first row.

Every external link on the site (cards, search rows, the preview, Random, the footer and canvas socials, the canvas "Open link") opens in a new tab with `rel="noopener noreferrer"`.

## The logo: an LED tile orb

The mark at the left of the navigation is `<TroveOrb size={26} state="idle" | "hover" | "thinking" tone="dark" | "light" />` (`src/components/TroveOrb.jsx`): a square grid of tiles clipped to a circle, drawn on a canvas in whole device pixels (smoothing off) with no backing circle. `tone="dark"` draws near-black tiles for the white page (alpha 0.18 to 1, firmer than on dark so it doesn't read as a smudge), `"light"` white tiles for the dark chrome (0.10 to 0.95); a change eases over about 180ms, which is how the orb turns light as the search surface darkens behind it. The grid comes from real device pixels: at 22px, 7 × 7 tiles (2 + 1px) at 1× and 11 × 11 (3 + 1px) at 2×, centred with whole-pixel offsets and rebuilt when the pixel ratio changes; 13 / 21 / 33 tiles at 48 / 96 / 160px and up. Each tile is mapped to a sphere, spun around the vertical axis and lit from 3D noise (`src/lib/noise.js`, a 3-octave simplex fbm written for this) shaped with a smoothstep and darkened toward the rim (0.55 + 0.45 × depth). Nothing is quantized: every tile is white with an alpha from 0.10 (unlit) to 0.95 (lit) that eases toward its target each frame (time constant 120ms), so patches fade in and out without flicker. Sizes above 32px let about 4% of the bright tiles sparkle (with a glow from 64px). States ease over 600ms: idle (0.10 rad/s, flow 0.05), hover (0.15, 0.08, a little brighter, while the pointer is on the logo) and thinking (0.35, 0.15, more lit, while search is open). One 60fps `requestAnimationFrame` loop driven by real elapsed time, paused when the tab is hidden or the orb is off screen; with reduced motion one still frame; without a canvas, a static SVG. The math lives in `src/lib/orb.js` so the same frame can be rendered in Node.

- **Preview (development only):** open `/#logo` to see the orb at 24, 28, 48, 96 and 200px on dark and light, with buttons for the three states.
- **Icons:** `npm run logo:export` writes `public/favicon.svg` (the orb's white tiles at t = 2.0, no sparkle, on its own `#111111` rounded square), `public/apple-touch-icon.png` (180 × 180) and `public/icon-512.png` (512 × 512) with sharp; `index.html` links all three.

## Change the intro text

The three intro lines under the header live in `src/components/Intro.jsx`. The footer text lives in `src/components/Footer.jsx`.

## Request form

The "Send a request" form does **not** send anything yet. It only shows a thank-you screen. To connect it to an email or form service, look for the `TODO: connect form service` comment in `src/components/RequestDialog.jsx`.

## Keyboard shortcuts

| Keys | Action |
|---|---|
| ⌘K / Ctrl K, `/` | Open or close search |
| ↑ ↓, ↵, ⌘↵, Tab, Esc | In search: move, open, show in Trove, cycle scope, clear or close |
| 1–4 | Switch tabs |
| ⌘E / Ctrl E | Random reference |
| Esc | Close a dialog |

## Files

```
trove/
  index.html
  src/
    App.jsx                 state, hash routing, keyboard shortcuts
    styles.css              all styles (colors, type sizes and spacing scale at the top)
    data/references.js      tabs and Visuals; imports the JSON below
    data/bookmarks.json     Bookmarks tree (written by the extension and the Mac app)
    data/components.json    Components sections
    data/open-source.json   Open Source sections
    lib/references.js       helpers (slug, search, random, counts)
    lib/platform.js         ⌘ vs Ctrl labels
    lib/nearView.js         loads a picture when its card comes near the screen
    lib/phoneImage.js       the smaller copies phones load
    components/             header, intro, tabs, cards, preview image, dialogs, footer
    components/canvas/      the Visuals board: canvas, sections, text, images, ribbons, menus, snapping, storage, backup
  extension/                Save to Trove, the Chrome extension (Manifest V3)
  scripts/capture-previews.mjs   screenshot script
  scripts/capture-component.mjs  one component as a looping video or still (npm run component)
  scripts/lib/phone-images.mjs   build step: the phone-sized picture copies
  public/previews/          generated screenshots
  public/components/        component videos and posters
  public/visuals/           pictures shown on the Visuals board
  public/logos/, public/creators/   library marks and creator avatars
```
