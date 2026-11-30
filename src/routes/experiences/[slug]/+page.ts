import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { API_URL } from '$lib/config/env';
import { cachedJson } from '$lib/cache';
import { failureStatus, missingRecordStatus } from '$lib/notFound';
import { localeFromPath, withLocale } from '$lib/i18n';
import { shareImageOf } from '$lib/img';
import { toMetaText } from '$lib/richText';
import type { Tour } from '$lib/types';

/**
 * The experience and its trips are fetched here rather than in the component.
 *
 * They used to load in the browser, so the server-rendered HTML was an empty
 * shell: no heading, no copy, a generic title — and an unknown address
 * answered 200. The same two requests now run on the server (the browser no
 * longer repeats them), so crawlers and AI assistants read the page as
 * visitors see it, and a missing experience is a real 404.
 */
export const load: PageLoad = async ({ fetch, params, url }) => {
  const locale = localeFromPath(url.pathname);

  let exp: Record<string, unknown> | null = null;
  try {
    const body = await cachedJson<{ data?: Record<string, unknown> }>(withLocale(`${API_URL}/categories/${params.slug}`, locale), fetch);
    exp = body.data ?? null;
  } catch (cause) {
    // Unknown address: 404. A busy, throttled or unreachable API: 503, so
    // search engines come back later instead of indexing an empty page.
    const status = missingRecordStatus(failureStatus(cause));
    error(status, status === 404 ? 'Experience not found' : 'Experience temporarily unavailable');
  }
  if (!exp) error(404, 'Experience not found');

  let tours: Tour[] = [];
  if (exp.id) {
    try {
      const body = await cachedJson<{ data?: { items?: Tour[] } }>(
        withLocale(`${API_URL}/tours?category_id=${encodeURIComponent(String(exp.id))}&status=published&limit=6`, locale),
        fetch
      );
      tours = body.data?.items ?? [];
    } catch {
      tours = [];
    }
  }

  const name = String(exp.name ?? params.slug);
  // Same fallback chain the page used for its own head: an explicit meta_title
  // verbatim (editors often include the brand), else the name with the brand.
  const metaTitle = String(exp.meta_title ?? '').trim();
  return {
    exp,
    tours,
    seo: {
      title: metaTitle || `${name} | Goldfinch Adventures`,
      description: toMetaText(String(exp.meta_description || exp.short_description || exp.description || ''), 160),
      ogImage: shareImageOf(exp, 'seo_image_url', 'image_url'),
      imageAlt: name
    }
  };
};
