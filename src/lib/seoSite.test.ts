/** What the SEO suite adds to the public website. Run with `npm run test:seo`. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fillAlt, isPlaceholderAlt, replaceAlt } from './altText';
import { linkPhrases, plainToHtml, type AutoLinker } from './autoLinks';
import { csvRecords, parseCsv, readCsvFile, toCsv } from './csv';
import { datesProblem, editedWhen, fromLocalInput, readWhen, stateOf, toLocalInput } from './redirectRules';
import { checkSchema, cleanImport, kindOf, readPath, SCHEMA_KINDS, writePath } from './seoSchemaTypes';
import { fillTemplate, locationsLd, pathMatches, templatesFor, typeOfRoute } from './seoTemplates';
import { durationSeconds, newsEntries, renderNewsSitemap, renderVideoSitemap, videoEntries } from './server/mediaSitemaps';

const linker = (rules: Array<[string, string, number?]>, path = '/tours/a', locale = 'en'): AutoLinker =>
  ({ rules: rules.map(([phrase, href, max = 1]) => ({ phrase, href, max_per_page: max })), path, locale, used: new Map() });
const run = (html: string, on: AutoLinker) => linkPhrases(html, on, Symbol());

test('links only the first use, as a whole word, in the writer’s own letters', () => {
  assert.equal(run('<p>See the serengeti. Serengeti again.</p>', linker([['Serengeti', '/destinations/serengeti']])), '<p>See the <a href="/destinations/serengeti">serengeti</a>. Serengeti again.</p>');
  assert.equal(run('<p>Serengetis and preSerengeti</p>', linker([['Serengeti', '/s']])), '<p>Serengetis and preSerengeti</p>');
  assert.equal(run('<p>Éléphant, phant</p>', linker([['phant', '/s']])), '<p>Éléphant, <a href="/s">phant</a></p>');
});
test('never links inside links, headings, tags or entities, or to the page itself', () => {
  const rules: Array<[string, string]> = [['safari', '/tours']];
  for (const html of ['<h2>Safari</h2>', '<h3>A <em>safari</em></h3>', '<p><a href="/x">safari days</a></p>', '<p><a href="/safari">x</a></p>']) assert.equal(run(html, linker(rules)), html);
  assert.equal(run('<p>Sun &amp; sea</p>', linker([['amp', '/x']])), '<p>Sun &amp; sea</p>');
  assert.equal(run('<p>safari</p>', linker(rules, '/tours/')), '<p>safari</p>');
  assert.equal(run('<p><a href="/tours">Our trips</a> and safari</p>', linker(rules)), '<p><a href="/tours">Our trips</a> and safari</p>');
});
test('the longest phrase wins and is not linked again by a shorter one', () => {
  assert.equal(run('<p>Ngorongoro Crater</p>', linker([['Ngorongoro', '/a'], ['Ngorongoro Crater', '/b']])), '<p><a href="/b">Ngorongoro Crater</a></p>');
});
test('the limit counts across all text blocks, and a block may be drawn again', () => {
  const on = linker([['lion', '/l']]);
  const first = Symbol();
  const linked = '<p>a <a href="/l">lion</a></p>';
  assert.equal(linkPhrases('<p>a lion</p>', on, first), linked);
  assert.equal(linkPhrases('<p>a lion</p>', on, Symbol()), '<p>a lion</p>');
  assert.equal(linkPhrases('<p>a lion</p>', on, first), linked);
  assert.equal((run('<p>lion lion lion</p>', linker([['lion', '/l', 2]])).match(/<a /g) ?? []).length, 2);
});
test('keeps the visitor in their language, and escapes what it writes', () => {
  assert.match(run('<p>safari</p>', linker([['safari', '/tours']], '/', 'de')), /href="\/de\/tours"/);
  assert.match(run('<p>park</p>', linker([['park', 'https://a.tz/?x=1&y="2"']])), /href="https:\/\/a\.tz\/\?x=1&amp;y=&quot;2&quot;" target="_blank" rel="noopener noreferrer"/);
  assert.equal(run(plainToHtml('<b>safari</b> & sea'), linker([['safari', '/t']])), '&lt;b&gt;<a href="/t">safari</a>&lt;/b&gt; &amp; sea');
  assert.equal(run('<p>a (b) c+</p>', linker([['(b) c+', '/t']])), '<p>a <a href="/t">(b) c+</a></p>');
});

test('templates reach the right pages', () => {
  assert.equal(pathMatches('/blog/*', '/blog/tips/x'), true);
  assert.equal(pathMatches('/blog/*', '/blogger'), false);
  assert.equal(pathMatches('/about/', '/About'), true);
  const item = { data: {}, types: ['tours'], paths: ['/about'], exclude: ['/tours/b'] };
  const hits = (type: 'tours' | null, path: string) => templatesFor([item], { type, path }).length;
  assert.deepEqual([hits('tours', '/tours/a'), hits('tours', '/tours/b'), hits(null, '/about'), hits(null, '/contact')], [1, 0, 1, 0]);
  assert.equal(typeOfRoute('/tours/[slug]'), 'tours');
  assert.equal(typeOfRoute('/[slug]'), 'safari_packages');
  assert.equal(typeOfRoute('/compare/[kind=compareKind]'), null);
  assert.equal(typeOfRoute('/tours'), null);
});
test('a template never sends empty values', () => {
  const vars = { title: 'T', description: '', url: 'https://x/', image: '' };
  assert.deepEqual(fillTemplate({ '@type': 'Event', name: '%title% live', description: '%description%', image: '%image%', location: { '@type': 'Place', name: '' }, list: [''], n: 0 }, vars), { '@type': 'Event', name: 'T live', n: 0 });
});
test('an office lists only what was filled in', () => {
  const base = { id: 'a', name: 'Arusha office', street: '', city: '', country: 'Tanzania', phone: '', email: '', hours: '', latitude: null, longitude: null };
  assert.deepEqual(Object.keys(locationsLd([base], 'https://x/')[0]), ['@id', '@type', 'name', 'url', 'parentOrganization']);
  assert.deepEqual(locationsLd([{ ...base, hours: 'Mo-Fr 08:00-17:00, Sa 09:00-12:00' }], 'https://x/')[0].openingHours, ['Mo-Fr 08:00-17:00', 'Sa 09:00-12:00']);
  assert.equal(locationsLd([{ ...base, name: ' ' }], 'https://x/').length, 0);
});

test('schema forms: reading, writing and checking', () => {
  const event = SCHEMA_KINDS.find((kind) => kind.type === 'Event')!;
  const next = writePath(event.base, 'location.name', 'Arusha');
  assert.equal(readPath(next, 'location.name'), 'Arusha');
  assert.equal(readPath(next, 'location.@type'), 'Place');
  assert.equal(readPath(event.base, 'location.name'), '');
  assert.ok(checkSchema(event.base).must.length >= 4);
  assert.ok(checkSchema({ '@type': 'Product', aggregateRating: { ratingValue: 5 } }).good[0].startsWith('Ratings'));
  assert.equal(kindOf({ '@type': 'Recipe' }).type, 'Custom');
  const video = { '@type': 'VideoObject', name: 'a', description: 'b', thumbnailUrl: 'https://x/t.jpg', uploadDate: '2026-12-01' };
  assert.deepEqual(checkSchema(video).must, ['Give the player address or the video file address.']);
});
test('imported data leaves the other company’s identity and ratings behind', () => {
  assert.deepEqual(cleanImport({ '@context': 'x', '@id': 'y', '@type': 'Product', name: 'n', aggregateRating: {}, offers: [{ '@id': 'z', price: 1 }] }), { '@type': 'Product', name: 'n', offers: [{ price: 1 }] });
});

test('video sitemap: complete videos on exact pages only', () => {
  const data = { '@type': 'VideoObject', name: 'A & B', description: 'd', thumbnailUrl: '/t.jpg', embedUrl: 'https://www.youtube.com/embed/x', duration: 'PT1M30S', uploadDate: '2026-12-01' };
  const entries = videoEntries([{ data, types: [], paths: ['/about', '/blog/*'], exclude: [] }, { data: { ...data, thumbnailUrl: '' }, types: [], paths: ['/x'], exclude: [] }], 'https://s.com');
  assert.equal(entries.length, 1);
  const xml = renderVideoSitemap(entries);
  assert.match(xml, /<loc>https:\/\/s\.com\/about<\/loc>/);
  assert.match(xml, /A &amp; B/);
  assert.match(xml, /<video:duration>90<\/video:duration>/);
  assert.equal(durationSeconds('90'), null);
});
test('news sitemap: the last two days, nothing hidden, nothing from the future', () => {
  const now = Date.parse('2026-12-11T12:00:00Z');
  const post = (slug: string, published_at: string | null, extra = {}) => ({ slug, title: slug, published_at, status: 'published', category: 'tips', ...extra });
  const entries = newsEntries([post('new', '2026-12-11T08:00:00Z'), post('old', '2026-12-08T08:00:00Z'), post('future', '2026-12-12T08:00:00Z'), post('none', null), post('draft', '2026-12-11T08:00:00Z', { status: 'draft' }), post('hidden', '2026-12-11T08:00:00Z')],
    [{ path: '/blog/tips/hidden', robots: 'noindex' } as never], 'https://s.com', now);
  assert.deepEqual(entries.map((entry) => entry.loc), ['https://s.com/blog/tips/new']);
  assert.match(renderNewsSitemap(entries, 'Gold & Finch'), /<news:name>Gold &amp; Finch<\/news:name><news:language>en<\/news:language>/);
});

test('CSV survives commas, quotes, line breaks and formulas', () => {
  const rows = [['a', 'b'], ['x, "y"', 'line\nbreak'], ['=1+1', '-5']];
  const back = csvRecords(toCsv(rows));
  assert.deepEqual(back, [{ a: 'x, "y"', b: 'line\nbreak' }, { a: '=1+1', b: '-5' }]);
  assert.match(toCsv(rows), /'=1\+1/);
  assert.deepEqual(parseCsv('a;b\r\n1;2\r\n'), [['a', 'b'], ['1', '2']]);
});

test('fills a photo description only when the photo has what the pattern needs', () => {
  assert.equal(fillAlt('%caption%, %name%', { caption: ' Lioness  resting ', owner: 'Serengeti' }), 'Lioness resting, Serengeti');
  assert.equal(fillAlt('%caption%', { caption: '  ', owner: 'Serengeti' }), null);
  assert.equal(fillAlt('%caption%', { caption: 'From $1,615 $& up', owner: '' }), 'From $1,615 $& up');
});

test('replaces words in a photo description, and never leaves it empty', () => {
  assert.equal(replaceAlt('A Lion (male) near a lion cub', 'lion', 'lioness'), 'A lioness (male) near a lioness cub');
  assert.equal(replaceAlt('Crater (rim) view', '(rim) ', ''), 'Crater view');
  assert.equal(replaceAlt('Safari car', 'safari', '$&'), '$& car');
  assert.equal(replaceAlt('Lion', 'lion', ''), null);
  assert.equal(replaceAlt('Lion', 'zebra', 'x'), null);
  assert.equal(replaceAlt('Lion', '  ', 'x'), null);
});

test('spots photo descriptions that say nothing about the photo', () => {
  assert.ok(isPlaceholderAlt('Safari Haven Tented Camp — photo 8', 'Safari Haven Tented Camp'));
  assert.ok(isPlaceholderAlt('arusha lodge', 'Arusha Lodge'));
  assert.ok(!isPlaceholderAlt('Lioness and two cubs in tall grass', 'Serengeti'));
  assert.ok(!isPlaceholderAlt('', ''));
});

test('a redirect is active only between its dates', () => {
  const now = Date.parse('2026-12-11T09:00:00Z');
  assert.equal(stateOf({ is_active: true }, now), 'active');
  assert.equal(stateOf({ is_active: true, starts_at: '2026-12-12T00:00:00Z' }, now), 'scheduled');
  assert.equal(stateOf({ is_active: true, ends_at: '2026-12-11T09:00:00Z' }, now), 'ended');
  assert.equal(stateOf({ is_active: false, starts_at: '2026-12-12T00:00:00Z' }, now), 'inactive');
});

test('redirect dates survive the trip through the form and the CSV file', () => {
  const moment = '2026-12-20T15:30:00.000Z';
  assert.equal(fromLocalInput(toLocalInput(moment)), moment);
  assert.equal(toLocalInput(null), '');
  assert.equal(fromLocalInput(''), null);
  assert.equal(readWhen(moment), moment);
  assert.equal(readWhen('2026-12-20T15:30:00+00:00'), moment);
  assert.equal(readWhen('2026-12-20'), new Date(2026, 11, 20).toISOString());
  assert.equal(readWhen(' '), null);
  assert.equal(readWhen('03/04/2026'), undefined);
  assert.equal(readWhen('2026-13-45'), undefined);
  assert.equal(readWhen('2026-06-31 18:00'), undefined);
  assert.equal(readWhen('2026-02-29'), undefined);
  assert.ok(readWhen('2028-02-29'));
  assert.equal(editedWhen('', moment), null);
  assert.equal(editedWhen('202618-12-31T00:00', null), undefined);
  const exact = '2026-12-31T20:59:59Z';
  assert.equal(editedWhen(toLocalInput(exact), exact), exact);
  assert.match(datesProblem(301, null, moment) ?? '', /temporary/);
  assert.equal(datesProblem(302, null, moment), null);
});

test('a CSV saved by Excel on Windows keeps its accents', async () => {
  const latin = new Blob([Uint8Array.from([0x2f, 0xfc, 0x62, 0x65, 0x72])]);
  assert.equal(await readCsvFile(latin), '/über');
  assert.equal(await readCsvFile(new Blob(['/über'])), '/über');
});
