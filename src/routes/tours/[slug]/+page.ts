import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { API_URL } from '$lib/config/env';
import { cachedJson } from '$lib/cache';
import { failureStatus, missingRecordStatus } from '$lib/notFound';
import { localeFromPath, withLocale } from '$lib/i18n';
import { resolveDescription, resolveTourTitle, TOUR_SHARE_IMAGE_FIELDS } from '$lib/seoPreview';
import type { Tour } from '$lib/types';
import { shareImageOf } from '$lib/img';

/**
 * The tour itself is fetched here rather than in the component.
 *
 * It used to load client-side, which meant the server-rendered HTML carried no
 * title, no description and no copy — a crawler saw an empty shell, and the
 * translated version of the page was invisible to search engines entirely.
 * Loading it here renders the real content and its SEO on the server, in
 * whichever locale the URL asks for.
 *
 * Related tours, lodge media and travel styles stay client-side: they are
 * below the fold and not what a crawler indexes the page for.
 */
export const load: PageLoad = async ({ fetch, params, url }) => {
  const locale = localeFromPath(url.pathname);

  try {
    const body = await cachedJson<{ data?: Tour }>(
      withLocale(`${API_URL}/tours/${params.slug}`, locale),
      fetch
    );
    const tour = body.data ?? null;
    if (!tour) error(404, 'Tour not found');

    return {
      tour,
      availableLocales: (tour as { available_locales?: string[] }).available_locales ?? null,
      seo: {
        // The same functions the CMS SEO tab previews with ($lib/seoPreview).
        title: resolveTourTitle(tour as unknown as Record<string, unknown>).text,
        description: resolveDescription(tour as unknown as Record<string, unknown>).text,
        ogImage: shareImageOf(tour, ...TOUR_SHARE_IMAGE_FIELDS),
        imageAlt: tour.title
      },
      origin: url.origin
    };
  } catch (cause) {
    // No such tour: a real 404, not a 200 "not found" page. A busy, throttled
    // or unreachable API is a 503, so search engines come back later instead
    // of indexing an empty page.
    const status = missingRecordStatus(failureStatus(cause));
    error(status, status === 404 ? 'Tour not found' : 'Tour temporarily unavailable');
  }
};
