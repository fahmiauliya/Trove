import test from 'node:test';
import assert from 'node:assert/strict';
import { createSaveLog, INTERRUPTED, SAVE_PREFIX, savedEntry, tallForSave } from '../lib/saves.js';

// chrome.storage.local in memory: get(null | key), set(items), remove(key).
function memoryStore() {
  const data = {};
  return {
    data,
    async get(keys) {
      if (keys == null) return structuredClone(data);
      return keys in data ? { [keys]: structuredClone(data[keys]) } : {};
    },
    async set(items) {
      Object.assign(data, structuredClone(items));
    },
    async remove(key) {
      delete data[key];
    },
  };
}

const KEY = 'activetheory.net/work';
const REQ = { id: 's1', mode: 'update', url: 'https://activetheory.net/work', name: 'Active Theory', tags: ['3D'], webp: 'AAAA', tall: 'TALL', trimmed: true, edge: '#0b0e12' };

test('a save handed over by the popup is a queued entry the worker can pick up from the change alone', async () => {
  const store = memoryStore();
  await createSaveLog(store).queue(KEY, REQ);
  const name = `${SAVE_PREFIX}${KEY}`;
  const e = savedEntry(name, store.data[name]);
  assert.equal(e.key, KEY);
  assert.equal(e.state, 'queued');
  assert.equal(e.req.tall, 'TALL');
  assert.equal(savedEntry('lastFolder', ['x']), null);
  assert.equal(savedEntry(name, undefined), null); // removed
  // A worker that starts later finds it too.
  assert.deepEqual((await createSaveLog(store).queued()).map((x) => x.req.id), ['s1']);
});

test('a failed save is kept with its pictures, so a new worker still has it', async () => {
  const store = memoryStore();
  const a = createSaveLog(store);
  await a.begin(KEY, REQ);
  await a.fail(KEY, REQ, { ok: false, kind: 'access', message: 'nope' });
  const b = createSaveLog(store); // a new worker over the same storage
  const f = await b.failedFor(KEY);
  assert.equal(f.error.kind, 'access');
  assert.equal(f.req.tall, 'TALL');
  assert.equal(f.req.webp, 'AAAA');
  assert.equal((await b.failures()).length, 1);
  assert.deepEqual(await b.queued(), []);
});

test('a save cut off with the worker becomes a failure the next worker can try again', async () => {
  const store = memoryStore();
  await createSaveLog(store).begin('cartier.com/fr-fr/watchesandwonders', { ...REQ, url: 'https://www.cartier.com/fr-fr/watchesandwonders', name: 'Cartier' });
  // The worker is stopped here: no done and no fail.
  const next = createSaveLog(store);
  const lost = await next.recover();
  assert.equal(lost.length, 1);
  assert.equal(lost[0].req.name, 'Cartier');
  const f = await next.failedFor('cartier.com/fr-fr/watchesandwonders');
  assert.equal(f.error.kind, INTERRUPTED.kind);
  assert.match(f.error.message, /stopped before it reached GitHub/);
  assert.equal(f.req.tall, 'TALL');
  assert.deepEqual(await next.recover(), []);
});

test('recover leaves saves this worker is running, and queued ones, alone', async () => {
  const log = createSaveLog(memoryStore());
  await log.begin('a.test', { url: 'https://a.test' });
  await log.queue('b.test', { url: 'https://b.test' });
  assert.deepEqual(await log.recover(new Set(['a.test'])), []);
  assert.equal(await log.failedFor('a.test'), null);
  assert.equal((await log.queued()).length, 1);
});

test('a save that reached GitHub leaves nothing behind; a new one replaces an old failure', async () => {
  const store = memoryStore();
  const log = createSaveLog(store);
  await log.fail('a.test', { url: 'https://a.test' }, { message: 'x' });
  await log.queue('a.test', { url: 'https://a.test' });
  assert.equal(await log.failedFor('a.test'), null);
  await log.begin('a.test', { url: 'https://a.test' });
  await log.done('a.test');
  assert.deepEqual(await log.all(), []);
  assert.deepEqual(Object.keys(store.data), []);
});

// ---- the tall picture a save carries ----

const okJob = (base64 = 'FROM-WORKER') => ({ status: 'ok', webp: { base64, trimmed: false, edge: '#111111' }, promise: Promise.resolve() });

test('the tall picture the popup sent wins (the worker may have lost its copy)', async () => {
  const t = await tallForSave(
    { url: 'https://x.test', tall: 'FROM-POPUP', trimmed: true, edge: '#222222', tallTab: 1 },
    { jobFor: () => okJob(), start: () => assert.fail('no new capture') },
  );
  assert.deepEqual(t, { tall: 'FROM-POPUP', trimmed: true, edge: '#222222' });
});

test('re-saving after Chrome restarted the worker: no capture held, so a fresh one is taken', async () => {
  let started = null;
  const t = await tallForSave(
    { url: 'https://activetheory.net/work', tallTab: 7, tallWindow: 3 },
    { jobFor: () => null, start: (tab, url) => ((started = { tab, url }), okJob('FRESH')) },
  );
  assert.deepEqual(started, { tab: { id: 7, windowId: 3 }, url: 'https://activetheory.net/work' });
  assert.equal(t.tall, 'FRESH');
});

test('a capture still running is waited for; a failed one is left out', async () => {
  let finish;
  const job = { status: 'loading', webp: null, promise: new Promise((r) => (finish = r)) };
  const p = tallForSave({ url: 'https://x.test', tallTab: 1 }, { jobFor: () => job, start: () => null });
  Object.assign(job, { status: 'ok', webp: { base64: 'LATE', trimmed: true, edge: '#333333' } });
  finish();
  assert.deepEqual(await p, { tall: 'LATE', trimmed: true, edge: '#333333' });
  const failed = { status: 'failed', webp: null, promise: Promise.resolve() };
  assert.equal(await tallForSave({ url: 'https://x.test', tallTab: 1 }, { jobFor: () => failed, start: () => null }), null);
});

test('a capture that never ends does not hold the save forever', async () => {
  const stuck = { status: 'loading', webp: null, promise: new Promise(() => {}) };
  const t = await tallForSave({ url: 'https://x.test', tallTab: 1 }, { jobFor: () => stuck, start: () => null, timeout: 5 });
  assert.equal(t, null);
});

test('no tall picture asked for: none', async () => {
  assert.equal(await tallForSave({ url: 'https://x.test' }, { jobFor: () => okJob(), start: () => okJob() }), null);
});
