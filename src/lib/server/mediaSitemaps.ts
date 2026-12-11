/** The video and Google News sitemaps. Both are off until someone switches them on in the CMS. */
import { DEFAULT_LOCALE, localizeHref } from '../i18n';
import type { PublicSeo } from '../seoTypes';
import { disallowsIndexing, type SeoOverride } from '../seoPolicy';

const escapeXml = (value: string) => value.replace(/[<>&"']/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[char]!);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const first = (value: unknown) => text(Array.isArray(value) ? value[0] : value);
const address = (value: unknown, origin: string) => { const url = first(value); return url.startsWith('/') ? `${origin}${url}` : /^https:\/\/\S+$/i.test(url) ? url : ''; };

/** "PT1M30S" to seconds. */
export const durationSeconds = (value: unknown): number | null => {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(text(value));
  if (!match) return null;
  const total = Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
  return total >= 1 && total <= 28_800 ? total : null;
};

export type VideoEntry = { page: string; title: string; description: string; thumbnail: string; content: string; player: string; seconds: number | null; published: string };
/**
 * The website has no video library, so videos come from the schema templates
 * of type VideoObject, on the exact pages they were given to. A video missing
 * anything Google requires is left out rather than sent incomplete.
 */
export const videoEntries = (templates: PublicSeo['schema_templates'], origin: string): VideoEntry[] =>
  templates.flatMap(({ data, paths, exclude }) => {
    if (![data['@type']].flat().includes('VideoObject')) return [];
    const video = {
      title: text(data.name), description: text(data.description), thumbnail: address(data.thumbnailUrl, origin),
      content: address(data.contentUrl, origin), player: address(data.embedUrl, origin), seconds: durationSeconds(data.duration), published: text(data.uploadDate)
    };
    if (!video.title || !video.description || /%/.test(video.title + video.description + video.thumbnail) || !video.thumbnail || (!video.content && !video.player)) return [];
    return paths.filter((path) => !path.endsWith('/*') && !exclude.includes(path)).map((path) => ({ page: `${origin}${path}`, ...video }));
  });

export const renderVideoSitemap = (videos: VideoEntry[]): string => {
  const pages = new Map<string, VideoEntry[]>();
  for (const video of videos) pages.set(video.page, [...(pages.get(video.page) ?? []), video]);
  const urls = [...pages].map(([page, items]) => `  <url>\n    <loc>${escapeXml(page)}</loc>${items.map((item) => `
    <video:video>
      <video:thumbnail_loc>${escapeXml(item.thumbnail)}</video:thumbnail_loc>
      <video:title>${escapeXml(item.title)}</video:title>
      <video:description>${escapeXml(item.description.slice(0, 2048))}</video:description>${item.content ? `\n      <video:content_loc>${escapeXml(item.content)}</video:content_loc>` : ''}${item.player ? `\n      <video:player_loc>${escapeXml(item.player)}</video:player_loc>` : ''}${item.seconds ? `\n      <video:duration>${item.seconds}</video:duration>` : ''}${/^\d{4}-\d{2}-\d{2}/.test(item.published) ? `\n      <video:publication_date>${escapeXml(item.published)}</video:publication_date>` : ''}
    </video:video>`).join('')}\n  </url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n${urls}\n</urlset>\n`;
};

export type NewsPost = { slug: string; title: string; published_at?: string | null; status?: string; category?: string | null };
/** Google News reads articles of the last two days only, at most 1,000 of them. */
export const newsEntries = (posts: NewsPost[], overrides: SeoOverride[], origin: string, now: number) => {
  const hidden = new Set(overrides.filter((row) => disallowsIndexing(row.robots)).map((row) => row.path));
  return posts
    .filter((post) => post.status === undefined || post.status === 'published')
    .map((post) => ({ path: localizeHref(`/blog/${post.category ? `${post.category}/` : ''}${post.slug}`, DEFAULT_LOCALE), title: post.title, at: Date.parse(post.published_at ?? '') }))
    .filter((post) => Number.isFinite(post.at) && post.at <= now && now - post.at <= 2 * 86_400_000 && !hidden.has(post.path))
    .sort((a, b) => b.at - a.at)
    .slice(0, 1000)
    .map((post) => ({ loc: `${origin}${post.path}`, title: post.title, date: new Date(post.at).toISOString() }));
};
export const renderNewsSitemap = (entries: ReturnType<typeof newsEntries>, name: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${entries.map((entry) => `  <url>
    <loc>${escapeXml(entry.loc)}</loc>
    <news:news>
      <news:publication><news:name>${escapeXml(name)}</news:name><news:language>${DEFAULT_LOCALE}</news:language></news:publication>
      <news:publication_date>${entry.date}</news:publication_date>
      <news:title>${escapeXml(entry.title)}</news:title>
    </news:news>\n  </url>`).join('\n')}\n</urlset>\n`;

/** The public SEO settings, or null when they cannot be read. */
export const publicSeo = async (fetch: typeof globalThis.fetch): Promise<PublicSeo | null> => {
  try {
    const response = await fetch('/api/public/seo', { signal: AbortSignal.timeout(8_000) });
    return response.ok ? ((await response.json()) as { data?: PublicSeo }).data ?? null : null;
  } catch { return null; }
};
export const xmlResponse = (body: string) => new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
export const unavailable = () => new Response('Temporarily unavailable. Please retry shortly.\n', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '300' } });
export const missing = () => new Response('Not found\n', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
