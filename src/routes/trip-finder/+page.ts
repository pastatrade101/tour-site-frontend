import type { PageLoad } from './$types';
import { localeFromPath } from '$lib/i18n';
import { dictionarySeo } from '$lib/seo';

// The page had no title of its own (it showed "Goldfinch Adventures"): its
// label with the brand, and the sentence under its heading.
export const load: PageLoad = ({ url }) => ({
  seo: dictionarySeo(localeFromPath(url.pathname), 'ui.trip_finder', 'ui.a_few_quick_questions_and')
});
