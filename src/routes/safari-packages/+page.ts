import type { PageLoad } from './$types';
import { localeFromPath, withLocale, type KnownLocale } from '$lib/i18n';
import { translateIn } from '$lib/i18n/ui';
import { titleWithBrand } from '$lib/seo';
import type { SafariPackage } from '$lib/types';

// The page's own title (in the visitor's language) and description, written
// once by the root layout.
const seoFor = (locale: string) => ({
  title: titleWithBrand(null, translateIn(locale as KnownLocale, 'pg_safari_packages.meta_title')),
  description: 'Ready-shaped safari packages from Goldfinch Adventures — each one a real route with real days, prices and departure points.'
});

/** Relative /api path so this renders on the server through the app's proxy. */
export const load: PageLoad = async ({ fetch, url }) => {
  const locale = localeFromPath(url.pathname);
  const seo = seoFor(locale);
  try {
    const response = await fetch(withLocale('/api/safari-packages?status=published&limit=100', locale));
    if (!response.ok) return { packages: [] as SafariPackage[], seo };
    const body = (await response.json()) as { data?: { items?: SafariPackage[] } };
    return { packages: body?.data?.items ?? [], seo };
  } catch {
    return { packages: [] as SafariPackage[], seo };
  }
};
