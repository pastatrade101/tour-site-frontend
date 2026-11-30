import type { PageLoad } from './$types';
import { API_URL } from '$lib/config/env';
import { cachedJson } from '$lib/cache';
import { localeFromPath, withLocale } from '$lib/i18n';
import { dictionarySeo } from '$lib/seo';
import type { Comparison } from '$lib/types';

/**
 * The written comparisons are fetched here rather than after the page mounted,
 * so the server-rendered HTML lists the CMS comparisons visitors see (it used
 * to carry only the built-in ones, swapped out in the browser).
 */
export const load: PageLoad = async ({ fetch, url }) => {
  const locale = localeFromPath(url.pathname);
  // "Compare | Goldfinch Adventures" and the sentence under the heading.
  const seo = dictionarySeo(locale, 'ui.compare', 'ui.the_big_east_africa_decisions');
  try {
    const body = await cachedJson<{ data?: { items?: Comparison[] } }>(withLocale(`${API_URL}/comparisons?status=published&limit=100`, locale), fetch);
    return { comparisons: body.data?.items ?? [], seo };
  } catch {
    return { comparisons: [] as Comparison[], seo };
  }
};
