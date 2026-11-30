// schema.org JSON-LD builders (SRS v2.0 §7.4). Pair with <JsonLd data={...} />.
import type { KnownLocale } from '$lib/i18n';
import { translateIn } from '$lib/i18n/ui';
import { toPlainText } from '$lib/richText';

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
