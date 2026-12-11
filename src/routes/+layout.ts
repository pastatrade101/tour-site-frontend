import type { LayoutLoad } from './$types';
import { API_URL } from '$lib/config/env';
import { cachedJson } from '$lib/cache';
import { localeFromPath } from '$lib/i18n';
import { isPrivateOrUtilityPath, type SeoOverride } from '$lib/seoPolicy';
import type { PublicSeo } from '$lib/seoTypes';
import type { Language } from '$lib/types';

/** Resolve language and SEO before rendering, including on server requests. */
export const load: LayoutLoad = async ({ fetch, url }) => {
  const locale = localeFromPath(url.pathname);
  const [languages, seoOverride, publicSettings, seoSuite] = await Promise.all([
    cachedJson<{ data?: Language[] }>(`${API_URL}/translations/languages`, fetch)
      .then((body) => body.data ?? []).catch(() => [] as Language[]),
    (async (): Promise<SeoOverride | null> => {
      if (isPrivateOrUtilityPath(url.pathname)) return null;
      try {
        const response = await fetch(`${API_URL}/page-seo/resolve?path=${encodeURIComponent(url.pathname)}`, {
          signal: AbortSignal.timeout(8_000)
        });
        if (!response.ok) return null;
        const body = await response.json() as { data?: { match?: boolean; seo?: SeoOverride } };
        return body.data?.match ? body.data.seo ?? null : null;
      } catch {
        return null;
      }
    })(),
    // A CMS default share image must be available during SSR; client-only
    // settings were too late for social crawlers and link previews.
    cachedJson<{ data?: Record<string, unknown> }>(`${API_URL}/public/settings`, fetch)
      .then((body) => body.data ?? {}).catch(() => ({} as Record<string, unknown>)),
    // Automatic links and extra structured data (Admin → SEO). Everything in
    // it is optional, so a failure only means the page goes without.
    isPrivateOrUtilityPath(url.pathname)
      ? null
      : cachedJson<{ data?: PublicSeo }>(`${API_URL}/public/seo`, fetch).then((body) => body.data ?? null).catch(() => null)
  ]);
  const rawDefaultOgImage = publicSettings.default_og_image_url;
  const defaultOgImage = typeof rawDefaultOgImage === 'string' ? rawDefaultOgImage.trim() : '';
  const text = (key: string) => (typeof publicSettings[key] === 'string' ? (publicSettings[key] as string).trim() : '');
  const webAddress = (key: string) => (/^https:\/\/[^\s]+$/i.test(text(key)) ? text(key) : '');
  // The company facts the footer shows, for the organisation's structured
  // data. Only what Settings holds is used; an empty setting is left out.
  // (support_email / support_phone are not used: they hold placeholders.)
  const organization = {
    legalName: text('company_name'),
    email: text('contact_email'),
    telephone: text('contact_phone'),
    streetAddress: text('contact_address') || text('office_address'),
    city: text('city'),
    country: text('country'),
    mapsUrl: webAddress('google_maps_url'),
    sameAs: ['facebook_url', 'instagram_url', 'youtube_url', 'tiktok_url', 'linkedin_url', 'tripadvisor_url'].map(webAddress).filter(Boolean)
  };
  // The site-wide fallbacks an editor set in Settings → SEO, for any page
  // that does not supply its own title and description.
  const seoDefaults = { title: text('default_meta_title'), description: text('default_meta_description') };
  return { locale, languages, seoOverride, defaultOgImage, organization, seoDefaults, seoSuite };
};
