import { missing, publicSeo } from '$lib/server/mediaSitemaps';
import type { RequestHandler } from './$types';

/** Proves to IndexNow (Bing, Yandex, Seznam, Naver) that the site is ours. Public by design. */
export const GET: RequestHandler = async ({ params, fetch }) => {
  const seo = await publicSeo(fetch);
  if (!seo?.indexnow_file || seo.indexnow_file !== params.key) return missing();
  return new Response(seo.indexnow_file, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
};
