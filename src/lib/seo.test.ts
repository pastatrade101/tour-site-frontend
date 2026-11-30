import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isNotFound, missingRecordStatus } from './notFound';
import { dictionarySeo, experienceSeoText, faqLd, listPageSearch, organizationFactsLd, safariStyleSeoText, titleWithBrand } from './seo';

test('titleWithBrand adds the brand once and never twice', () => {
  assert.equal(titleWithBrand(null, 'Compare'), 'Compare | Goldfinch Adventures');
  assert.equal(titleWithBrand('Safari Styles | Goldfinch Adventures', 'x'), 'Safari Styles | Goldfinch Adventures');
  assert.equal(titleWithBrand('  ', 'Fallback'), 'Fallback | Goldfinch Adventures');
});

test('dictionarySeo uses the strings the page shows, in the page language', () => {
  const en = dictionarySeo('en', 'nav.experiences', 'ui.safari_kilimanjaro_gorillas_or_beach');
  assert.equal(en.title, 'Experiences | Goldfinch Adventures');
  assert.ok(en.description?.startsWith('Safari, Kilimanjaro, gorillas or beach'));
  const de = dictionarySeo('de', 'nav.contact', 'pg_about.meta_description');
  assert.equal(de.title, 'Kontakt | Goldfinch Adventures');
  // A key a language lacks falls back to English, never to the raw key.
  assert.notEqual(dictionarySeo('sw', 'nav.about', 'pg_about.meta_description').description, 'pg_about.meta_description');
});

test('organizationFactsLd keeps only facts that are set, and only https links', () => {
  assert.deepEqual(organizationFactsLd(null), {});
  assert.deepEqual(organizationFactsLd({ email: ' ', sameAs: [] }), {});
  const ld = organizationFactsLd({
    legalName: 'Goldfinch Adventures Limited',
    email: 'info@example.com',
    telephone: '+255 1',
    streetAddress: 'Room 1',
    city: 'Arusha',
    country: '',
    mapsUrl: 'javascript:alert(1)',
    sameAs: ['https://www.instagram.com/x', 'http://insecure.example', '']
  });
  assert.deepEqual(ld, {
    legalName: 'Goldfinch Adventures Limited',
    email: 'info@example.com',
    telephone: '+255 1',
    address: { '@type': 'PostalAddress', streetAddress: 'Room 1', addressLocality: 'Arusha' },
    sameAs: ['https://www.instagram.com/x']
  });
});

test('faqLd turns answers into plain text', () => {
  const ld = faqLd([{ q: 'When?', a: '<p>June to <strong>October</strong></p>' }]) as { mainEntity: Array<{ acceptedAnswer: { text: string } }> };
  assert.equal(ld.mainEntity[0].acceptedAnswer.text, 'June to October');
});

test('isNotFound is true only for an API 404', () => {
  assert.equal(isNotFound(Object.assign(new Error('x'), { status: 404 })), true);
  assert.equal(isNotFound(Object.assign(new Error('x'), { status: 500 })), false);
  assert.equal(isNotFound(new TypeError('fetch failed')), false);
  assert.equal(isNotFound(null), false);
});

test('a detail page is 404 only when the API says the record is missing', () => {
  assert.equal(missingRecordStatus(404), 404);
  assert.equal(missingRecordStatus(200), 404); // answered, but no record in it
  assert.equal(missingRecordStatus(429), 503); // throttled: retry later, keep the page indexed
  assert.equal(missingRecordStatus(500), 503);
  assert.equal(missingRecordStatus(0), 503); // unreachable
});

test('listPageSearch: page 2 onwards names itself, everything else keeps the bare path', () => {
  const at = (query: string) => listPageSearch(new URL(`https://x.test/tours${query}`), 61, 12);
  assert.equal(at('?page=2'), '?page=2');
  assert.equal(at('?page=6'), '?page=6');
  assert.equal(at('?page=999'), '?page=6');
  for (const query of ['', '?page=1', '?page=0', '?page=-3', '?page=abc', '?page=2.5', '?page=2&category=beach', '?category=beach', '?page=2&page=3']) {
    assert.equal(at(query), '', query);
  }
  assert.equal(listPageSearch(new URL('https://x.test/tours?page=2'), 12, 12), '');
});

test('the two pages of one trip theme never share a title or description', () => {
  const theme = {
    name: 'Private Tanzania Safaris',
    meta_title: 'Private Tanzania Safaris — Serengeti & More',
    meta_description: 'Editor-written search text.',
    description: '<p>The visible intro of the short page.</p>'
  };
  const guide = safariStyleSeoText(theme);
  assert.deepEqual(guide, { title: 'Private Tanzania Safaris — Serengeti & More | Goldfinch Adventures', description: 'Editor-written search text.' });
  const short = experienceSeoText(theme, ['Trip A', 'Trip B'], 'en');
  assert.equal(short.title, 'Private Tanzania Safaris | Experiences | Goldfinch Adventures');
  assert.equal(short.description, 'The visible intro of the short page.');
  assert.equal(experienceSeoText(theme, [], 'de').title, 'Private Tanzania Safaris | Erlebnisse | Goldfinch Adventures');
});

test('a short page whose intro is the guide description lists its trips instead', () => {
  const theme = { name: 'Beach Holidays', meta_description: null, short_description: '', description: 'Same words on both pages.' };
  assert.equal(safariStyleSeoText(theme).description, 'Same words on both pages.');
  assert.equal(experienceSeoText(theme, ['Zanzibar 5 Days', ' ', 'Stone Town Stay'], 'en').description, 'Beach Holidays: Zanzibar 5 Days · Stone Town Stay');
  assert.equal(experienceSeoText(theme, [], 'en').description, '');
  // Without a meta title the guide falls back to the name alone: still different.
  assert.equal(safariStyleSeoText(theme).title, 'Beach Holidays | Goldfinch Adventures');
  assert.equal(experienceSeoText({ name: '' }, [], 'en', 'beach-holidays').title, 'beach-holidays | Experiences | Goldfinch Adventures');
});
