import type { PageLoad } from './$types';
import { API_URL } from '$lib/config/env';
import { localeFromPath, withLocale, type KnownLocale } from '$lib/i18n';
import { translateIn } from '$lib/i18n/ui';
import { titleWithBrand } from '$lib/seo';
import { cachedJson } from '$lib/cache';
import type { TourCategory } from '$lib/types';

// The page's own title (in the visitor's language) and description, written
// once by the root layout.
const seoFor = (locale: string) => ({
  title: titleWithBrand(null, translateIn(locale as KnownLocale, 'pg_safari_styles.meta_title')),
  description: 'Browse Goldfinch safari styles from the live tour-category library and choose the way you want to travel.'
});

export const load: PageLoad = async ({ fetch, url }) => {
  // Active locale from the URL prefix; the API merges published
  // translations and falls back per field to the default language.
  const locale = localeFromPath(url.pathname);
  const seo = seoFor(locale);
  try {
    const body = await cachedJson<{ data?: { items?: TourCategory[] } }>(withLocale(`${API_URL}/categories?status=published&limit=100`, locale), fetch);
    return {
      categories: body.data?.items ?? [],
      seo
    };
  } catch {
    return {
      categories: [] as TourCategory[],
      seo
    };
  }
};
