import type { PageLoad } from './$types';
import { localeFromPath, type KnownLocale } from '$lib/i18n';
import { translateIn } from '$lib/i18n/ui';
import { titleWithBrand } from '$lib/seo';

// The page's own title and description, written once by the root layout
// (the page used to write a second set, beside the layout's generic one).
export const load: PageLoad = ({ url }) => ({
  seo: {
    title: titleWithBrand(null, translateIn(localeFromPath(url.pathname) as KnownLocale, 'pg_contact.meta_title')),
    description: 'Contact Goldfinch Adventures — message a travel specialist about safaris, Kilimanjaro climbs, gorilla trekking and beach add-ons in East Africa.'
  }
});
