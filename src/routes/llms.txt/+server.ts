import { SITE_URL } from '$lib/config/env';
import { siteOrigin } from '$lib/seoPolicy';
import { buildLlmsTxt, type LlmsInput } from '$lib/server/llms';
import { buildSitemapEntries, type SitemapCatalog } from '$lib/server/sitemap';
import type { RequestHandler } from './$types';

type List<T> = { data?: { items?: T[] } | T[] };

export const GET: RequestHandler = async ({ url, fetch }) => {
  const get = async <T>(path: string): Promise<T> => {
    const response = await fetch(path, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`${path} returned ${response.status}.`);
    return response.json() as Promise<T>;
  };
  // A list that fails to load leaves its section out rather than failing the file.
  const items = async <T>(path: string): Promise<T[]> => {
    try {
      const body = await get<List<T>>(path);
      const data = body.data;
      const rows = Array.isArray(data) ? data : data?.items ?? [];
      return rows.filter((row) => (row as { status?: string }).status === undefined || (row as { status?: string }).status === 'published');
    } catch (cause) {
      console.error('llms.txt: list unavailable', path, cause);
      return [];
    }
  };
  try {
    const origin = siteOrigin(SITE_URL, url.origin);
    const catalog = (await get<{ data: SitemapCatalog }>('/api/public/sitemap')).data;
    const indexable = new Set(buildSitemapEntries(catalog, origin).map((entry) => entry.loc));
    const settingsBody = await get<{ data?: LlmsInput['settings'] }>('/api/public/settings').catch(() => ({ data: {} }));
    const blogCategory = new Map((catalog.collections.blog_posts ?? []).map((row) => [row.slug, row.category ?? null]));
    const [tours, destinations, categories, posts, comparisons, travelStyles, lodges] = await Promise.all([
      items<LlmsInput['tours'][number]>('/api/tours?limit=500'),
      items<LlmsInput['destinations'][number]>('/api/destinations?limit=500'),
      items<LlmsInput['categories'][number]>('/api/categories?limit=200'),
      items<LlmsInput['posts'][number]>('/api/blog?limit=200'),
      items<LlmsInput['comparisons'][number]>('/api/comparisons?limit=200'),
      items<LlmsInput['travelStyles'][number]>('/api/travel-styles?limit=200'),
      items<LlmsInput['lodges'][number]>('/api/lodges?limit=500'),
    ]);
    const body = buildLlmsTxt({
      origin, indexable, languages: catalog.languages, settings: settingsBody.data ?? {},
      tours, destinations, categories, comparisons, travelStyles, lodges,
      posts: posts.map((post) => ({ ...post, category: blogCategory.get(post.slug) ?? null })),
    });
    return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
  } catch (cause) {
    console.error('Unable to generate llms.txt:', cause);
    return new Response('llms.txt temporarily unavailable. Please retry shortly.\n', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '300' }
    });
  }
};
