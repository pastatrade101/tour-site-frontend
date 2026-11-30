// schema.org JSON-LD builders (SRS v2.0 §7.4). Pair with <JsonLd data={...} />.
import type { KnownLocale } from '$lib/i18n';
import { translateIn } from '$lib/i18n/ui';
import { toMetaText, toPlainText } from '$lib/richText';

const brandName = 'Goldfinch Adventures';

/**
 * Keep the operator name in document titles without producing the very common
 * "… | Goldfinch Adventures | Goldfinch Adventures" CMS mistake.
 */
export const titleWithBrand = (value: string | null | undefined, fallback: string): string => {
  const title = String(value ?? '').trim() || fallback;
  return title.toLowerCase().includes(brandName.toLowerCase()) ? title : `${title} | ${brandName}`;
};

/** What a page's load hands the root layout, the one owner of the document head. */
export type PageSeo = {
  title?: string;
  description?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  imageAlt?: string;
  type?: 'article' | 'website';
  /** Part of the page's own address after the path, such as `?page=2` (see listPageSearch). */
  canonicalSearch?: string;
};

/** Tours shown per page on /tours. The page and its canonical both use it. */
export const TOURS_PER_PAGE = 12;

/**
 * The `?page=N` of a numbered list page, for its canonical. Page 2 onwards is
 * its own page with its own items, so it names itself rather than page 1
 * (Google: do not point a series at its first page). Only a plain `?page=N`
 * address counts. A filtered list keeps the bare path, as before. A number
 * past the end names the last page, which is what the visitor sees there.
 */
export const listPageSearch = (url: URL, total: number, perPage: number): string => {
  const keys = [...url.searchParams.keys()];
  if (keys.length !== 1 || keys[0] !== 'page') return '';
  const asked = Number(url.searchParams.get('page'));
  if (!Number.isSafeInteger(asked) || asked < 2) return '';
  const page = Math.min(asked, Math.max(1, Math.ceil(total / perPage)));
  return page > 1 ? `?page=${page}` : '';
};

type ThemeRecord = {
  name?: unknown;
  meta_title?: unknown;
  meta_description?: unknown;
  short_description?: unknown;
  description?: unknown;
};

const themeName = (theme: ThemeRecord, fallback = '') => String(theme.name ?? '').trim() || fallback;
const sameText = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * A trip theme (a tour category) has two pages: the full guide under Safari
 * Styles and a short page under Experiences. The guide carries the editor's
 * search title and description from the CMS, unchanged.
 */
export const safariStyleSeoText = (theme: ThemeRecord, fallbackName = '') => ({
  title: titleWithBrand(String(theme.meta_title ?? ''), themeName(theme, fallbackName)),
  description: toMetaText(theme.meta_description || theme.short_description || theme.description || '', 160)
});

/**
 * The short Experiences page is named by its own heading and its section, as
 * its breadcrumb reads, and described by its own visible intro. So it never
 * repeats the guide's title or description. If its intro is the same text,
 * the description lists the trips the page shows. Nothing visible changes.
 */
export const experienceSeoText = (
  theme: ThemeRecord,
  tripTitles: string[],
  locale: KnownLocale,
  fallbackName = ''
): { title: string; description: string } => {
  const name = themeName(theme, fallbackName);
  const guide = safariStyleSeoText(theme, fallbackName);
  const title = `${name} | ${translateIn(locale, 'nav.experiences')} | ${brandName}`;
  const trips = tripTitles.map((trip) => String(trip ?? '').trim()).filter(Boolean);
  const candidates = [
    toMetaText(theme.description || '', 160),
    toMetaText(theme.short_description || '', 160),
    trips.length ? toMetaText(`${name}: ${trips.join(' · ')}`, 160) : ''
  ];
  const description = candidates.find((text) => text && !sameText(text, guide.description)) ?? '';
  return { title, description };
};

/**
 * Head text for a page whose wording is interface copy: the page's own label
 * (as in the menu or the eyebrow above its heading) with the brand, and the
 * sentence already shown under its heading — in the page's language. Nothing
 * new is written; it is the same dictionary entries the page displays.
 */
export const dictionarySeo = (locale: string, titleKey: string, descriptionKey: string): PageSeo => ({
  title: titleWithBrand(null, translateIn(locale as KnownLocale, titleKey)),
  description: translateIn(locale as KnownLocale, descriptionKey)
});

/** Company facts as Settings holds them (see routes/+layout.ts). */
export type OrganizationFacts = {
  legalName?: string;
  email?: string;
  telephone?: string;
  streetAddress?: string;
  city?: string;
  country?: string;
  mapsUrl?: string;
  sameAs?: string[];
};

/**
 * The organisation's contact facts for its schema.org entity. Every property
 * is optional and an empty one is left out — nothing is guessed or filled in.
 */
export const organizationFactsLd = (facts: OrganizationFacts | null | undefined): Record<string, unknown> => {
  if (!facts) return {};
  const clean = (value?: string) => String(value ?? '').trim();
  const [street, city, country] = [clean(facts.streetAddress), clean(facts.city), clean(facts.country)];
  const sameAs = (facts.sameAs ?? []).map(clean).filter((url) => /^https:\/\/\S+$/i.test(url));
  return {
    ...(clean(facts.legalName) ? { legalName: clean(facts.legalName) } : {}),
    ...(clean(facts.email) ? { email: clean(facts.email) } : {}),
    ...(clean(facts.telephone) ? { telephone: clean(facts.telephone) } : {}),
    ...(street || city || country
      ? {
          address: {
            '@type': 'PostalAddress',
            ...(street ? { streetAddress: street } : {}),
            ...(city ? { addressLocality: city } : {}),
            ...(country ? { addressCountry: country } : {})
          }
        }
      : {}),
    ...(/^https:\/\/\S+$/i.test(clean(facts.mapsUrl)) ? { hasMap: clean(facts.mapsUrl) } : {}),
    ...(sameAs.length ? { sameAs } : {})
  };
};

export const breadcrumbLd =(origin: string, items: { name: string; path: string }[]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: it.name,
    item: `${origin}${it.path}`
  }))
});

export const faqLd = (faqs: { q: string; a: string }[]) => ({
  '@type': 'FAQPage',
  mainEntity: faqs.map((f) => ({
    '@type': 'Question',
    name: f.q,
    acceptedAnswer: { '@type': 'Answer', text: toPlainText(f.a).replace(/\s+/g, ' ').trim() }
  }))
});

// AggregateRating attached to the tour operator (TravelAgency) so Google can show
// review stars. Optionally embeds a few individual reviews. Only emit when there
// is at least one approved review — Google flags AggregateRating with count 0.
export const aggregateRatingLd = (opts: {
  name: string;
  url: string;
  ratingValue: number;
  reviewCount: number;
  reviews?: { author: string; rating: number; body: string; datePublished?: string }[];
}) => ({
  '@type': 'TravelAgency',
  name: opts.name,
  url: opts.url,
  aggregateRating: {
    '@type': 'AggregateRating',
    ratingValue: opts.ratingValue,
    reviewCount: opts.reviewCount,
    bestRating: 5,
    worstRating: 1
  },
  ...(opts.reviews?.length
    ? {
        review: opts.reviews.map((r) => ({
          '@type': 'Review',
          author: { '@type': 'Person', name: r.author },
          reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 },
          reviewBody: r.body,
          ...(r.datePublished ? { datePublished: r.datePublished } : {})
        }))
      }
    : {})
});
