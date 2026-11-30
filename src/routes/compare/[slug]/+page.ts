import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { API_URL } from '$lib/config/env';
import { cachedJson } from '$lib/cache';
import { failureStatus, missingRecordStatus } from '$lib/notFound';
import { COMPARISONS, getComparison } from '$lib/data/comparisons';
import { localeFromPath, withLocale } from '$lib/i18n';
import { toMetaText } from '$lib/richText';
import { titleWithBrand } from '$lib/seo';
import type { Comparison } from '$lib/types';

/**
 * The comparison is fetched here rather than in the component, which used to
 * load it in the browser: the server-rendered HTML had no heading, no table
 * and a generic title, and an unknown address answered 200. The fallback is
 * unchanged — when the CMS cannot answer, the built-in comparison with that
 * slug is shown — and only an address that neither knows is a 404.
 */
export const load: PageLoad = async ({ fetch, params, url }) => {
  const locale = localeFromPath(url.pathname);
  const slug = params.slug;

  let record: Comparison | null = null;
  // null: the API answered; otherwise the status it failed with (0 = no answer).
  let failedWith: number | null = null;
  try {
    record = (await cachedJson<{ data?: Comparison }>(withLocale(`${API_URL}/comparisons/${slug}`, locale), fetch)).data ?? null;
  } catch (cause) {
    failedWith = failureStatus(cause);
  }
  const builtIn = record ? null : getComparison(slug) ?? null;
  // Neither the CMS nor the built-in list has it: 404 when the API said so (or
  // answered with nothing), 503 when the API could not answer — search engines
  // then come back later instead of dropping the page.
  if (!record && !builtIn) {
    const status = failedWith === null ? 404 : missingRecordStatus(failedWith);
    error(status, status === 404 ? 'Comparison not found' : 'Comparison temporarily unavailable');
  }

  let others: { slug: string; eyebrow: string; title: string }[];
  try {
    const body = await cachedJson<{ data?: { items?: Comparison[] } }>(withLocale(`${API_URL}/comparisons?status=published&limit=100`, locale), fetch);
    const rows = body.data?.items ?? [];
    others = (rows.length ? rows.map((c) => ({ slug: c.slug, eyebrow: c.eyebrow ?? '', title: c.title })) : COMPARISONS.map((c) => ({ slug: c.slug, eyebrow: c.eyebrow, title: c.title })))
      .filter((c) => c.slug !== slug)
      .slice(0, 2);
  } catch {
    others = COMPARISONS.filter((c) => c.slug !== slug).slice(0, 2).map((c) => ({ slug: c.slug, eyebrow: c.eyebrow, title: c.title }));
  }

  const heading = record?.title ?? builtIn?.title ?? '';
  return {
    record,
    builtInSlug: builtIn?.slug ?? null,
    others,
    // The CMS SEO fields when an editor filled them, otherwise the comparison's
    // own title and intro — the words already on the page.
    seo: heading
      ? {
          title: titleWithBrand(record?.seo_title || record?.meta_title, heading),
          description: toMetaText(record?.meta_description || record?.intro || builtIn?.intro || '', 160),
          ogImage: record?.a_image_url || builtIn?.a.image || '',
          imageAlt: heading
        }
      : null
  };
};
