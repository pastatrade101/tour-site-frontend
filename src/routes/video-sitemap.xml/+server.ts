import { SITE_URL } from '$lib/config/env';
import { siteOrigin } from '$lib/seoPolicy';
import { missing, publicSeo, renderVideoSitemap, unavailable, videoEntries, xmlResponse } from '$lib/server/mediaSitemaps';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, fetch }) => {
  const seo = await publicSeo(fetch);
  if (!seo) return unavailable();
  if (!seo.video_sitemap) return missing();
  return xmlResponse(renderVideoSitemap(videoEntries(seo.schema_templates, siteOrigin(SITE_URL, url.origin))));
};
