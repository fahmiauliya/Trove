// Visuals pictures from the hover button: the pure helpers (lib/visuals.js) and the one-commit
// writes through the GitHub client (lib/github.js commitFiles) against the fake GitHub.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClient, fromBase64 } from '../lib/github.js';
import { TOKEN, fakeGitHub } from './fake-github.mjs';
import {
  INBOX_ID,
  VISUALS_PATH,
  bestSrc,
  cleanTags,
  fitSize,
  imageKey,
  isBigEnough,
  parseVisuals,
  pictureIdFor,
  pinId,
  planAdd,
  planRemove,
  planTags,
  sectionsOf,
  sizeLabel,
  stripWebp,
  toJson,
} from '../lib/visuals.js';

const realText = readFileSync(new URL('../../src/data/visuals.json', import.meta.url), 'utf8');
const real = JSON.parse(realText);

test('the site data file has an Inbox section first and every picture has its file', () => {
  assert.equal(real[0].id, INBOX_ID);
  assert.equal(real[0].title, 'Inbox');
  const ids = real.flatMap((s) => s.images.map((i) => i.id));
  assert.equal(new Set(ids).size, ids.length, 'picture ids are unique');
  for (const s of real) for (const img of s.images) assert.match(img.src, /^\/visuals\/.+\.webp$/);
  assert.equal(toJson(parseVisuals(realText)), realText, 'the file is written the same way it is read');
});

test('only big images get the button', () => {
  assert.equal(isBigEnough(236, 354), true);
  assert.equal(isBigEnough(320, 180), true);
  assert.equal(isBigEnough(199, 199), false);
  assert.equal(isBigEnough(48, 48), false);
  assert.equal(isBigEnough(1200, 60), false);
});

test('pictures shrink to 480 px on the longest side and never grow', () => {
  assert.deepEqual(fitSize(1000, 1500), { w: 320, h: 480 });
  assert.deepEqual(fitSize(1920, 1080), { w: 480, h: 270 });
  assert.deepEqual(fitSize(300, 200), { w: 300, h: 200 });
});

test('the largest srcset candidate is used, and Pinterest at 736x', () => {
  assert.equal(bestSrc({ src: 'https://x.com/a.jpg', srcset: 'https://x.com/a-400.jpg 400w, https://x.com/a-1200.jpg 1200w, https://x.com/a-800.jpg 800w' }), 'https://x.com/a-1200.jpg');
  assert.equal(bestSrc({ src: 'https://x.com/a.jpg', srcset: 'https://x.com/a.jpg 1x, https://x.com/a@2x.jpg 2x' }), 'https://x.com/a@2x.jpg');
  assert.equal(bestSrc({ currentSrc: 'https://x.com/c.jpg', src: 'https://x.com/a.jpg' }), 'https://x.com/c.jpg');
  assert.equal(
    bestSrc({ src: 'https://i.pinimg.com/236x/ab/cd/ef/abcdef.jpg', srcset: 'https://i.pinimg.com/236x/ab/cd/ef/abcdef.jpg 1x, https://i.pinimg.com/originals/ab/cd/ef/abcdef.jpg 4x' }),
    'https://i.pinimg.com/736x/ab/cd/ef/abcdef.jpg',
  );
});

test('one key per picture whatever size the page shows', () => {
  assert.equal(imageKey('https://i.pinimg.com/236x/ab/cd/ef/x.jpg'), imageKey('https://i.pinimg.com/736x/ab/cd/ef/x.jpg?q=1'));
  assert.notEqual(imageKey('https://cdn.site.com/a.jpg'), imageKey('https://cdn.site.com/b.jpg'));
});

test('ids: pin-<number> for pins, else words + hash, always unique', () => {
  assert.equal(pinId('https://www.pinterest.com/pin/444097213278721437/'), '444097213278721437');
  assert.equal(pinId('https://id.pinterest.com/pin/123/'), '123');
  assert.equal(pinId('https://example.com/pin/123'), '');
  assert.equal(pictureIdFor({ url: 'https://www.pinterest.com/pin/1/', src: 'a' }, []), 'pin-1');
  const id = pictureIdFor({ url: 'https://dribbble.com/shots/1', alt: 'A Bold Poster — Café & Co!', src: 'https://cdn.dribbble.com/a.png' }, []);
  assert.match(id, /^a-bold-poster-cafe-[0-9a-z]{6}$/);
  const data = [{ id: 'inbox', images: [{ id: 'pin-1' }] }];
  assert.equal(pictureIdFor({ url: 'https://www.pinterest.com/pin/1/' }, data), 'pin-1-2');
  assert.match(pictureIdFor({ alt: '', host: 'www.behance.net', src: 'x' }, []), /^behance-net-/);
});

test('tags: cleaned, capitalised, no duplicates, none is fine', () => {
  assert.deepEqual(cleanTags(['dark', ' Flower ', '#poster', 'DARK', '', '  ']), ['Dark', 'Flower', 'Poster']);
  assert.deepEqual(cleanTags([]), []);
  assert.equal(cleanTags(Array.from({ length: 20 }, (_, i) => `t${i}`)).length, 12);
  assert.equal(cleanTags(['x'.repeat(40)])[0].length, 24);
});

test('the chip menu lists Inbox first', () => {
  const s = sectionsOf(real);
  assert.equal(s[0].id, INBOX_ID);
  assert.deepEqual(s.map((x) => x.title).slice(0, 4), ['Inbox', 'Classic', 'Clean & Clear', 'Tech & Data']);
  assert.equal(sectionsOf([{ id: 'classic', title: 'Classic', images: [] }])[0].id, INBOX_ID);
});

const picture = { url: 'https://www.pinterest.com/pin/42/', alt: 'A flower', src: 'https://i.pinimg.com/736x/a.jpg', host: 'www.pinterest.com', w: 320, h: 480, tags: ['dark', 'flower', 'poster'] };

test('planAdd puts the picture at the end of the Inbox with its tags', () => {
  const p = planAdd(real, { picture, today: '2026-12-18' });
  assert.equal(p.sectionId, INBOX_ID);
  assert.equal(p.path, 'public/visuals/pin-42.webp');
  assert.deepEqual(p.entry, { id: 'pin-42', src: '/visuals/pin-42.webp', w: 320, h: 480, alt: 'A flower', url: 'https://www.pinterest.com/pin/42/', tags: ['Dark', 'Flower', 'Poster'], added: '2026-12-18' });
  assert.equal(p.data[0].images.at(-1).id, 'pin-42');
  assert.equal(real[0].images.length, 0, 'the input is not changed');
});

test('planAdd into a picked section, or a new one typed in the menu', () => {
  const a = planAdd(real, { sectionId: 'classic', picture });
  assert.equal(a.sectionTitle, 'Classic');
  assert.equal(a.data.find((s) => s.id === 'classic').images.at(-1).id, 'pin-42');
  const b = planAdd(real, { newTitle: '  Soft   gradients ', picture });
  assert.equal(b.sectionId, 'soft-gradients');
  assert.equal(b.data.at(-1).title, 'Soft gradients');
  const c = planAdd(real, { newTitle: 'clean & clear', picture });
  assert.equal(c.sectionId, 'clean-clear', 'a typed name that exists picks that section');
  assert.throws(() => planAdd(real, { sectionId: 'gone', picture }), /no longer in Trove/);
  const d = planAdd([], { picture });
  assert.equal(d.data[0].id, INBOX_ID, 'Inbox is made when the file has none');
});

test('planTags and planRemove', () => {
  const { data } = planAdd(real, { picture: { ...picture, tags: [] } });
  assert.equal(data[0].images[0].tags, undefined);
  const t = planTags(data, 'pin-42', ['dark', 'flower', 'poster', 'grain']);
  assert.deepEqual(t.entry.tags, ['Dark', 'Flower', 'Poster', 'Grain']);
  assert.equal(planTags(t.data, 'pin-42', []).entry.tags, undefined);
  const r = planRemove(t.data, 'pin-42');
  assert.equal(r.path, 'public/visuals/pin-42.webp');
  assert.equal(r.data[0].images.length, 0);
  assert.equal(planRemove(r.data, 'pin-42'), null);
});

test('sizes read short', () => {
  assert.equal(sizeLabel(16384), '16 KB');
  assert.equal(sizeLabel(412000), '412 KB');
  assert.equal(sizeLabel(1234567), '1.2 MB');
});

// ---- through the GitHub client -------------------------------------------------------------

const webp = Buffer.from('RIFF0000WEBPVP8 fake').toString('base64');
const setup = (opts = {}) => {
  const gh = fakeGitHub({ files: { [VISUALS_PATH]: Buffer.from(realText).toString('base64') }, ...opts });
  const client = createClient({ token: TOKEN, branch: gh.branch, fetch: gh.fetch });
  const read = (path) => {
    const sha = gh.fileAt(gh.branch, path);
    if (!sha) return null;
    const b = gh.blobs.get(sha);
    return b.encoding === 'base64' ? fromBase64(b.content) : b.content;
  };
  const add = () =>
    client.commitFiles(async (head) => {
      const data = parseVisuals(await client.readText(head.commitSha, VISUALS_PATH));
      const p = planAdd(data, { picture });
      return { files: [{ path: p.path, base64: webp }, { path: VISUALS_PATH, text: toJson(p.data) }], message: `Add Visual: ${p.entry.alt}`, entry: p.entry };
    });
  return { gh, client, read, add };
};

test('a saved picture is one commit with the WebP and the data line', async () => {
  const { gh, read, add } = setup();
  const before = gh.refs.get(gh.branch);
  const res = await add();
  assert.equal(gh.commits.get(res.commitSha).parents[0], before);
  assert.equal(gh.commits.get(res.commitSha).message, 'Add Visual: A flower');
  assert.ok(gh.fileAt(gh.branch, 'public/visuals/pin-42.webp'));
  assert.equal(JSON.parse(read(VISUALS_PATH))[0].images[0].id, 'pin-42');
  const created = gh.calls.filter((c) => c.method === 'POST' && c.path === '/git/commits');
  assert.equal(created.length, 1);
});

test('when the branch moves while saving, it reads again and saves once', async () => {
  const { gh, read, add } = setup({ moveOnce: true });
  await add();
  assert.equal(JSON.parse(read(VISUALS_PATH))[0].images.length, 1);
  assert.equal(gh.calls.filter((c) => c.method === 'PATCH').length, 2);
});

test('Undo/Remove deletes the file and the line in one commit', async () => {
  const { gh, client, read, add } = setup();
  await add();
  await client.commitFiles(async (head) => {
    const p = planRemove(parseVisuals(await client.readText(head.commitSha, VISUALS_PATH)), 'pin-42');
    return { files: [{ path: VISUALS_PATH, text: toJson(p.data) }, { path: p.path, remove: true }], message: 'Remove Visual' };
  });
  assert.equal(gh.fileAt(gh.branch, 'public/visuals/pin-42.webp'), null);
  assert.equal(read(VISUALS_PATH), realText, 'the data file is back to how it was');
});

test('readText is null for a file that is not there', async () => {
  const { client, gh } = setup();
  assert.equal(await client.readText(gh.refs.get(gh.branch), 'src/data/nope.json'), null);
});

test('stripWebp drops the colour profile and metadata chunks', () => {
  const le = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  const chunk = (id, bytes) => [...Buffer.from(id), ...le(bytes.length), ...bytes, ...(bytes.length & 1 ? [0] : [])];
  const body = [...Buffer.from('WEBP'), ...chunk('VP8X', [0x2c, 0, 0, 0, 9, 0, 0, 9, 0, 0]), ...chunk('ICCP', [1, 2, 3]), ...chunk('VP8 ', [7, 7, 7, 7]), ...chunk('EXIF', [5, 5]), ...chunk('XMP ', [6])];
  const file = Uint8Array.from([...Buffer.from('RIFF'), ...le(body.length), ...body]);
  const out = stripWebp(file);
  const text = Buffer.from(out).toString('latin1');
  assert.ok(!text.includes('ICCP') && !text.includes('EXIF') && !text.includes('XMP '));
  assert.ok(text.includes('VP8X') && text.includes('VP8 '));
  assert.equal(out[20], 0x2c & ~0x2c, 'the VP8X flags no longer mention them');
  assert.equal(Buffer.from(out).readUInt32LE(4), out.length - 8, 'the RIFF size is right');
  const notWebp = Uint8Array.from([1, 2, 3]);
  assert.equal(stripWebp(notWebp), notWebp);
});
