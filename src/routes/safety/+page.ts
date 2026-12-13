import type { PageLoad } from './$types';
import { API_URL } from '$lib/config/env';
import { cachedJson } from '$lib/cache';
import { localeFromPath, withLocale, type KnownLocale } from '$lib/i18n';
import { translateIn } from '$lib/i18n/ui';
import { titleWithBrand } from '$lib/seo';
import type { Destination, SafetyTopic } from '$lib/types';

type Items<T> = { data?: { items?: T[] } };

/**
 * The safety topics and the destinations' safety notes are fetched here
 * rather than after the page mounted, so they are in the server-rendered HTML.
 */
export const load: PageLoad = async ({ fetch, url }) => {
  const locale = localeFromPath(url.pathname);
  const [topics, destinations] = await Promise.allSettled([
    cachedJson<Items<SafetyTopic>>(withLocale(`${API_URL}/safety-topics?status=published&limit=50`, locale), fetch),
    cachedJson<Items<Destination>>(withLocale(`${API_URL}/destinations?status=published&limit=30`, locale), fetch)
  ]);
  return {
    topics: (topics.status === 'fulfilled' ? topics.value?.data?.items ?? [] : []).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    // Only what the safety cards show travels to the page.
    destinations: (destinations.status === 'fulfilled' ? destinations.value?.data?.items ?? [] : [])
      .filter((d) => d.safety_overview)
      .map((d) => ({ id: d.id, slug: d.slug, name: d.name, safety_overview: d.safety_overview })),
    // The page's own title (in the visitor's language) and description,
    // written once by the root layout.
    seo: {
      title: titleWithBrand(null, translateIn(locale as KnownLocale, 'pg_safety.meta_title')),
      description: 'Honest health and safety guidance for safaris in Tanzania, Kenya and Rwanda — vaccinations, wildlife, insurance and our 24/7 support.'
    }
  };
};
