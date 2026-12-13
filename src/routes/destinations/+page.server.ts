import type { PageServerLoad } from './$types';
import { env as publicEnv } from '$env/dynamic/public';
import type { Destination } from '$lib/types';
import { localeFromPath, withLocale, type KnownLocale } from '$lib/i18n';
import { translateIn } from '$lib/i18n/ui';
import { titleWithBrand } from '$lib/seo';

type PaginatedBody<T> = { data?: { items?: T[] } };

// The page's own title (in the visitor's language) and description, written
// once by the root layout.
const seoFor = (locale: string) => ({
  title: titleWithBrand(null, translateIn(locale as KnownLocale, 'pg_destinations.meta_title')),
  description:
    'Explore every destination we plan — national parks, the Serengeti ecosystem, the Southern Circuit and the Zanzibar coast — with guidance from a local Tanzania team.'
});

const apiBase = (origin: string) => {
  const raw = publicEnv.PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (!raw) return 'http://localhost:5000/api';
  return raw.startsWith('/') ? `${origin}${raw}` : raw;
};

export const load: PageServerLoad = async ({ fetch, url }) => {
  const seo = seoFor(localeFromPath(url.pathname));
  try {
    const base = apiBase(url.origin);
  // Active locale from the URL prefix; published translations merge on the
  // API side with per-field fallback to the default language.
  const locale = localeFromPath(url.pathname);
    const res = await fetch(withLocale(`${base}/destinations?status=published&limit=100&include=guide`, locale));
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    const body = (await res.json()) as PaginatedBody<Destination>;
    return { destinations: body.data?.items ?? [], seo };
  } catch {
    return { destinations: [] as Destination[], seo };
  }
};
