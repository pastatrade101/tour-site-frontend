import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  descriptionLengthCheck,
  DESCRIPTION_MAX_CHARS,
  findDuplicates,
  resolveDescription,
  resolveTourTitle,
  shareImageSource,
  titleLengthCheck,
  TITLE_MAX_PX
} from './seoPreview';

describe('the title a tour page outputs', () => {
  it('uses the SEO title and adds the brand once', () => {
    assert.deepEqual(resolveTourTitle({ title: 'Trip', seo_title: '5-Day Serengeti Safari' }), {
      text: '5-Day Serengeti Safari | Goldfinch Adventures',
      source: 'seo_title'
    });
    assert.equal(resolveTourTitle({ title: 'Trip', seo_title: 'Serengeti | Goldfinch Adventures' }).text, 'Serengeti | Goldfinch Adventures');
  });

  it('falls back to the old meta_title column, then the tour title', () => {
    assert.deepEqual(resolveTourTitle({ title: 'Trip', seo_title: '', meta_title: 'Old title' }), { text: 'Old title | Goldfinch Adventures', source: 'meta_title' });
    assert.deepEqual(resolveTourTitle({ title: 'Trip', seo_title: null, meta_title: null }), { text: 'Trip | Goldfinch Adventures', source: 'title' });
  });

  it('treats a blank SEO title exactly as the page always has: the tour title, not meta_title', () => {
    assert.deepEqual(resolveTourTitle({ title: 'Trip', seo_title: '   ', meta_title: 'Old title' }), { text: 'Trip | Goldfinch Adventures', source: 'title' });
  });
});

describe('the description a tour page outputs', () => {
  it('takes the first filled field and says which one', () => {
    assert.deepEqual(resolveDescription({ meta_description: 'Own words.', short_description: 'Short.' }), {
      text: 'Own words.',
      source: 'meta_description',
      shortened: false,
      fullLength: 10
    });
    assert.equal(resolveDescription({ meta_description: '  ', short_description: 'Short one.' }).source, 'short_description');
    assert.equal(resolveDescription({}).source, null);
    assert.equal(resolveDescription({}).text, '');
  });

  it('prefers a translated field over one that fell back to English', () => {
    const german = { meta_description: 'English meta.', short_description: 'Deutsche Kurzbeschreibung.', translated_fields: ['short_description'] };
    assert.equal(resolveDescription(german).source, 'short_description');
  });

  it('reports when the page has to shorten it', () => {
    const long = 'word '.repeat(60).trim();
    const resolved = resolveDescription({ meta_description: long });
    assert.equal(resolved.shortened, true);
    assert.equal(resolved.fullLength, long.length);
    assert.ok(resolved.text.length <= DESCRIPTION_MAX_CHARS + 1);
    assert.ok(resolved.text.endsWith('…'));
  });
});

describe('editor guidance', () => {
  it('judges a title by its measured width when there is one', () => {
    assert.equal(titleLengthCheck('Short title | Goldfinch Adventures', 300).verdict, 'good');
    assert.equal(titleLengthCheck('Short title | Goldfinch Adventures', TITLE_MAX_PX + 1).verdict, 'warn');
    assert.equal(titleLengthCheck('x'.repeat(61), null).verdict, 'warn');
    assert.equal(titleLengthCheck('', null).verdict, 'warn');
  });

  it('judges the description the page will actually use', () => {
    assert.equal(descriptionLengthCheck(resolveDescription({ meta_description: 'Too short.' })).verdict, 'warn');
    assert.equal(descriptionLengthCheck(resolveDescription({ meta_description: 'a'.repeat(120) })).verdict, 'good');
    assert.equal(descriptionLengthCheck(resolveDescription({ meta_description: 'word '.repeat(60) })).verdict, 'warn');
    // A long fallback is only information: the editor did not write it for search.
    assert.equal(descriptionLengthCheck(resolveDescription({ short_description: 'word '.repeat(60) })).verdict, 'info');
    assert.equal(descriptionLengthCheck(resolveDescription({})).verdict, 'warn');
  });

  it('finds other records with the same title or description, ignoring itself and case', () => {
    const others = [
      { id: '1', label: 'This tour', title: 'Same | Goldfinch Adventures', description: 'Same words.' },
      { id: '2', label: 'Other tour', title: 'same | goldfinch adventures', description: 'Different.' },
      { id: '3', label: 'Third', title: 'Unrelated', description: 'Same  words.' }
    ];
    const found = findDuplicates({ id: '1', title: 'Same | Goldfinch Adventures', description: 'Same words.' }, others);
    assert.deepEqual(found.titles.map((row) => row.id), ['2']);
    assert.deepEqual(found.descriptions.map((row) => row.id), ['3']);
    assert.deepEqual(findDuplicates({ title: '', description: '' }, others), { titles: [], descriptions: [] });
  });

  it('names the image a share card falls back to', () => {
    assert.equal(shareImageSource({ og_image_url: '', main_image_url: 'https://cdn/x.jpg' }), 'main_image_url');
    assert.equal(shareImageSource({}), null);
  });
});
