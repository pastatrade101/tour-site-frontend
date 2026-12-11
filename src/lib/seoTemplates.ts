/**
 * Structured data templates: which page they belong to, and how their
 * %variables% are filled. Shared by the website and the CMS preview.
 */
import type { SeoType } from './seoContent';
import type { BusinessLocation } from './seoTypes';

type Template = { data: Record<string, unknown>; types: string[]; paths: string[]; exclude: string[] };
export type TemplateVars = { title: string; description: string; url: string; image: string };
export const TEMPLATE_VARS: Array<{ key: keyof TemplateVars; label: string }> = [
  { key: 'title', label: 'Page title' },
  { key: 'description', label: 'Page description' },
  { key: 'url', label: 'Page address' },
  { key: 'image', label: 'Share image' }
];

const clean = (path: string) => (path.length > 1 ? path.replace(/\/+$/, '') : path).toLowerCase();
/** "/blog/*" covers everything under /blog; anything else is one exact address. */
export const pathMatches = (rule: string, path: string): boolean => {
  const wanted = clean(rule);
  const here = clean(path);
  return wanted.endsWith('/*') ? here.startsWith(wanted.slice(0, -1)) : wanted === here;
};

export const templatesFor = <T extends Template>(templates: T[], page: { type: SeoType | null; path: string }): T[] =>
  templates.filter((item) =>
    !item.exclude.some((rule) => pathMatches(rule, page.path)) &&
    (item.types.includes('all') || (page.type !== null && item.types.includes(page.type)) || item.paths.some((rule) => pathMatches(rule, page.path))));

/** Fills %title% and friends. A field left with nothing in it is removed, so no empty values reach Google. */
export const fillTemplate = (value: unknown, vars: TemplateVars): unknown => {
  if (typeof value === 'string') {
    const text = value.replace(/%(title|description|url|image)%/g, (_, key: keyof TemplateVars) => vars[key] ?? '').trim();
    return text || undefined;
  }
  if (Array.isArray(value)) {
    const items = value.map((item) => fillTemplate(item, vars)).filter((item) => item !== undefined);
    return items.length ? items : undefined;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).map(([key, item]) => [key, fillTemplate(item, vars)] as const).filter(([, item]) => item !== undefined);
    // An object holding only its type says nothing.
    return entries.some(([key]) => key !== '@type') ? Object.fromEntries(entries) : undefined;
  }
  return value ?? undefined;
};

/** The kind of content a route shows, from SvelteKit's route id. */
const ROUTES: Array<[RegExp, SeoType]> = [
  [/\/tours\/\[[^/]+\]$/, 'tours'],
  [/\/blog\/\[[^/]+\]\/\[[^/]+\]$/, 'blog_posts'],
  [/\/destinations\/\[[^/]+\]$/, 'destinations'],
  [/\/safari-styles\/\[[^/]+\]$/, 'tour_categories'],
  [/\/accommodation\/\[[^/]+\]$/, 'lodges'],
  [/\/travel-styles\/\[[^/]+\]$/, 'travel_styles'],
  [/\/compare\/\[[^/=]+\]$/, 'comparisons']
];
export const typeOfRoute = (routeId: string | null): SeoType | null => {
  const id = (routeId ?? '').replace(/\/\([^)]+\)/g, '');
  return ROUTES.find(([pattern]) => pattern.test(id))?.[1] ?? (/^\/\[[^/]+\]$/.test(id) ? 'safari_packages' : null);
};

/** Offices from SEO → Settings, as schema.org branches of the company. Only what was filled in. */
export const locationsLd = (locations: BusinessLocation[], orgUrl: string): Array<Record<string, unknown>> =>
  locations.filter((place) => place.name.trim()).map((place) => ({
    '@id': `${orgUrl}#office-${place.id}`,
    '@type': 'TravelAgency',
    name: place.name,
    url: orgUrl,
    parentOrganization: { '@id': `${orgUrl}#organization` },
    ...(place.street || place.city
      ? { address: { '@type': 'PostalAddress', ...(place.street ? { streetAddress: place.street } : {}), ...(place.city ? { addressLocality: place.city } : {}), ...(place.country ? { addressCountry: place.country } : {}) } }
      : {}),
    ...(place.phone ? { telephone: place.phone } : {}),
    ...(place.email ? { email: place.email } : {}),
    ...(place.hours ? { openingHours: place.hours.split(/\s*[;,]\s*(?=[A-Z][a-z]\b)/).filter(Boolean) } : {}),
    ...(place.latitude !== null && place.longitude !== null ? { geo: { '@type': 'GeoCoordinates', latitude: place.latitude, longitude: place.longitude } } : {})
  }));
