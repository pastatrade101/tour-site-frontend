/**
 * /llms.txt: a plain-text guide to the site for AI assistants (llmstxt.org).
 *
 * Built from the same public data the site shows, so it never states anything
 * the pages do not: the company's own settings, published tours with their
 * "starting from" price, destinations, trip styles, guides and comparisons.
 * Only pages that are in the sitemap are listed, so a page hidden from search
 * stays out of here too. English pages only; each page links to its translations.
 */

export type LlmsSettings = Partial<Record<
  'company_name' | 'site_name' | 'city' | 'country' | 'office_address' | 'contact_email' | 'contact_phone'
  | 'whatsapp_number' | 'business_hours' | 'default_response_time_message' | 'google_maps_url', string | null>>;

export type LlmsTour = { slug: string; title: string; duration_days?: number | null; price_from?: number | string | null; currency?: string | null; short_description?: string | null };
export type LlmsNamed = { slug: string; name?: string | null; title?: string | null; short_description?: string | null; excerpt?: string | null; meta_description?: string | null; region?: string | null };

export type LlmsInput = {
  origin: string;
  /** Every URL in the sitemap; a page is listed only when its English URL is here. */
  indexable: Set<string>;
  /** Languages the site publishes in (sitemap catalog). */
  languages: string[];
  settings: LlmsSettings;
  tours: LlmsTour[];
  destinations: LlmsNamed[];
  categories: LlmsNamed[];
  posts: Array<LlmsNamed & { category?: string | null }>;
  comparisons: LlmsNamed[];
  travelStyles: LlmsNamed[];
  lodges: LlmsNamed[];
};

const LANGUAGE_NAMES: Record<string, string> = { en: 'English', sw: 'Swahili', de: 'German', fr: 'French', es: 'Spanish', it: 'Italian' };

/** One line of plain text: no markup, no line breaks, cut at a sentence or word near `max`. */
export const plain = (value: string | null | undefined, max = 220): string => {
  const text = (value ?? '').replace(/<[^>]+>/g, ' ').replace(/[\[\]]/g, '').replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const sentence = cut.lastIndexOf('. ');
  if (sentence > max * 0.5) return cut.slice(0, sentence + 1);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:\-–]+$/, '')}…`;
};

/** "materuni waterfall" → "Materuni Waterfall"; names already capitalised are left alone. */
const label = (value: string) => (value === value.toLowerCase() ? value.replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : value);

const money = (amount: number, currency: string) =>
  `${currency === 'USD' ? 'US$' : `${currency} `}${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

export const tourLine = (tour: LlmsTour): string => {
  const facts: string[] = [];
  const days = Number(tour.duration_days);
  if (Number.isInteger(days) && days > 0) facts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
  const price = Number(tour.price_from);
  if (Number.isFinite(price) && price > 0) facts.push(`starting from ${money(price, (tour.currency || 'USD').toUpperCase())} per person`);
  const about = plain(tour.short_description);
  return [facts.join(', '), about].filter(Boolean).join('. ');
};

export const buildLlmsTxt = (input: LlmsInput): string => {
  const { origin, indexable, settings: s } = input;
  const url = (path: string) => `${origin}${path}`;
  const listed = (path: string) => indexable.has(url(path));
  const link = (text: string, path: string, note = '') => `- [${plain(text, 140)}](${url(path)})${note ? `: ${note}` : ''}`;

  const name = (s.company_name || s.site_name || 'Goldfinch Adventures').trim();
  const brand = (s.site_name || name).trim();
  const place = [s.city, s.country].filter(Boolean).join(', ');
  const languages = [...new Set(['en', ...input.languages])].map((code) => LANGUAGE_NAMES[code]).filter(Boolean);

  const tours = input.tours.filter((t) => t.title && listed(`/tours/${t.slug}`));
  const destinations = input.destinations.filter((d) => d.name && listed(`/destinations/${d.slug}`));
  const categories = input.categories.filter((c) => c.name && listed(`/safari-styles/${c.slug}`));
  const posts = input.posts.filter((p) => p.title && p.category && listed(`/blog/${p.category}/${p.slug}`));
  const comparisons = input.comparisons.filter((c) => c.title && listed(`/compare/${c.slug}`));
  const styles = input.travelStyles.filter((t) => t.name && listed(`/travel-styles/${t.slug}`));
  const lodges = input.lodges.filter((l) => l.name && listed(`/accommodation/${l.slug}`));

  const out: string[] = [];
  out.push(`# ${brand}`, '');
  out.push(`> ${name} is a travel company${place ? ` based in ${place}` : ''}. It plans private, tailor-made safaris in Tanzania, Zanzibar beach holidays and wider East Africa trips. The website lists ${tours.length} published tours with day-by-day routes and "starting from" prices, and travellers send a trip request to be quoted for their own dates and group.`, '');

  out.push('## Company facts', '');
  if (name) out.push(`- Legal name: ${name}`);
  if (s.office_address || place) out.push(`- Office: ${[s.office_address, place].filter(Boolean).join(', ')}${s.google_maps_url ? ` (map: ${s.google_maps_url})` : ''}`);
  if (s.contact_email) out.push(`- Email: ${s.contact_email}`);
  if (s.contact_phone) out.push(`- Phone: ${s.contact_phone}`);
  if (s.whatsapp_number) out.push(`- WhatsApp: ${s.whatsapp_number}`);
  if (s.business_hours) out.push(`- Office hours: ${s.business_hours}`);
  if (s.default_response_time_message) out.push(`- Replies to trip requests: ${plain(s.default_response_time_message)}`);
  if (languages.length) out.push(`- Website languages: ${languages.join(', ')}`);
  out.push('- Prices on the website are "starting from" figures per person; the final price depends on dates, group size and lodges, and is confirmed in a written quotation.', '');

  out.push('## Plan or book', '');
  for (const [text, path, note] of [
    ['Plan my trip', '/plan-my-trip', 'the trip request form; a travel specialist contacts the traveller'],
    ['Contact', '/contact', 'email, phone, WhatsApp and office address'],
    ['About Goldfinch Adventures', '/about', ''],
    ['Trip finder', '/trip-finder', ''],
    ['Departures', '/departures', ''],
  ] as const) if (listed(path)) out.push(link(text, path, note));
  out.push('');

  if (tours.length) {
    out.push('## Tours', '');
    const sorted = [...tours].sort((a, b) => (Number(a.duration_days) || 0) - (Number(b.duration_days) || 0) || a.title.localeCompare(b.title));
    for (const t of sorted) out.push(link(t.title, `/tours/${t.slug}`, tourLine(t)));
    out.push('');
  }
  if (categories.length) {
    out.push('## Safari styles', '');
    for (const c of categories) out.push(link(c.name!, `/safari-styles/${c.slug}`, plain(c.short_description || c.meta_description)));
    out.push('');
  }
  if (destinations.length) {
    out.push('## Destinations', '');
    for (const d of destinations) {
      const about = plain(d.short_description || d.meta_description);
      out.push(link(label(d.name!), `/destinations/${d.slug}`, [d.region ? `${d.region} region` : '', about].filter(Boolean).join('. ')));
    }
    out.push('');
  }
  if (posts.length || comparisons.length) {
    out.push('## Planning guides', '');
    for (const p of posts) out.push(link(p.title!, `/blog/${p.category}/${p.slug}`, plain(p.excerpt || p.meta_description)));
    for (const c of comparisons) out.push(link(c.title!, `/compare/${c.slug}`, plain(c.meta_description)));
    out.push('');
  }

  out.push('## Policies', '');
  for (const [text, path] of [
    ['Cancellation policy', '/cancellation-policy'], ['Terms and conditions', '/terms'],
    ['Privacy policy', '/privacy'], ['Travel safety', '/safety'],
  ] as const) if (listed(path)) out.push(link(text, path));
  out.push('');

  if (styles.length || lodges.length) {
    out.push('## Optional', '');
    for (const t of styles) out.push(link(`Travel style: ${t.name}`, `/travel-styles/${t.slug}`, plain(t.meta_description, 160)));
    if (lodges.length) out.push(link('Accommodation', '/accommodation', `${lodges.length} safari lodges, tented camps and hotels, each with its own page`));
    out.push('');
  }
  return `${out.join('\n').trim()}\n`;
};
