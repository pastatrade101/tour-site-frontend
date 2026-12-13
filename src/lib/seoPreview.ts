/**
 * What a tour page tells search engines and link previews, worked out in one
 * place so the CMS preview and the public page can never disagree.
 *
 * The public page load (routes/tours/[slug]/+page.ts) calls these same
 * functions; the CMS SEO tab calls them on the unsaved form. Lengths here are
 * guidance for editors, not rules: Google decides what it shows.
 */
import { toMetaText, toPlainText } from '$lib/richText';
import { titleWithBrand } from '$lib/seo';

/** The fields a tour's search description is taken from, first filled wins. */
export const TOUR_DESCRIPTION_FIELDS = ['meta_description', 'short_description', 'full_description'] as const;
/**
 * The same for a lodge or camp page (routes/accommodation/[slug]). A lodge's
 * meta description is not translatable, so on a language page the translated
 * "why we recommend it" wins over the English meta description.
 */
export const LODGE_DESCRIPTION_FIELDS = ['meta_description', 'why_we_recommend', 'description'] as const;
/** The images a tour's share card uses, first filled wins. */
export const TOUR_SHARE_IMAGE_FIELDS = ['og_image_url', 'main_image_url', 'banner_image_url'] as const;

/** The page shortens its description to this many characters (toMetaText). */
export const DESCRIPTION_MAX_CHARS = 160;
/** Below this a description rarely says enough to earn the click. */
export const DESCRIPTION_MIN_CHARS = 70;
/** Titles longer than this are often cut off in Google's results. */
export const TITLE_MAX_CHARS = 60;
/**
 * Google cuts titles by width, not characters: roughly 580px of 20px Arial on
 * desktop. Measured in the browser when it can be; characters otherwise.
 */
export const TITLE_MAX_PX = 580;
/** Link previews look best at 1200×630 (1.91:1); below 600px wide they shrink to a thumbnail. */
export const SHARE_IMAGE_IDEAL = { width: 1200, height: 630 } as const;
export const SHARE_IMAGE_MIN_WIDTH = 600;

export const FIELD_LABELS: Record<string, string> = {
  seo_title: 'SEO title',
  meta_title: 'old SEO title field',
  title: 'tour title',
  meta_description: 'meta description',
  short_description: 'short description',
  full_description: 'full description',
  og_image_url: 'share image',
  main_image_url: 'main image',
  banner_image_url: 'banner image'
};

type SeoRecord = Record<string, unknown>;

const text = (record: SeoRecord, key: string): string => (typeof record[key] === 'string' ? (record[key] as string) : '');

/** The document title the page outputs, and which field it came from. */
export const resolveTourTitle = (record: SeoRecord): { text: string; source: 'seo_title' | 'meta_title' | 'title' } => {
  // Exactly the expression the page has always used: an SEO title, else the
  // old meta_title column, else the tour title; the brand is added once.
  const chosen = (record.seo_title as string | null | undefined) || (record.meta_title as string | null | undefined);
  const value = titleWithBrand(chosen, text(record, 'title').trim());
  const source = String(chosen ?? '').trim() ? (record.seo_title ? 'seo_title' : 'meta_title') : 'title';
  return { text: value, source };
};

/**
 * The meta description the page outputs, which field it came from, and
 * whether the page had to shorten it.
 *
 * A field that was actually translated wins over one that fell back to the
 * default language, so a German page does not advertise an English
 * description just because the SEO field has not been translated yet.
 */
export const resolveDescription = (
  record: SeoRecord,
  fields: readonly string[] = TOUR_DESCRIPTION_FIELDS
): { text: string; source: string | null; shortened: boolean; fullLength: number } => {
  const translated = new Set((record.translated_fields as string[] | undefined) ?? []);
  const preferred = fields.find((key) => translated.has(key) && text(record, key).trim());
  const source = preferred ?? fields.find((key) => text(record, key).trim()) ?? null;
  const plain = source ? toPlainText(text(record, source)).replace(/\s+/g, ' ').trim() : '';
  return {
    text: toMetaText(source ? text(record, source) : '', DESCRIPTION_MAX_CHARS),
    source,
    shortened: plain.length > DESCRIPTION_MAX_CHARS,
    fullLength: plain.length
  };
};

/** The first share image field that is filled, before the site default takes over. */
export const shareImageSource = (record: SeoRecord, fields: readonly string[] = TOUR_SHARE_IMAGE_FIELDS): string | null =>
  fields.find((key) => text(record, key).trim()) ?? null;

export type Verdict = 'good' | 'warn' | 'info';
export type Check = { id: string; verdict: Verdict; label: string; detail?: string; href?: string; hrefLabel?: string };

/** Length guidance for a title as it will appear (brand included). */
export const titleLengthCheck = (title: string, widthPx: number | null): Check => {
  const chars = title.length;
  const tooWide = widthPx !== null ? widthPx > TITLE_MAX_PX : chars > TITLE_MAX_CHARS;
  if (!chars) return { id: 'title-length', verdict: 'warn', label: 'The page has no title' };
  if (tooWide) {
    return {
      id: 'title-length',
      verdict: 'warn',
      label: 'Google will probably cut this title off',
      detail: `${chars} characters${widthPx !== null ? `, about ${Math.round(widthPx)}px` : ''}. Aim for about ${TITLE_MAX_CHARS} characters with the brand included, and put the words people search for first.`
    };
  }
  return { id: 'title-length', verdict: 'good', label: 'Title length is fine', detail: `${chars} characters with the brand.` };
};

/** Length guidance for the description the page outputs. */
export const descriptionLengthCheck = (resolved: ReturnType<typeof resolveDescription>): Check => {
  if (!resolved.source) {
    return {
      id: 'description-length',
      verdict: 'warn',
      label: 'No description at all',
      detail: 'With no meta description, short description or full description, the site-wide default is used. Google often writes its own from the page.'
    };
  }
  if (resolved.shortened) {
    return {
      id: 'description-length',
      verdict: resolved.source === 'meta_description' ? 'warn' : 'info',
      label: `The page shortens this to ${DESCRIPTION_MAX_CHARS} characters`,
      detail: `The ${FIELD_LABELS[resolved.source] ?? resolved.source} has ${resolved.fullLength} characters; everything after the cut is lost.${resolved.source === 'meta_description' ? ' Write it to fit.' : ''}`
    };
  }
  if (resolved.fullLength < DESCRIPTION_MIN_CHARS) {
    return {
      id: 'description-length',
      verdict: 'warn',
      label: 'Description is short',
      detail: `${resolved.fullLength} characters. Between ${DESCRIPTION_MIN_CHARS} and ${DESCRIPTION_MAX_CHARS} gives room for the trip, the place and what makes it worth booking.`
    };
  }
  return { id: 'description-length', verdict: 'good', label: 'Description length is fine', detail: `${resolved.fullLength} characters.` };
};

const normalise = (value: string) => value.toLowerCase().replace(/\s+/g, ' ').trim();

/** Other records whose title or description, as output, is the same as this one. */
export const findDuplicates = <T extends { id?: string | null; label: string; title: string; description: string }>(
  current: { id?: string | null; title: string; description: string },
  others: T[]
): { titles: T[]; descriptions: T[] } => {
  const pool = others.filter((other) => !current.id || other.id !== current.id);
  const title = normalise(current.title);
  const description = normalise(current.description);
  return {
    titles: title ? pool.filter((other) => normalise(other.title) === title) : [],
    descriptions: description ? pool.filter((other) => normalise(other.description) === description) : []
  };
};
