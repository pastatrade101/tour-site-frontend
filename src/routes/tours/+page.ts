import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import type { Destination, FAQ, Review, ReviewSummary, Tour, TravelStyle } from '$lib/types';
import { API_URL } from '$lib/config/env';
import { localeFromPath, withLocale } from '$lib/i18n';
import { cachedJson } from '$lib/cache';
import { generalFaqQuery } from '$lib/faqEntities';
import { translateIn } from '$lib/i18n/ui';
import { listPageSearch, TOURS_PER_PAGE } from '$lib/seo';
import type { KnownLocale } from '$lib/i18n';

const items = <T>(r: PromiseSettledResult<{ data?: { items?: T[] } }>) =>
  r.status === 'fulfilled' ? r.value?.data?.items ?? [] : [];
const value = <T>(r: PromiseSettledResult<{ data?: T }>) =>
  r.status === 'fulfilled' ? r.value?.data ?? null : null;

// SSR-load the published tours so the grid is in the initial HTML (no loading
// flash). All filtering is client-side over this base list, so the fetch is the
// same regardless of the URL filters. The supporting content below the grid
// (parks, reviews, FAQs, photos) loads in parallel and each part fails soft —
// a slow or missing endpoint must never blank the tour list.
export const load: PageLoad = async ({ fetch, url }) => {
  // Active locale from the URL prefix; the API merges published
  // translations and falls back per field to the default language.
  const locale = localeFromPath(url.pathname);
  const [tours, destinations, reviews, reviewSummary, faqs, gallery, travelStyles, homeSections] = await Promise.allSettled([
    cachedJson<{ data?: { items?: Tour[] } }>(withLocale(`${API_URL}/tours?status=published&limit=100`, locale), fetch),
    cachedJson<{ data?: { items?: Destination[] } }>(withLocale(`${API_URL}/destinations?status=published&limit=8`, locale), fetch),
    cachedJson<{ data?: { items?: Review[] } }>(`${API_URL}/reviews?status=approved&limit=6`, fetch),
    cachedJson<{ data?: ReviewSummary }>(`${API_URL}/reviews/summary`, fetch),
    // General questions only: this is the index, so no single tour's or park's
    // questions belong here.
    cachedJson<{ data?: { items?: FAQ[] } }>(withLocale(`${API_URL}/faqs?${generalFaqQuery(8)}`, locale), fetch),
    cachedJson<{ data?: { items?: Record<string, unknown>[] } }>(
      `${API_URL}/gallery?status=published&media_type=image&limit=10`,
      fetch
    ),
    cachedJson<{ data?: { items?: TravelStyle[] } }>(
      `${API_URL}/travel-styles?status=published&limit=100`,
      fetch
    ),
    // The Advisor's Note is one section, edited on the homepage and shown here
    // too — so this page reads the same record rather than restating it.
    cachedJson<{ data?: Record<string, unknown>[] }>(withLocale(`${API_URL}/homepage`, locale), fetch)
  ]);

  // The tour grid is what this page is. If it cannot be loaded, answer 503 so
  // search engines retry later rather than index an empty list; the sections
  // below it still fail soft.
  if (tours.status === 'rejected') error(503, 'Tours temporarily unavailable');

  return {
    tours: items<Tour>(tours),
    destinations: items<Destination>(destinations),
    reviews: items<Review>(reviews),
    reviewSummary: value<ReviewSummary>(reviewSummary),
    faqs: items<FAQ>(faqs),
    galleryItems: items<Record<string, unknown>>(gallery),
    travelStyles: items<TravelStyle>(travelStyles),
    homeSections: homeSections.status === 'fulfilled' ? homeSections.value?.data ?? [] : [],
    // The page's own title and description strings, written once by the root layout.
    seo: {
      title: translateIn(locale as KnownLocale, 'pg_tours.seo_title'),
      description: translateIn(locale as KnownLocale, 'pg_tours.seo_description'),
      // /tours?page=2 onwards names itself as canonical; filtered lists keep /tours.
      canonicalSearch: listPageSearch(url, items<Tour>(tours).length, TOURS_PER_PAGE)
    }
  };
};
