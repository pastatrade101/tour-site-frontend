import { SITE_URL } from '$lib/config/env';
import { siteOrigin } from '$lib/seoPolicy';
import { missing, newsEntries, publicSeo, renderNewsSitemap, unavailable, xmlResponse, type NewsPost } from '$lib/server/mediaSitemaps';
import type { SitemapCatalog } from '$lib/server/sitemap';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, fetch }) => {
  const seo = await publicSeo(fetch);
  if (!seo) return unavailable();
  if (!seo.news_sitemap || !seo.news_name) return missing();
  try {
    const read = async <T>(path: string) => {
      const response = await fetch(path, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`${path} returned ${response.status}.`);
      return ((await response.json()) as { data: T }).data;
    };
    const [catalog, posts] = await Promise.all([read<SitemapCatalog>('/api/public/sitemap'), read<{ items: NewsPost[] }>('/api/blog?limit=200')]);
    // Only articles the main sitemap also lists, at the same address.
    const category = new Map((catalog.collections.blog_posts ?? []).map((row) => [row.slug, row.category ?? null]));
    const listed = posts.items.filter((post) => category.has(post.slug)).map((post) => ({ ...post, category: category.get(post.slug) }));
    return xmlResponse(renderNewsSitemap(newsEntries(listed, catalog.overrides, siteOrigin(SITE_URL, url.origin), Date.now()), seo.news_name));
  } catch (cause) {
    console.error('Unable to generate the news sitemap:', cause);
    return unavailable();
  }
};
