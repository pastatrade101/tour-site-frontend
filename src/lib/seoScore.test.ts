import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bandOf, classifyLink, countPhrase, normaliseText, scorePage, topFixes, type ScoreInput } from './seoScore';
import { keywordConflicts, scoreSeoPage, seoPageOf } from './seoContent';

const filler = (count: number) => Array.from({ length: Math.ceil(count / 60) }, (_, i) => `<p>${Array.from({ length: 60 }, (_, j) => `word${i}x${j}`).join(' ')}</p>`).join('');
const good: ScoreInput = {
  title: '3-Day Safari from Zanzibar | Goldfinch Adventures',
  ownTitle: '3-Day Safari from Zanzibar',
  description: 'A 3-day safari from Zanzibar to Nyerere with flights, park fees and a private guide included in one clear price.',
  path: '/tours/3-day-safari-from-zanzibar',
  html: `<p>This 3 day safari from Zanzibar starts with a short flight.</p><h2>Why a 3-day safari from Zanzibar</h2>${filler(600)}<h2>What is included</h2><p><a href="/destinations/nyerere">Nyerere</a> and <a href="/blog/safaris/costs">costs</a></p>`,
  images: [{ url: 'a.jpg', alt: '3-day safari from Zanzibar, elephants at the river' }, { url: 'b.jpg', alt: 'Bush plane' }],
  keywords: ['3 day safari from Zanzibar'],
  currentYear: 2026
};
const check = (input: ScoreInput, id: string) => scorePage(input).checks.find((item) => item.id === id);

describe('text matching', () => {
  it('ignores case, accents, hyphens and punctuation', () => {
    assert.equal(normaliseText('4-Day Safári, from Zanzibar!'), '4 day safari from zanzibar');
  });
  it('counts whole phrases only and does not overlap', () => {
    assert.equal(countPhrase(['a', 'a', 'a'], ['a', 'a']), 1);
    assert.equal(countPhrase(['safari', 'park'], ['saf']), 0);
    assert.equal(countPhrase(['safari'], []), 0);
  });
  it('treats safari and safaris as the same word', () => {
    assert.equal(check({ ...good, title: '3-Day Safaris from Zanzibar' }, 'keyword-title')?.status, 'good');
  });
  it('tells our links from other websites', () => {
    const host = 'goldfinch-adventures.com';
    assert.equal(classifyLink('/tours', host), 'internal');
    assert.equal(classifyLink('https://www.goldfinch-adventures.com/tours', host), 'internal');
    assert.equal(classifyLink('https://tanzaniaparks.go.tz', host), 'external');
    assert.equal(classifyLink('//evil.example/x', host), 'external');
    for (const href of ['#top', 'mailto:a@b.c', 'tel:+255', 'javascript:alert(1)']) assert.equal(classifyLink(href, host), 'other');
  });
});

describe('the score', () => {
  it('gives a complete page full marks', () => {
    const result = scorePage(good);
    assert.deepEqual(result.checks.filter((item) => item.max > item.points).map((item) => item.id), []);
    assert.equal(result.score, 100);
    assert.equal(result.band, 'good');
  });
  it('has no score without a keyword, instead of a low one', () => {
    const result = scorePage({ ...good, keywords: ['  '] });
    assert.equal(result.score, null);
    assert.equal(result.band, 'none');
    assert.ok(result.checks.some((item) => item.id === 'no-keyword'));
  });
  it('gives an empty page a poor score, never an error', () => {
    const result = scorePage({ title: '', description: '', path: '/', html: '', images: [], keywords: ['safari'] });
    assert.equal(result.band, 'poor');
    assert.equal(result.stats.density, 0);
  });
  it('never takes points for density, numbers or power words', () => {
    for (const id of ['density', 'title-number', 'power-word']) assert.equal(check(good, id)?.max, 0);
  });
  it('flags a year that has passed, and accepts this year', () => {
    assert.equal(check({ ...good, ownTitle: 'Safari costs 2021' }, 'old-year')?.status, 'bad');
    assert.equal(check({ ...good, ownTitle: 'Safari costs 2026' }, 'old-year')?.status, 'good');
  });
  it('warns when another page has the same main keyword', () => {
    assert.equal(check({ ...good, keywordAlsoOn: [{ label: 'Other tour' }] }, 'keyword-unique')?.status, 'bad');
  });
  it('skips photo description checks where the page writes them itself', () => {
    const result = scorePage({ ...good, altEditable: false });
    assert.ok(!result.checks.some((item) => item.id === 'keyword-alt' || item.id === 'alt-text'));
    assert.equal(result.score, 100);
  });
  it('puts the biggest losses first', () => {
    const fixes = topFixes(scorePage({ ...good, title: 'Our trips' }));
    assert.equal(fixes[0].id, 'keyword-title');
  });
  it('uses the agreed bands', () => {
    assert.deepEqual([bandOf(80), bandOf(79), bandOf(50), bandOf(49), bandOf(null)], ['good', 'fair', 'fair', 'poor', 'none']);
  });
});

describe('reading CMS records', () => {
  it('reads a tour with its itinerary', () => {
    const page = seoPageOf('tours', { id: '1', slug: 'x', title: 'Trip', seo_title: 'Safari', short_description: 'Short', full_description: '<p>Full</p>', highlights: ['Lions'], itinerary_days: [{ title: 'Arrival', description: 'Fly in', image_url: 'd.jpg' }] });
    assert.equal(page.path, '/tours/x');
    assert.equal(page.title, 'Safari | Goldfinch Adventures');
    assert.match(page.html, /<h3>Arrival<\/h3><p>Fly in<\/p>/);
    assert.equal(page.photos.length, 1);
    assert.equal(page.altEditable, false);
  });
  it('reads a structured guide: headings, links, photos and their descriptions', () => {
    const page = seoPageOf('blog_posts', {
      id: '2', slug: 'costs', title: 'Costs', blog_categories: { slug: 'safaris' },
      guide: { intro: '<p>Intro</p>', sections: [{ _id: 's1', title: 'Park fees', blocks: [{ _id: 'b1', type: 'image', image_url: 'p.jpg', alt: 'Gate' }, { _id: 'b2', type: 'related_links', items: [{ label: 'Tours', href: '/tours' }] }] }] }
    });
    assert.equal(page.path, '/blog/safaris/costs');
    assert.match(page.html, /<h2>Park fees<\/h2>/);
    assert.match(page.html, /<a href="\/tours">Tours<\/a>/);
    assert.deepEqual(page.photos, [{ url: 'p.jpg', alt: 'Gate' }]);
    assert.ok(!page.html.includes('b1') && !page.html.includes('related_links'));
  });
  it('escapes plain text so it cannot become markup', () => {
    const page = seoPageOf('travel_styles', { id: '3', slug: 's', name: 'S', description: '5 < 6 <script>x' });
    assert.ok(!page.html.includes('<script>'));
  });
  it('finds another page with the same main keyword, but not itself', () => {
    const all = [{ type: 'tours', id: '1', label: 'A', keywords: ['Safari from Zanzibar'] }, { type: 'tours', id: '2', label: 'B', keywords: ['safari  from zanzibar'] }];
    assert.deepEqual(keywordConflicts({ type: 'tours', id: '1', keyword: 'safari from zanzibar' }, all).map((item) => item.label), ['B']);
    assert.deepEqual(keywordConflicts({ type: 'tours', id: '1', keyword: '' }, all), []);
  });
  it('scores a record end to end', () => {
    const page = seoPageOf('tours', { id: '1', slug: '3-day-safari-from-zanzibar', title: '3-Day Safari from Zanzibar', full_description: good.html });
    assert.ok((scoreSeoPage(page, ['3 day safari from Zanzibar']).score ?? 0) >= 80);
  });
});
