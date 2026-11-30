import type { PageLoad } from './$types';
import { localeFromPath } from '$lib/i18n';
import { dictionarySeo } from '$lib/seo';

// The page had no title of its own (it showed "Goldfinch Adventures"): its
// eyebrow label with the brand, and the sentence under its heading. The
// departures list itself stays in the browser — it follows the filters.
export const load: PageLoad = ({ url }) => ({
  seo: dictionarySeo(localeFromPath(url.pathname), 'ui.scheduled_departures', 'pg_departures.hero_body')
});
