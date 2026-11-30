import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { API_URL } from '$lib/config/env';
import { cachedJson } from '$lib/cache';
import { failureStatus, missingRecordStatus } from '$lib/notFound';
import { getTravelStyle, localizeTravelStyle, TRAVEL_STYLES } from '$lib/data/travel-styles';
import { localeFromPath, withLocale, type KnownLocale } from '$lib/i18n';
import { translateIn } from '$lib/i18n/ui';
import { toMetaText } from '$lib/richText';
import { titleWithBrand } from '$lib/seo';
import type { TravelStyle } from '$lib/types';

/**
 * The travel style is fetched here rather than in the component, which used to
 * load it in the browser: the server-rendered HTML had no heading, no copy and
 * a generic title, and an unknown address answered 200. The fallback is
 * unchanged — when the CMS cannot answer, the built-in style with that slug is
 * shown — and only an address that neither knows is a 404.
 */
export const load: PageLoad = async ({ fetch, params, url }) => {
  const locale = localeFromPath(url.pathname);
  const slug = params.slug;

  let record: TravelStyle | null = null;
  // null: the API answered; otherwise the status it failed with (0 = no answer).
  let failedWith: number | null = null;
  try {
    record = (await cachedJson<{ data?: TravelStyle }>(withLocale(`${API_URL}/travel-styles/${slug}`, locale), fetch)).data ?? null;
  } catch (cause) {
    failedWith = failureStatus(cause);
  }
  const builtIn = record ? null : getTravelStyle(slug) ?? null;
  // Neither the CMS nor the built-in list has it: 404 when the API said so (or
  // answered with nothing), 503 when the API could not answer — search engines
  // then come back later instead of dropping the page.
  if (!record && !builtIn) {
    const status = failedWith === null ? 404 : missingRecordStatus(failedWith);
    error(status, status === 404 ? 'Travel style not found' : 'Travel style temporarily unavailable');
  }

  // `nameKey` marks a built-in entry whose name the page translates itself.
  type OtherStyle = { slug: string; name: string; nameKey?: string };
  let others: OtherStyle[];
  try {
    const body = await cachedJson<{ data?: { items?: TravelStyle[] } }>(withLocale(`${API_URL}/travel-styles?status=published&limit=100`, locale), fetch);
    const items = body.data?.items ?? [];
    others = (items.length ? items.map((s): OtherStyle => ({ slug: s.slug, name: s.name })) : TRAVEL_STYLES.map((s): OtherStyle => ({ slug: s.slug, name: '', nameKey: s.nameKey })))
      .filter((s) => s.slug !== slug)
      .slice(0, 3);
  } catch {
    others = TRAVEL_STYLES.filter((s) => s.slug !== slug).slice(0, 3).map((s): OtherStyle => ({ slug: s.slug, name: '', nameKey: s.nameKey }));
  }

  // The words already on the page: the CMS SEO fields when an editor filled
  // them, else the style's name and description (built-in copy in this locale).
  const local = builtIn ? localizeTravelStyle(builtIn, (key) => translateIn(locale as KnownLocale, key)) : null;
  const name = record?.name ?? local?.name ?? '';
  return {
    record,
    builtInSlug: builtIn?.slug ?? null,
    others,
    seo: name
      ? {
          title: titleWithBrand(record?.seo_title || record?.meta_title, name),
          description: toMetaText(record?.meta_description || record?.description || local?.description || '', 160),
          ogImage: record?.hero_image_url || record?.image_url || '',
          imageAlt: name
        }
      : null
  };
};
