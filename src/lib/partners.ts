/**
 * Partner logos live on the `partners` homepage section (extra_data.logos),
 * edited in CMS › Homepage. One list feeds two places:
 * - the homepage strip: every logo, unless the admin unticks "Homepage strip";
 * - the About page "Who we work with": only logos ticked "About page", each
 *   opening its details (text, and optionally a key person) when clicked.
 */
export type Partner = {
  image_url: string;
  name?: string;
  url?: string;
  show_home?: boolean;
  show_about?: boolean;
  type?: string;
  details?: string;
  person_name?: string;
  person_role?: string;
  person_photo?: string;
  person_bio?: string;
};

const TEXT_FIELDS = ['name', 'url', 'type', 'details', 'person_name', 'person_role', 'person_photo', 'person_bio'] as const;

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** The logos on a section's extra_data, with anything that is not a usable partner left out. */
export const partnersOf = (extra: unknown): Partner[] => {
  const raw = extra && typeof extra === 'object' && !Array.isArray(extra) ? (extra as Record<string, unknown>).logos : null;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const logo = item as Record<string, unknown>;
    const image_url = text(logo.image_url);
    if (!image_url) return [];
    const partner: Partner = { image_url };
    for (const field of TEXT_FIELDS) {
      const value = text(logo[field]);
      if (value) partner[field] = value;
    }
    if (logo.show_home === false) partner.show_home = false;
    if (logo.show_about === true) partner.show_about = true;
    return [partner];
  });
};

/** Logos saved before the switch existed have no flag, and stay on the strip. */
export const onHomepage = (partner: Partner) => partner.show_home !== false;

export const onAboutPage = (partner: Partner) => partner.show_about === true;

/** Anything to read beyond the card itself. */
export const hasDetails = (partner: Partner) => Boolean(partner.details || partner.person_name || partner.person_bio);

/** Paragraphs as the admin typed them: a blank line starts a new one. */
export const paragraphs = (value = '') =>
  value
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);

/** "nomiddlemantours.com" for the website button. */
export const siteLabel = (url = '') => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};
