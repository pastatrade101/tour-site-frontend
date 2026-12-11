import { SITE_URL } from '$lib/config/env';
import { siteOrigin } from '$lib/seoPolicy';
import { KNOWN_LOCALES } from '$lib/i18n';
import { publicSeo } from '$lib/server/mediaSitemaps';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, fetch }) => {
  const origin = siteOrigin(SITE_URL, url.origin);
  const blocked = ['', ...KNOWN_LOCALES.map((locale) => `/${locale}`)]
    .flatMap((prefix) => ['admin', 'api'].flatMap((path) => [`Disallow: ${prefix}/${path}$`, `Disallow: ${prefix}/${path}/`]));
  // The extra sitemaps, when they are switched on. Unreadable settings only leave them out.
  const seo = await publicSeo(fetch);
  const extra = [seo?.video_sitemap && 'video-sitemap.xml', seo?.news_sitemap && seo.news_name && 'news-sitemap.xml'].filter(Boolean).map((file) => `Sitemap: ${origin}/${file}\n`).join('');
  return new Response(`# A plain-text guide to this site for AI assistants: ${origin}/llms.txt\n\nUser-agent: *\nAllow: /\n${blocked.join('\n')}\n\nSitemap: ${origin}/sitemap.xml\n${extra}`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300' }
  });
};
