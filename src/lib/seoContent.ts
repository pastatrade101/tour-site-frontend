/**
 * Turns a CMS record into what the SEO score reads: the title, description,
 * address, text and photos its public page outputs.
 *
 * The editors pass the unsaved form; the SEO dashboard passes saved records.
 * Titles and descriptions follow the same rules as each page's own load
 * function, so a change there needs the same change here.
 */
import { toMetaText } from '$lib/richText';
import { titleWithBrand } from '$lib/seo';
import { TOUR_SHARE_IMAGE_FIELDS, resolveDescription, resolveTourTitle } from '$lib/seoPreview';
import { scorePage, type ScoreInput, type ScoreResult } from '$lib/seoScore';

export const SEO_TYPES = ['tours', 'blog_posts', 'destinations', 'tour_categories', 'lodges', 'travel_styles', 'safari_packages', 'comparisons'] as const;
export type SeoType = (typeof SEO_TYPES)[number];
type Row = Record<string, unknown>;

type TypeSpec = {
  label: string;
  one: string;
  /** The columns an editor changes; the first title column is the one to write to. */
  titleField: string;
  imageField: string | null;
  nameField: 'title' | 'name';
  shareImages: readonly string[];
  targetWords: number;
  path: (row: Row) => string;
  edit: (row: Row) => string;
  title: (row: Row) => string;
  description: (row: Row) => string;
  /** Structured data the public page already outputs. */
  schema: string[];
};

const str = (row: Row, key: string): string => (typeof row[key] === 'string' ? (row[key] as string) : '');
const first = (row: Row, ...keys: string[]): string => keys.map((key) => str(row, key)).find((value) => value.trim()) ?? '';
const brandTitle = (row: Row, name: string, ...keys: string[]) => titleWithBrand(first(row, ...keys), str(row, name).trim());
const journalPath = (row: Row): string => {
  const category = (row.blog_categories as { slug?: string } | null | undefined)?.slug;
  return category ? `/blog/${category}/${str(row, 'slug')}` : `/blog/${str(row, 'slug')}`;
};
// List pages open a record by its slug, as the lodges page already did.
const listEdit = (page: string) => (row: Row) => `/admin/${page}?edit=${encodeURIComponent(str(row, 'slug'))}`;

export const SEO_SPECS: Record<SeoType, TypeSpec> = {
  tours: {
    label: 'Tours', one: 'Tour', titleField: 'seo_title', imageField: 'og_image_url', nameField: 'title', shareImages: TOUR_SHARE_IMAGE_FIELDS, targetWords: 500,
    path: (row) => `/tours/${str(row, 'slug')}`,
    edit: (row) => `/admin/tours/${row.id}/edit`,
    title: (row) => resolveTourTitle(row).text,
    description: (row) => resolveDescription(row).text,
    schema: ['TouristTrip', 'BreadcrumbList']
  },
  blog_posts: {
    label: 'Journal articles', one: 'Article', titleField: 'meta_title', imageField: 'og_image_url', nameField: 'title', shareImages: ['og_image_url', 'featured_image_url'], targetWords: 1000,
    path: journalPath,
    edit: (row) => `/admin/blog/${row.id}/edit`,
    title: (row) => brandTitle(row, 'title', 'meta_title'),
    description: (row) => toMetaText(first(row, 'meta_description', 'excerpt') || String((row.guide as Row | null)?.quick_answer ?? '') || str(row, 'content'), 160),
    schema: ['BlogPosting', 'BreadcrumbList']
  },
  destinations: {
    label: 'Destinations', one: 'Destination', titleField: 'meta_title', imageField: 'og_image_url', nameField: 'name', shareImages: ['og_image_url', 'main_image_url', 'image_url', 'banner_image_url'], targetWords: 700,
    path: (row) => `/destinations/${str(row, 'slug')}`,
    edit: listEdit('destinations'),
    title: (row) => brandTitle(row, 'name', 'meta_title'),
    description: (row) => toMetaText(first(row, 'meta_description', 'short_description', 'description'), 160),
    schema: ['TouristDestination', 'BreadcrumbList']
  },
  tour_categories: {
    label: 'Safari styles', one: 'Safari style', titleField: 'meta_title', imageField: 'seo_image_url', nameField: 'name', shareImages: ['seo_image_url', 'image_url'], targetWords: 500,
    path: (row) => `/safari-styles/${str(row, 'slug')}`,
    edit: listEdit('categories'),
    title: (row) => brandTitle(row, 'name', 'meta_title'),
    description: (row) => toMetaText(first(row, 'meta_description', 'short_description', 'description'), 160),
    schema: ['BreadcrumbList']
  },
  lodges: {
    label: 'Lodges and camps', one: 'Lodge', titleField: 'seo_title', imageField: 'social_image_url', nameField: 'name', shareImages: ['social_image_url', 'hero_image_url', 'image_url'], targetWords: 200,
    path: (row) => `/accommodation/${str(row, 'slug')}`,
    edit: listEdit('lodges'),
    title: (row) => brandTitle(row, 'name', 'seo_title', 'meta_title'),
    description: (row) => toMetaText(first(row, 'meta_description', 'why_we_recommend', 'description'), 170),
    schema: ['LodgingBusiness', 'BreadcrumbList']
  },
  travel_styles: {
    label: 'Travel styles', one: 'Travel style', titleField: 'seo_title', imageField: null, nameField: 'name', shareImages: ['hero_image_url', 'image_url'], targetWords: 300,
    path: (row) => `/travel-styles/${str(row, 'slug')}`,
    edit: listEdit('travel-styles'),
    title: (row) => brandTitle(row, 'name', 'seo_title', 'meta_title'),
    description: (row) => toMetaText(first(row, 'meta_description', 'description'), 160),
    schema: ['BreadcrumbList']
  },
  safari_packages: {
    // The public page reads meta_title, not seo_title.
    label: 'Safari packages', one: 'Safari package', titleField: 'meta_title', imageField: 'og_image_url', nameField: 'name', shareImages: ['og_image_url', 'hero_image_url'], targetWords: 600,
    path: (row) => `/${str(row, 'slug')}`,
    edit: listEdit('safari-packages'),
    title: (row) => brandTitle(row, 'name', 'meta_title'),
    description: (row) => toMetaText(first(row, 'meta_description', 'hero_subtitle'), 160),
    schema: ['BreadcrumbList']
  },
  comparisons: {
    label: 'Comparisons', one: 'Comparison', titleField: 'seo_title', imageField: null, nameField: 'title', shareImages: ['a_image_url', 'b_image_url'], targetWords: 400,
    path: (row) => `/compare/${str(row, 'slug')}`,
    edit: listEdit('comparisons'),
    title: (row) => brandTitle(row, 'title', 'seo_title', 'meta_title'),
    description: (row) => toMetaText(first(row, 'meta_description', 'intro'), 160),
    schema: ['BreadcrumbList', 'FAQPage']
  }
};

// ── Text and photos ──────────────────────────────────────────────────────────

type Photo = { url: string; alt: string };
const esc = (value: string) => value.replace(/&(?!#?\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const isHtml = (value: string) => /<(p|ul|ol|li|h[2-4]|strong|em|a|br|blockquote)\b/i.test(value);
const block = (value: unknown): string => {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return '';
  return isHtml(text) ? text : text.split(/\n{2,}/).map((part) => `<p>${esc(part.trim())}</p>`).join('');
};
const heading = (value: unknown, level = 2): string => (typeof value === 'string' && value.trim() ? `<h${level}>${esc(value.trim())}</h${level}>` : '');
const list = (value: unknown): string => {
  const items = Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : [];
  return items.length ? `<ul>${items.map((item) => `<li>${isHtml(item) ? item : esc(item)}</li>`).join('')}</ul>` : '';
};

const HEADING_KEYS = /^(title|heading|headline|question|q)$/;
const SKIP_KEYS = /(^_|^id$|_id$|^type$|icon|slug|variants|thumbnail|color|layout|^toc_label$|^translated|status|^alt$|_alt$|^label$|eyebrow)/i;
const IMAGE_KEYS = /(^|_)(image|photo)(_?url)?$|imageUrl$/i;
const LINK_KEYS = /href$/i;

/** Page-builder content (journal guides, landing pages, package sections) as plain HTML, in stored order. */
export const nestedHtml = (value: unknown, photos: Photo[], depth = 0): string => {
  if (depth > 8 || value === null || value === undefined) return '';
  if (typeof value === 'string') return block(value);
  if (Array.isArray(value)) return value.every((item) => typeof item === 'string') ? list(value) : value.map((item) => nestedHtml(item, photos, depth + 1)).join('');
  if (typeof value !== 'object') return '';
  const row = value as Row;
  let html = '';
  for (const [key, item] of Object.entries(row)) {
    if (IMAGE_KEYS.test(key)) {
      if (typeof item === 'string' && item.trim()) photos.push({ url: item.trim(), alt: first(row, 'alt', `${key}_alt`, 'image_alt') });
      continue;
    }
    if (LINK_KEYS.test(key)) {
      if (typeof item === 'string' && item.trim()) html += `<a href="${esc(item.trim()).replace(/"/g, '&quot;')}">${esc(first(row, key.replace(/href$/i, 'label'), 'label', 'button'))}</a>`;
      continue;
    }
    if (SKIP_KEYS.test(key)) continue;
    html += HEADING_KEYS.test(key) ? heading(item, depth > 2 ? 3 : 2) : nestedHtml(item, photos, depth + 1);
  }
  return html;
};

const contentOf = (type: SeoType, row: Row): { html: string; photos: Photo[]; altEditable: boolean } => {
  const photos: Photo[] = [];
  const name = str(row, SEO_SPECS[type].nameField);
  const own = (...keys: string[]) => {
    const seen = new Set<string>();
    for (const key of keys) {
      const url = str(row, key).trim();
      if (url && !seen.has(url)) { seen.add(url); photos.push({ url, alt: name }); }
    }
  };
  let html = '';
  let altEditable = false;
  if (type === 'tours') {
    own('main_image_url', 'banner_image_url');
    html = block(row.short_description) + block(row.full_description);
    const highlights = list(row.highlights);
    if (highlights) html += heading('Highlights') + highlights;
    for (const day of (Array.isArray(row.itinerary_days) ? row.itinerary_days : []) as Row[]) {
      html += heading(day.title, 3) + block(day.description) + list(day.activities);
      if (str(day, 'image_url')) photos.push({ url: str(day, 'image_url'), alt: str(day, 'title') });
    }
    html += block(row.customization_intro) + list(row.customization_options);
  } else if (type === 'blog_posts') {
    altEditable = true;
    if (str(row, 'featured_image_url')) photos.push({ url: str(row, 'featured_image_url'), alt: str(row, 'featured_image_alt') });
    const guide = row.guide as { sections?: unknown[] } | null;
    html = guide?.sections?.length ? nestedHtml(guide, photos) : block(row.content);
  } else if (type === 'destinations') {
    own('main_image_url', 'image_url', 'banner_image_url');
    html = block(row.short_description) + block(row.description) + nestedHtml(row.guide, photos);
  } else if (type === 'tour_categories') {
    own('image_url');
    html = block(row.short_description) + block(row.description) + block(row.who_its_for) + list(row.highlights) + nestedHtml(row.planning_notes, photos) + nestedHtml(row.landing_page_content, photos);
  } else if (type === 'lodges') {
    own('hero_image_url', 'image_url');
    html = block(row.short_description) + block(row.description) + block(row.why_we_recommend) + block(row.traveler_notes);
  } else if (type === 'travel_styles') {
    own('hero_image_url', 'image_url');
    html = block(row.emotional_promise) + block(row.description) + list(row.desires) + list(row.concerns);
  } else if (type === 'safari_packages') {
    own('hero_image_url');
    html = heading(row.hero_title) + block(row.hero_subtitle) + nestedHtml(row.sections, photos);
  } else {
    own('a_image_url', 'b_image_url');
    html = block(row.intro) + nestedHtml(row.dimensions, photos) + block(row.verdict) + nestedHtml(row.faqs, photos);
  }
  return { html, photos, altEditable };
};

export type SeoPage = {
  type: SeoType;
  id: string;
  name: string;
  path: string;
  editHref: string;
  status: string;
  /** On the website right now. */
  live: boolean;
  /** Lodges and packages can be live but kept out of search engines. */
  indexable: boolean;
  title: string;
  ownTitle: string;
  description: string;
  /** The written SEO description; empty when the page falls back to its own text. */
  metaDescription: string;
  shareImage: string;
  schema: string[];
  html: string;
  photos: Photo[];
  altEditable: boolean;
};

export const seoPageOf = (type: SeoType, row: Row): SeoPage => {
  const spec = SEO_SPECS[type];
  const content = contentOf(type, row);
  const name = str(row, spec.nameField).trim();
  return {
    type,
    id: String(row.id ?? ''),
    name: name || 'Untitled',
    path: spec.path(row),
    editHref: spec.edit(row),
    status: str(row, 'status') || 'draft',
    live: str(row, 'status') === 'published' && row.show_property_publicly !== false,
    indexable: type === 'safari_packages' ? row.indexable === true : row.indexable !== false,
    title: spec.title(row),
    ownTitle: first(row, spec.titleField) || name,
    description: spec.description(row),
    metaDescription: str(row, 'meta_description').trim(),
    shareImage: first(row, ...spec.shareImages),
    schema: spec.schema,
    html: content.html,
    photos: content.photos,
    altEditable: content.altEditable
  };
};

export const scoreSeoPage = (
  page: SeoPage,
  keywords: string[],
  extra: Pick<ScoreInput, 'keywordAlsoOn' | 'titlePx' | 'siteHost' | 'currentYear'> = {}
): ScoreResult =>
  scorePage({
    title: page.title,
    ownTitle: page.ownTitle,
    description: page.description,
    path: page.path,
    html: page.html,
    images: page.photos,
    altEditable: page.altEditable,
    keywords,
    targetWords: SEO_SPECS[page.type].targetWords,
    ...(page.type === 'blog_posts' ? { autoContents: /<h2\b/i.test(page.html) } : {}),
    ...extra
  });

const same = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Other records with the same main keyword. */
export const keywordConflicts = <T extends { type: string; id: string; label: string; keywords: string[] }>(current: { type: string; id: string; keyword: string }, all: T[]): T[] => {
  const wanted = same(current.keyword);
  return wanted ? all.filter((item) => !(item.type === current.type && item.id === current.id) && same(item.keywords[0] ?? '') === wanted) : [];
};
