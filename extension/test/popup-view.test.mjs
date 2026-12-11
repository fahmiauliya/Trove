import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errorLine, NOTE_LIMIT, popupView, shortDate } from '../lib/popup-view.js';

const now = new Date(2026, 11, 11);
const base = { shotUrl: 'data:image/webp;base64,AAAA', noteOn: false, dup: null, error: null };
const view = (patch, opts = {}) => popupView({ ...base, ...patch }, { now, ...opts });

test('the note holds 50 characters (Figma: "50 characters max")', () => {
  assert.equal(NOTE_LIMIT, 50);
});

test('loading: grey card until the screenshot is in, Save faded, note can be typed', () => {
  const v = view({ view: 'loading', shotUrl: '' });
  assert.equal(v.shot, false);
  assert.equal(v.button.label, 'Save');
  assert.equal(v.button.disabled, true);
  assert.equal(v.noteEditable, true);
  assert.equal(v.message, null);
  assert.equal(view({ view: 'loading' }).shot, true, 'the screenshot shows as soon as it is taken');
});

test('ready: screenshot and Save, no line under it', () => {
  const v = view({ view: 'ready' });
  assert.deepEqual([v.shot, v.button.label, v.button.disabled, v.badge, v.settings], [true, 'Save', false, false, true]);
  assert.equal(v.message, null);
});

test('saving: the pill says Saving and fills; the note is locked', () => {
  const v = view({ view: 'saving', noteOn: true });
  assert.deepEqual(v.button, { label: 'Saving', disabled: true, saving: true, saved: false });
  assert.equal(v.noteEditable, false);
});

test('saved: Saved badge on the picture and a glass Saved pill (opens the bookmark)', () => {
  const v = view({ view: 'saved' });
  assert.equal(v.badge, true);
  assert.equal(v.button.label, 'Saved');
  assert.equal(v.button.saved, true);
  assert.equal(v.button.disabled, false);
  assert.equal(v.settings, false);
});

test('already in Trove: Update, and the line with the date and Open in Trove', () => {
  const v = view({ view: 'already', dup: { node: { added: '2026-12-06' } } });
  assert.equal(v.button.label, 'Update');
  assert.equal(v.button.disabled, false);
  assert.deepEqual(v.message, { text: '✓ Already in Trove · saved 6 Dec', link: 'Open in Trove ↗' });
  assert.equal(view({ view: 'already', dup: { node: {} } }).message.text, '✓ Already in Trove', 'no date: no date');
});

test('shortDate: "6 Dec", with the year only for another year', () => {
  assert.equal(shortDate('2026-12-06', now), '6 Dec');
  assert.equal(shortDate('2025-03-14', now), '14 Mar 2025');
  assert.equal(shortDate('', now), '');
  assert.equal(shortDate('soon', now), '');
});

test('error: a red line and the button that fixes it', () => {
  const save = view({ view: 'error', error: { kind: 'network', action: 'save' } });
  assert.equal(save.message.text, 'Couldn’t save. Check your connection and try again.');
  assert.equal(save.message.alert, true);
  assert.equal(save.button.label, 'Try again');
  assert.equal(save.noteEditable, true, 'errors keep the note editable');
  assert.match(view({ view: 'error', error: { kind: 'network', action: 'load' } }).message.text, /^Couldn’t reach GitHub/);
  const token = view({ view: 'error', error: { kind: 'token' } });
  assert.equal(token.button.label, 'Fix token');
  assert.match(token.message.text, /didn’t accept the token/);
  assert.match(view({ view: 'error', error: { kind: 'token' } }, { fromFile: true }).message.text, /extension\/config\.local\.json/);
  assert.equal(view({ view: 'error', error: { kind: 'access' } }).button.label, 'Fix token');
  assert.equal(view({ view: 'error', error: { kind: 'branch', message: 'No branch x.' } }).button.label, 'Settings');
  assert.equal(view({ view: 'error', error: { kind: 'interrupted', message: 'Stopped.' } }).message.text, 'Not saved to GitHub. Stopped.');
  assert.equal(errorLine({ kind: 'other', message: 'Boom.' }).text, 'Couldn’t save. Boom.');
});

test('not signed in (no token, no config file): Connect Trove once on the card, Open setup', () => {
  const v = view({ view: 'setup', shotUrl: '' });
  assert.deepEqual(v.cardMessage, { title: 'Connect Trove once', body: 'Saving writes to your Trove repo on GitHub, so it needs a token.' });
  assert.equal(v.button.label, 'Open setup');
  assert.equal(v.button.disabled, false);
  assert.equal(v.noteEditable, false);
  assert.equal(v.settings, false);
});

test('a page that can’t be saved: the message on the grey card, Save faded', () => {
  const v = view({ view: 'blocked', shotUrl: '' });
  assert.deepEqual(v.cardMessage, { title: 'Trove can’t save this page', body: 'Open a website first, then click the icon again.' });
  assert.equal(v.shot, false);
  assert.equal(v.button.disabled, true);
  assert.equal(v.noteEditable, false);
});
