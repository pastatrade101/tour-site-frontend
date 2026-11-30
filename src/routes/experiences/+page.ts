import type { PageLoad } from './$types';
import { API_URL } from '$lib/config/env';
import { cachedJson } from '$lib/cache';
import { localeFromPath, withLocale } from '$lib/i18n';
import { dictionarySeo } from '$lib/seo';

/**
 * The experiences are fetched here rather than after the page mounted, so the
 * list is in the server-rendered HTML (crawlers used to get a loading message)
 * and the browser does not repeat the request.
 */
export const load: PageLoad = async ({ fetch, url }) => {
  const locale = localeFromPath(url.pathname);
  // "Experiences | Goldfinch Adventures" and the sentence under the heading.
  const seo = dictionarySeo(locale, 'nav.experiences', 'ui.safari_kilimanjaro_gorillas_or_beach');
  try {
    const body = await cachedJson<{ data?: { items?: Array<Record<string, unknown>> } }>(
      withLocale(`${API_URL}/categories?status=published&limit=100`, locale),
      fetch
    );
    return { categories: body.data?.items ?? [], failed: false, seo };
  } catch {
    return { categories: [] as Array<Record<string, unknown>>, failed: true, seo };
  }
};
