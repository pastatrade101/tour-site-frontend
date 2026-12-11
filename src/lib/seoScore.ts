/**
 * The SEO score: fixed rules, no AI and no network.
 *
 * One engine for the editors and the SEO dashboard, so the two can never show
 * different numbers for the same page. It scores what our own pages output
 * (see $lib/seoContent), not raw form fields.
 *
 * The score says how completely a page covers its focus keyword and the basics.
 * It is not a ranking prediction, and Google does not use it. Checks that push
 * people towards bad writing (keyword density, "power words") are shown as
 * information and never cost points.
 */
import { DESCRIPTION_MAX_CHARS, DESCRIPTION_MIN_CHARS, TITLE_MAX_CHARS, TITLE_MAX_PX } from '$lib/seoPreview';

export type ScoreStatus = 'good' | 'partial' | 'bad' | 'info';
export type ScoreGroup = 'basic' | 'additional' | 'title' | 'content';
export type ScoreCheck = {
  id: string;
  group: ScoreGroup;
  status: ScoreStatus;
  label: string;
  /** What to do about it, or why it matters. */
  help: string;
  points: number;
  max: number;
};
export type Band = 'good' | 'fair' | 'poor' | 'none';

export type ScoreInput = {
  /** The title and description exactly as the page outputs them. */
  title: string;
  /** The title without the brand added at the end. */
  ownTitle?: string;
  description: string;
  /** Site path without the domain, e.g. /tours/4-day-safari. */
  path: string;
  /** The page's own text as HTML, in reading order. */
  html: string;
  images: Array<{ url: string; alt: string }>;
  /** False when the page writes photo descriptions itself, so an editor cannot change them. */
  altEditable?: boolean;
  /** Main keyword first. */
  keywords: string[];
  siteHost?: string;
  /** Guideline word count for this kind of page. */
  targetWords?: number;
  /** Long articles get a contents list drawn by the page itself. */
  autoContents?: boolean;
  /** Other pages using the same main keyword. */
  keywordAlsoOn?: Array<{ label: string }>;
  titlePx?: number | null;
  currentYear?: number;
};

export type ScoreResult = {
  /** null when the page has no focus keyword: nothing to score against. */
  score: number | null;
  band: Band;
  checks: ScoreCheck[];
  stats: { words: number; density: number; uses: number; internalLinks: number; externalLinks: number; images: number };
  keywordUse: Array<{ keyword: string; uses: number; inTitle: boolean; inDescription: boolean; inHeading: boolean }>;
};

export const SCORE_GOOD = 80;
export const SCORE_FAIR = 50;
export const URL_MAX_CHARS = 75;

export const bandOf = (score: number | null): Band =>
  score === null ? 'none' : score >= SCORE_GOOD ? 'good' : score >= SCORE_FAIR ? 'fair' : 'poor';
export const BAND_LABELS: Record<Band, string> = { good: 'Good', fair: 'Fair', poor: 'Poor', none: 'No keyword' };

export const GROUPS: Array<{ id: ScoreGroup; label: string }> = [
  { id: 'basic', label: 'Basic SEO' },
  { id: 'additional', label: 'Additional' },
  { id: 'title', label: 'Title readability' },
  { id: 'content', label: 'Content readability' }
];

// ── Text ─────────────────────────────────────────────────────────────────────

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…' };
const decode = (value: string): string =>
  value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, body: string) => {
    if (body[0] === '#') {
      const code = body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return NAMED[body.toLowerCase()] ?? match;
  });

const strip = (html: string): string => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Lower case, no accents, punctuation or hyphens: "4-Day Safari!" → "4 day safari". */
export const normaliseText = (value: string): string =>
  value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’‘]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** "safaris" and "safari" count as the same word; short words are left alone. */
const stem = (word: string): string =>
  word.length > 4 && word.endsWith('ies') ? `${word.slice(0, -3)}y`
  : word.length > 3 && word.endsWith('s') && !/(ss|us)$/.test(word) ? word.slice(0, -1)
  : word;
const wordsOf = (value: string): string[] => normaliseText(value).split(' ').filter(Boolean).map(stem);

/** How many times the phrase appears, word for word. */
export const countPhrase = (text: string[], phrase: string[]): number => {
  if (!phrase.length) return 0;
  let found = 0;
  for (let i = 0; i + phrase.length <= text.length; i += 1) {
    if (phrase.every((word, offset) => text[i + offset] === word)) {
      found += 1;
      i += phrase.length - 1;
    }
  }
  return found;
};
const SMALL_WORDS = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'vs', 'with']);
const hasAllWords = (text: string[], phrase: string[]): boolean => {
  const set = new Set(text);
  const needed = phrase.filter((word) => !SMALL_WORDS.has(word));
  return needed.length > 0 && needed.every((word) => set.has(word));
};
/** Exact phrase, or every word somewhere, or not there. */
const presence = (value: string, phrase: string[]): 'exact' | 'words' | 'none' => {
  const text = wordsOf(value);
  return countPhrase(text, phrase) ? 'exact' : hasAllWords(text, phrase) ? 'words' : 'none';
};

export const headingsOf = (html: string): string[] =>
  [...html.matchAll(/<h([2-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map((match) => strip(match[2])).filter(Boolean);

export const linksOf = (html: string): Array<{ href: string; text: string }> =>
  [...html.matchAll(/<a\b[^>]*?\bhref\s*=\s*("([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi)]
    .map((match) => ({ href: decode(match[2] ?? match[3] ?? '').trim(), text: strip(match[4]) }))
    .filter((link) => link.href);

/** Links to a page, not #anchors, mailto: or tel:. `internal` = our own site. */
export const classifyLink = (href: string, siteHost: string): 'internal' | 'external' | 'other' => {
  if (/^(#|mailto:|tel:|sms:|javascript:)/i.test(href)) return 'other';
  if (/^\/(?!\/)/.test(href)) return 'internal';
  try {
    const url = new URL(href, `https://${siteHost}`);
    if (!/^https?:$/.test(url.protocol)) return 'other';
    const bare = (host: string) => host.toLowerCase().replace(/^www\./, '');
    return bare(url.hostname) === bare(siteHost) ? 'internal' : 'external';
  } catch {
    return 'other';
  }
};

const paragraphsOf = (html: string): string[] =>
  [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((match) => strip(match[1])).filter(Boolean);
const wordCount = (value: string): number => normaliseText(value).split(' ').filter(Boolean).length;

const POWER_WORDS = ['best', 'complete', 'easy', 'essential', 'exclusive', 'expert', 'guide', 'hidden', 'honest', 'luxury', 'perfect', 'private', 'proven', 'real', 'simple', 'ultimate', 'unforgettable'];

// ── The rules ────────────────────────────────────────────────────────────────

export const scorePage = (input: ScoreInput): ScoreResult => {
  const siteHost = input.siteHost || 'goldfinch-adventures.com';
  const keywords = input.keywords.map((item) => item.trim()).filter(Boolean);
  const main = keywords[0] ?? '';
  const phrase = wordsOf(main);
  const named = main ? `“${main}”` : 'the focus keyword';

  const body = strip(input.html);
  const bodyWords = wordsOf(body);
  const words = bodyWords.length;
  const headings = headingsOf(input.html);
  const paragraphs = paragraphsOf(input.html);
  const links = linksOf(input.html).map((link) => classifyLink(link.href, siteHost));
  const internalLinks = links.filter((kind) => kind === 'internal').length;
  const externalLinks = links.filter((kind) => kind === 'external').length;
  const uses = countPhrase(bodyWords, phrase);
  const density = words ? (uses / words) * 100 : 0;
  const target = input.targetWords ?? 600;
  const ownTitle = input.ownTitle ?? input.title;
  const slug = (input.path.split('/').filter(Boolean).pop() ?? '').replace(/-/g, ' ');

  const checks: ScoreCheck[] = [];
  const add = (group: ScoreGroup, id: string, max: number, share: number, label: string, help: string) => {
    const points = Math.round(max * Math.max(0, Math.min(1, share)) * 10) / 10;
    checks.push({ id, group, max, points, label, help, status: max === 0 ? 'info' : share >= 1 ? 'good' : share > 0 ? 'partial' : 'bad' });
  };
  const note = (group: ScoreGroup, id: string, label: string, help: string) => add(group, id, 0, 0, label, help);

  // Basic
  if (phrase.length) {
    const inTitle = presence(input.title, phrase);
    add('basic', 'keyword-title', 14, inTitle === 'exact' ? 1 : inTitle === 'words' ? 0.6 : 0,
      inTitle === 'exact' ? `The SEO title contains ${named}` : inTitle === 'words' ? 'The SEO title has the words, but not together' : `The SEO title does not contain ${named}`,
      'The title is the strongest signal on the page and the first thing people read in Google.');
    const inDescription = presence(input.description, phrase);
    add('basic', 'keyword-description', 7, inDescription === 'exact' ? 1 : inDescription === 'words' ? 0.7 : 0,
      inDescription === 'none' ? `The description does not contain ${named}` : inDescription === 'exact' ? `The description contains ${named}` : 'The description has the words, but not together',
      'It does not lift rankings by itself, but Google shows matching words in bold, which helps people choose your result.');
    const slugWords = wordsOf(slug);
    const inUrl = countPhrase(slugWords, phrase) > 0 || hasAllWords(slugWords, phrase);
    add('basic', 'keyword-url', 8, inUrl ? 1 : 0, inUrl ? 'The web address contains the keyword' : 'The web address does not contain the keyword',
      'Do not change the address of a live page only for this: the old address must then be redirected. Use it for new pages.');
    // At least the first 60 words, so a short page is not judged on one sentence.
    const opening = bodyWords.slice(0, Math.max(60, Math.ceil(words * 0.1)));
    const early = countPhrase(opening, phrase) > 0;
    add('basic', 'keyword-opening', 6, early ? 1 : hasAllWords(opening, phrase) ? 0.5 : 0,
      early ? 'The keyword appears near the start of the text' : 'The keyword is not near the start of the text',
      'Say what the page is about in the first lines. Readers and search engines both look there first.');
    add('basic', 'keyword-content', 7, uses > 0 ? 1 : hasAllWords(bodyWords, phrase) ? 0.5 : 0,
      uses > 0 ? `The text uses the keyword ${uses} ${uses === 1 ? 'time' : 'times'}` : 'The text never uses the exact keyword',
      'Use it where it reads naturally. Repeating it does not help.');
  } else {
    note('basic', 'no-keyword', 'Add a focus keyword to get a score', 'Choose the phrase a traveller would type into Google to find this page, for example “3 day safari from Zanzibar”.');
  }
  add('basic', 'length', 8, words >= target ? 1 : words >= target * 0.5 ? 0.6 : words >= target * 0.25 ? 0.3 : 0,
    `The text is ${words.toLocaleString('en')} words long`,
    words >= target ? 'Enough to answer the question properly.' : `Pages like this usually need about ${target.toLocaleString('en')} words to answer everything a traveller asks. Add useful detail, not filler.`);
  const describedLength = input.description.length;
  add('basic', 'description-length', 5, !describedLength ? 0 : describedLength < DESCRIPTION_MIN_CHARS || describedLength > DESCRIPTION_MAX_CHARS + 1 ? 0.5 : 1,
    !describedLength ? 'The page has no description' : `The description is ${describedLength} characters`,
    `Aim for ${DESCRIPTION_MIN_CHARS} to ${DESCRIPTION_MAX_CHARS} characters.`);

  // Additional
  if (phrase.length) {
    const headingHit = headings.some((heading) => presence(heading, phrase) === 'exact') ? 1 : headings.some((heading) => presence(heading, phrase) === 'words') ? 0.6 : 0;
    add('additional', 'keyword-heading', 5, headingHit, headingHit ? 'A subheading uses the keyword' : 'No subheading uses the keyword',
      'One subheading with the keyword, or a close wording of it, is enough.');
    const altHit = input.images.some((image) => presence(image.alt, phrase) !== 'none');
    if (input.altEditable !== false) add('additional', 'keyword-alt', 4, altHit ? 1 : 0, altHit ? 'A photo description contains the keyword' : 'No photo description contains the keyword',
      'Describe what the photo shows. Use the keyword only if it is true of the photo.');
    const shared = input.keywordAlsoOn ?? [];
    add('additional', 'keyword-unique', 6, shared.length ? 0 : 1,
      shared.length ? `Also the main keyword of ${shared.slice(0, 2).map((item) => item.label).join(' and ')}${shared.length > 2 ? ` and ${shared.length - 2} more` : ''}` : 'No other page uses this main keyword',
      'Two pages aiming at the same search compete with each other. Give each page its own keyword.');
    note('additional', 'density', `Keyword density is ${density.toFixed(1)}%`, density > 2.5 ? 'That is a lot of repetition. Read it aloud; if it sounds forced, use other words.' : 'For information only. There is no ideal number, and it does not change the score.');
    if (phrase.length === 1) note('additional', 'broad-keyword', `${named} is a single word`, 'Single words are very broad and hard to rank for. A longer phrase brings people who know what they want.');
  }
  const pathLength = input.path.length;
  add('additional', 'url-length', 3, pathLength <= URL_MAX_CHARS ? 1 : 0, `The web address is ${pathLength} characters`, `Up to ${URL_MAX_CHARS} characters is easy to read and share. Leave live addresses as they are.`);
  add('additional', 'internal-links', 6, internalLinks >= 2 ? 1 : internalLinks === 1 ? 0.6 : 0,
    internalLinks ? `The text has ${internalLinks} ${internalLinks === 1 ? 'link' : 'links'} to our own pages` : 'The text has no links to our own pages',
    'Link to related tours, destinations and articles inside the text. It helps visitors go further and helps Google find the pages.');
  note('additional', 'external-links', externalLinks ? `The text has ${externalLinks} ${externalLinks === 1 ? 'link' : 'links'} to other websites` : 'The text has no links to other websites',
    'Useful in articles when you quote a fact, for example the park authority’s fees page. Not needed on tour pages.');

  // Title
  if (phrase.length) {
    const titleWords = wordsOf(input.title);
    const at = titleWords.findIndex((_, i) => phrase.every((word, offset) => titleWords[i + offset] === word));
    add('title', 'keyword-start', 5, at === -1 ? 0 : at <= titleWords.length / 2 ? 1 : 0.5,
      at === -1 ? 'The exact keyword is not in the title' : at <= titleWords.length / 2 ? 'The keyword is in the first half of the title' : 'The keyword comes late in the title',
      'Long titles are cut off on the right, so put the important words first.');
  }
  const wide = typeof input.titlePx === 'number';
  const titleFits = wide ? input.titlePx! <= TITLE_MAX_PX : input.title.length <= TITLE_MAX_CHARS;
  add('title', 'title-length', 5, !input.title ? 0 : titleFits ? 1 : 0.4,
    !input.title ? 'The page has no title' : titleFits ? `The title fits (${input.title.length} characters)` : `The title will probably be cut off (${input.title.length} characters)`,
    `Aim for about ${TITLE_MAX_CHARS} characters including the brand name.`);
  const thisYear = input.currentYear ?? new Date().getFullYear();
  const oldYear = (ownTitle.match(/\b20\d\d\b/g) ?? []).map(Number).find((year) => year < thisYear);
  if (oldYear) add('title', 'old-year', 4, 0, `The title still says ${oldYear}`, 'An old year tells people the page is out of date. Update the page and the year, or remove it.');
  else add('title', 'old-year', 4, 1, 'The title has no outdated year', 'A past year in the title makes people skip the result.');
  note('title', 'title-number', /\d/.test(ownTitle) ? 'The title has a number' : 'The title has no number', 'A number such as the days or the price is concrete and stands out. Use it only when it fits.');
  const power = wordsOf(ownTitle).find((word) => POWER_WORDS.includes(word));
  note('title', 'power-word', power ? `The title uses a strong word: “${power}”` : 'The title uses no strong word', 'Words such as “private”, “complete” or “honest” can earn the click, if they are true. For information only.');

  // Content
  const longOnes = paragraphs.filter((paragraph) => wordCount(paragraph) > 120).length;
  add('content', 'short-paragraphs', 5, !paragraphs.length ? (words ? 0.5 : 0) : longOnes === 0 ? 1 : longOnes === 1 ? 0.6 : 0,
    !paragraphs.length ? 'The text is not split into paragraphs' : longOnes ? `${longOnes} ${longOnes === 1 ? 'paragraph is' : 'paragraphs are'} longer than 120 words` : 'Paragraphs are short',
    'Most visitors read on a phone. Keep each paragraph to one idea.');
  const needsHeadings = words >= 300;
  add('content', 'subheadings', 5, !needsHeadings ? 1 : headings.length >= 2 ? 1 : headings.length === 1 ? 0.6 : 0,
    headings.length ? `The text has ${headings.length} ${headings.length === 1 ? 'subheading' : 'subheadings'}` : needsHeadings ? 'The text has no subheadings' : 'The text is short enough without subheadings',
    'Subheadings let people jump to what they need. Use the heading buttons, not bold text.');
  add('content', 'images', 4, input.images.length >= 2 ? 1 : input.images.length === 1 ? 0.7 : 0,
    input.images.length ? `The page has ${input.images.length} ${input.images.length === 1 ? 'photo' : 'photos'}` : 'The page has no photos', 'Real photos of the trip help people decide.');
  const missingAlt = input.images.filter((image) => !image.alt.trim()).length;
  if (input.images.length && input.altEditable !== false) add('content', 'alt-text', 4, missingAlt === 0 ? 1 : missingAlt < input.images.length ? 0.5 : 0,
    missingAlt ? `${missingAlt} ${missingAlt === 1 ? 'photo has' : 'photos have'} no description` : 'Every photo has a description', 'Descriptions are read aloud to blind visitors and help the photos appear in Google Images.');
  if (input.autoContents !== undefined) note('content', 'contents', input.autoContents ? 'The page shows a contents list' : 'The page shows no contents list', 'Articles build their “On this page” list from the subheadings automatically.');

  const max = checks.reduce((sum, check) => sum + check.max, 0);
  const points = checks.reduce((sum, check) => sum + check.points, 0);
  const score = phrase.length && max ? Math.round((points / max) * 100) : null;
  return {
    score,
    band: bandOf(score),
    checks,
    stats: { words, density: Math.round(density * 100) / 100, uses, internalLinks, externalLinks, images: input.images.length },
    keywordUse: keywords.map((keyword) => {
      const other = wordsOf(keyword);
      return {
        keyword,
        uses: countPhrase(bodyWords, other),
        inTitle: presence(input.title, other) !== 'none',
        inDescription: presence(input.description, other) !== 'none',
        inHeading: headings.some((heading) => presence(heading, other) !== 'none')
      };
    })
  };
};

/** What still costs the most points, biggest first. */
export const topFixes = (result: ScoreResult, limit = 3): ScoreCheck[] =>
  result.checks.filter((check) => check.max > check.points).sort((a, b) => b.max - b.points - (a.max - a.points)).slice(0, limit);
