import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isNotFound, missingRecordStatus } from './notFound';
import { dictionarySeo, faqLd, organizationFactsLd, titleWithBrand } from './seo';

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
