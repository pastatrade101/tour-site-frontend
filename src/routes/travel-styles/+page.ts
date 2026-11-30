import type { PageLoad } from './$types';
import { API_URL } from '$lib/config/env';
import { cachedJson } from '$lib/cache';
import { localeFromPath, withLocale } from '$lib/i18n';
import { dictionarySeo } from '$lib/seo';
import type { TravelStyle } from '$lib/types';

/**
 * The travel styles are fetched here rather than after the page mounted, so
 * the server-rendered HTML lists the CMS styles visitors see (it used to carry
 * only the built-in ones, swapped out in the browser).
 */
export const load: PageLoad = async ({ fetch, url }) => {
  const locale = localeFromPath(url.pathname);
  // "Travel Styles | Goldfinch Adventures" and the sentence under the heading.
  const seo = dictionarySeo(locale, 'ui.travel_styles', 'ui.honeymoon_family_luxury_photography_and');
  try {
    const body = await cachedJson<{ data?: { items?: TravelStyle[] } }>(withLocale(`${API_URL}/travel-styles?status=published&limit=100`, locale), fetch);
    return { travelStyles: body.data?.items ?? [], seo };
  } catch {
    return { travelStyles: [] as TravelStyle[], seo };
  }
};
