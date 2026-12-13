/** What the CMS shows for a lodge page against what the page outputs. Run with `npm run test:seo`. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SEO_SPECS, seoPageOf } from './seoContent';
import { DESCRIPTION_MAX_CHARS, LODGE_DESCRIPTION_FIELDS, resolveDescription } from './seoPreview';

describe('the description a lodge page outputs', () => {
  it('takes the meta description first on the default language, as before', () => {
    const lodge = { meta_description: 'A quiet camp on the Mara River.', why_we_recommend: '<p>Great guides.</p>', description: 'Long text.' };
    assert.equal(resolveDescription(lodge, LODGE_DESCRIPTION_FIELDS).text, 'A quiet camp on the Mara River.');
    assert.equal(resolveDescription(lodge, LODGE_DESCRIPTION_FIELDS).source, 'meta_description');
  });

  it('falls back to why we recommend it, then the description, skipping blank fields', () => {
    assert.equal(resolveDescription({ meta_description: '  ', why_we_recommend: '<p>Great <strong>guides</strong>.</p>', description: 'Long text.' }, LODGE_DESCRIPTION_FIELDS).text, 'Great guides.');
    assert.equal(resolveDescription({ meta_description: null, why_we_recommend: '', description: 'Only this.' }, LODGE_DESCRIPTION_FIELDS).source, 'description');
  });

  it('prefers the translated why we recommend it over the untranslatable English meta description', () => {
    const german = {
      meta_description: 'English meta description.',
      why_we_recommend: 'Deutsche Empfehlung.',
      description: 'Deutsche Beschreibung.',
      translated_fields: ['name', 'why_we_recommend', 'description']
    };
    assert.equal(resolveDescription(german, LODGE_DESCRIPTION_FIELDS).text, 'Deutsche Empfehlung.');
    // Only the description was translated: it beats the English fields above it.
    assert.equal(resolveDescription({ ...german, translated_fields: ['description'] }, LODGE_DESCRIPTION_FIELDS).source, 'description');
  });

  it('shortens to the same 160 characters as tours', () => {
    const long = 'word '.repeat(34).trim(); // 169 characters: used to fit the old 170 cap
    const text = resolveDescription({ meta_description: long }, LODGE_DESCRIPTION_FIELDS).text;
    assert.ok(text.length <= DESCRIPTION_MAX_CHARS + 1);
    assert.ok(text.endsWith('…'));
  });

  it('is what the CMS SEO score reads, so the preview equals the page', () => {
    const rows = [
      { name: 'Camp', slug: 'camp', meta_description: 'Own words.', why_we_recommend: 'Why.' },
      { name: 'Camp', slug: 'camp', meta_description: '', why_we_recommend: `<p>${'word '.repeat(40)}</p>`, description: 'Text.' },
      { name: 'Camp', slug: 'camp', meta_description: 'English.', why_we_recommend: 'Übersetzt.', translated_fields: ['why_we_recommend'] }
    ];
    for (const row of rows) {
      const expected = resolveDescription(row, LODGE_DESCRIPTION_FIELDS).text;
      assert.equal(SEO_SPECS.lodges.description(row), expected);
      assert.equal(seoPageOf('lodges', row).description, expected);
    }
  });
});
