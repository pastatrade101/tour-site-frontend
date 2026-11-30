import type { PageLoad } from './$types';
import { API_URL } from '$lib/config/env';
import { cachedJson } from '$lib/cache';
import { localeFromPath, withLocale } from '$lib/i18n';
import { dictionarySeo } from '$lib/seo';
import type { BlogPost, FAQ } from '$lib/types';

type Items<T> = { data?: { items?: T[] } };

/**
 * The guides and questions are fetched here rather than after the page
 * mounted. Crawlers used to receive "Loading guides…" in place of the list;
 * now the server-rendered HTML carries the same guides and FAQs visitors see.
 */
export const load: PageLoad = async ({ fetch, url }) => {
  const locale = localeFromPath(url.pathname);
  const [posts, faqs] = await Promise.allSettled([
    cachedJson<Items<BlogPost>>(withLocale(`${API_URL}/blog?status=published&limit=24`, locale), fetch),
    // General questions only — this page is advice for any trip, not one place.
    cachedJson<Items<FAQ>>(withLocale(`${API_URL}/faqs?entity_type=null&limit=8`, locale), fetch)
  ]);
  return {
    posts: posts.status === 'fulfilled' ? posts.value?.data?.items ?? [] : [],
    faqs: faqs.status === 'fulfilled' ? faqs.value?.data?.items ?? [] : [],
    // "Expert Advice | Goldfinch Adventures" and the page's description string.
    seo: dictionarySeo(locale, 'footer.expert_advice', 'pg_expert_advice.meta_description')
  };
};
