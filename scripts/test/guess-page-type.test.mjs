import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guessType } from '../lib/guess-page-type.mjs';

const type = (url, extra = {}) => guessType({ url, ...extra }).type;

test('paths: the extension rules', () => {
  assert.equal(type('https://example.com/pricing'), 'pricing');
  assert.equal(type('https://example.com/blog'), 'blog');
  assert.equal(type('https://example.com/blog/how-we-ship'), 'blog-post');
  assert.equal(type('https://example.com/careers'), 'career');
  assert.equal(type('https://example.com/about'), 'about');
  assert.equal(type('https://flexboom.co/info'), 'about');
  assert.equal(type('https://example.com/signup'), 'sign-up');
  assert.equal(type('https://activetheory.net/work'), 'portfolio');
  assert.equal(type('https://example.com/case-studies/acme'), 'case-study');
  assert.equal(type('https://example.com/shop'), 'ecommerce');
  assert.equal(type('https://example.com/collections/all'), 'product-listing');
});

test('paths: a language code in front is ignored', () => {
  assert.equal(type('https://example.com/fr-fr/pricing'), 'pricing');
  assert.equal(type('https://www.leandra-isler.ch/en', { tags: ['Personal'] }), 'portfolio');
});

test('paths: other languages for work, about and pricing', () => {
  assert.equal(type('https://heydaystudio.fr/projets'), 'portfolio');
  assert.equal(type('https://example.de/ueber-uns'), 'about');
  assert.equal(type('https://example.fr/tarifs'), 'pricing');
});

test('paths: a deep page the rules do not know stays Other', () => {
  assert.equal(type('https://www.toools.design/free-open-source-icon-libraries'), 'other');
  assert.equal(type('https://time-reimagined.heredesign.com/lobby'), 'other');
  assert.equal(type('https://www.blitzit.app/help-center/home'), 'other');
});

test('paths: /product/… is a product page only on a shop', () => {
  assert.equal(type('https://shop.example.com/product/blue-mug'), 'product-page');
  assert.equal(type('https://jimo.ai/product/product-tours'), 'other');
});

test('homepage: an app host is Other', () => {
  assert.equal(type('https://app.uniswap.org/?intro=true', { tags: ['Crypto'] }), 'other');
});

test('homepage: shop or store in the host is Ecommerce', () => {
  assert.equal(type('https://shop.example.com'), 'ecommerce');
  assert.equal(type('https://goodstore.example.com'), 'other'); // "store" inside a word is not enough
  assert.equal(type('https://store.example.com'), 'ecommerce');
});

test('homepage: studio and personal sites are Portfolio', () => {
  assert.equal(type('https://griflan.com', { tags: ['Studio'] }), 'portfolio');
  assert.equal(type('https://kodeimmersive.com', { tags: ['3D', 'Agency'] }), 'portfolio');
  assert.equal(type('https://aristidebenoist.com', { tags: ['Personal'] }), 'portfolio');
  assert.equal(type('https://rxkstudio.com'), 'portfolio');
  assert.equal(type('https://lelezhang.design', { tags: ['Clean'] }), 'portfolio');
  assert.equal(type('https://example.com', { title: 'Jane Doe — Portfolio' }), 'portfolio');
});

test('homepage: product sites are Landing', () => {
  assert.equal(type('https://linear.app', { tags: ['Product'] }), 'landing');
  assert.equal(type('https://hex.tech', { tags: ['Data'] }), 'landing');
  assert.equal(type('https://motion.dev'), 'landing');
  assert.equal(type('https://supabase.com', { title: 'Supabase | The Postgres Development Platform.' }), 'landing');
});

test('homepage: a domain that is just the name is not a studio sign', () => {
  assert.equal(type('https://browser-use.com'), 'other');
  assert.equal(type('https://www.functionhealth.com', { tags: ['Glass'] }), 'other');
});

test('homepage: a studio tag wins over a product domain', () => {
  assert.equal(type('https://forai.design', { tags: ['Studio'] }), 'portfolio');
  assert.equal(type('https://qude.audio', { tags: ['Studio'], title: 'Qude — sound platform' }), 'portfolio');
});

test('homepage: studio and product tags together is Other', () => {
  assert.equal(type('https://oryzo.ai', { tags: ['Scroll trigger', 'Product', 'Studio'] }), 'other');
  assert.equal(type('https://www.euveka.com', { tags: ['Personal', 'Product'] }), 'other');
});

test('homepage: no sign at all is Other', () => {
  assert.equal(type('https://saaspo.com', { tags: ['Website'] }), 'other');
  assert.equal(type('https://basstonenyc.com'), 'other');
});

test('a bad address is Other, and every guess says why', () => {
  assert.deepEqual(guessType({ url: 'not a url' }), { type: 'other', reason: 'not a valid address' });
  assert.match(guessType({ url: 'https://griflan.com', tags: ['Studio'] }).reason, /tag Studio/);
  assert.equal(guessType().type, 'other');
});
