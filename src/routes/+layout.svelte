<script lang="ts">
  import { browser } from '$app/environment';
  import { page } from '$app/stores';
  import { afterNavigate, goto } from '$app/navigation';
  import { env as publicEnv } from '$env/dynamic/public';
  import { onMount, setContext } from 'svelte';
  import '../app.css';
  import Navbar from '$lib/components/public/Navbar.svelte';
  import Footer from '$lib/components/public/Footer.svelte';
  import ConsentDialog from '$lib/components/public/ConsentDialog.svelte';
  import JsonLd from '$lib/components/public/JsonLd.svelte';
  import BackToTop from '$lib/components/public/BackToTop.svelte';
  import WhatsAppFab from '$lib/components/public/WhatsAppFab.svelte';
  import LiveChat from '$lib/components/public/LiveChat.svelte';
  import NavigationProgress from '$lib/components/public/NavigationProgress.svelte';
  import ShortlistFab from '$lib/components/public/ShortlistFab.svelte';
  import CompareDock from '$lib/components/public/compare/CompareDock.svelte';
  import { consentChoice } from '$lib/consent';
  import { setupPwaInstall } from '$lib/pwa';
  import { initSmoothScrolling, setupGsap } from '$lib/animations';
  import { api } from '$lib/api/client';
  import { installWhatsAppTracking, isProdHost, trackSession, trackPageView } from '$lib/analytics';
  import { loadClarity } from '$lib/clarity';
  import { applyBranding, branding } from '$lib/branding';
  import { SITE_URL } from '$lib/config/env';
  import { defaultPageLocales, disallowsIndexing, isPrivateOrUtilityPath, siteOrigin as resolveSiteOrigin } from '$lib/seoPolicy';
  import { organizationFactsLd, type PageSeo } from '$lib/seo';
  import { KNOWN_LOCALES, stripLocale } from '$lib/i18n';
  import { AUTO_LINKS, type AutoLinker } from '$lib/autoLinks';
  import { fillTemplate, locationsLd, templatesFor, typeOfRoute } from '$lib/seoTemplates';
  import { loadPublicSettings } from '$lib/settings';
  import { initCurrency } from '$lib/currency';
  import { cdnUrl, unreadableShareImage } from '$lib/img';
  import LanguageSwitcher from '$lib/components/public/LanguageSwitcher.svelte';
  import { installLocaleLinks } from '$lib/enquiry/localeLinks';
  import { DEFAULT_LOCALE, localeFromPath, localizeHref, rememberedLocale } from '$lib/i18n';
  import { locale as localeStore } from '$lib/i18n/ui';
  import type { LayoutData } from './$types';

  export let data: LayoutData;

  $: isAdmin = stripLocale($page.url.pathname).startsWith('/admin');

  // ── Locale ──────────────────────────────────────────────────────────────────
  // One assignment drives every static UI string on the page.
  $: activeLocale = data.locale ?? DEFAULT_LOCALE;
  $: localeStore.set(activeLocale);
  // The server stamps <html lang> for the address it rendered. A client-side
  // move between locales — the remembered-language redirect below — does not go
  // back through it, so the attribute is kept in step here. A document that
  // says it is English while showing German is what a screen reader reads out.
  $: if (typeof document !== 'undefined') document.documentElement.lang = activeLocale;
  $: languages = data.languages ?? [];
  // Entity pages publish the locales they actually exist in; everything else
  // (static pages, listings) is available in every enabled language because its
  // chrome is dictionary-translated and its content falls back per field.
  $: pageLocales = ($page.data as { availableLocales?: string[] })?.availableLocales ?? defaultPageLocales($page.url.pathname);
  let localeLinks: ReturnType<typeof installLocaleLinks> | undefined;
  $: if (browser && activeLocale && !isAdmin) localeLinks?.refresh();
  afterNavigate(() => localeLinks?.refresh());

  $: alternateLocales = languages
    .filter((language) => language.enabled && (KNOWN_LOCALES as readonly string[]).includes(language.code))
    .filter((language) => !pageLocales || pageLocales.includes(language.code))
    .map((language) => language.code);

  // Site origin from PUBLIC_SITE_URL (.env), falling back to the live request origin.
  $: siteOrigin = resolveSiteOrigin(SITE_URL, $page.url.origin);
  // A locale URL is only canonical when that language actually has published
  // content. /de/… on an untranslated page serves English text at a German
  // address — pointing its canonical at the default-language URL is what stops
  // it competing with the original as duplicate content.
  $: localeIsPublished = (activeLocale === DEFAULT_LOCALE || alternateLocales.includes(activeLocale)) && (!pageLocales || pageLocales.includes(activeLocale));
  // A numbered list page (/tours?page=2) is its own address. Only that exact
  // shape is accepted, so no other query string can reach the canonical.
  $: canonicalSearch = /^\?page=[1-9]\d{0,3}$/.test(($page.data as { seo?: PageSeo | null })?.seo?.canonicalSearch ?? '')
    ? String(($page.data as { seo?: PageSeo | null }).seo?.canonicalSearch)
    : '';
  $: canonicalUrl = `${siteOrigin}${localizeHref($page.url.pathname, localeIsPublished ? activeLocale : DEFAULT_LOCALE)}${canonicalSearch}`;
  $: orgUrl = `${siteOrigin}/`;
  $: mediaCdnOrigin = (publicEnv.PUBLIC_MEDIA_CDN_URL || '').trim().replace(/\/+$/, '');
  // Only a plain token is accepted, so a mistyped value cannot inject markup.
  const verificationToken = (value: string | undefined) => (/^[A-Za-z0-9_-]{8,200}$/.test((value ?? '').trim()) ? (value ?? '').trim() : '');
  const googleVerification = verificationToken(publicEnv.PUBLIC_GOOGLE_SITE_VERIFICATION);
  const bingVerification = verificationToken(publicEnv.PUBLIC_BING_SITE_VERIFICATION);

  // Resolve SEO before rendering so crawlers receive the same indexing rules
  // and canonical target used by the sitemap.
  $: seoOverride = data.seoOverride ?? null;

  // Effective head values: override ?? current default (defaults are byte-identical to before).
  // A page can publish its own SEO through load data — that is how entity
  // pages get a server-rendered title and description instead of emitting a
  // second <head> block of their own, which would leave two titles and two
  // canonicals in the document. Admin overrides still win over everything.
  $: pageSeo = ($page.data as { seo?: PageSeo | null })?.seo ?? null;
  $: seoTitle = seoOverride?.title || pageSeo?.title || data.seoDefaults?.title || $branding.site_name;
  $: seoDescription = seoOverride?.meta_description || pageSeo?.description || data.seoDefaults?.description || `${$branding.tagline}. ${$branding.positioning}`;
  $: seoOgTitle = seoOverride?.og_title || seoOverride?.title || pageSeo?.ogTitle || pageSeo?.title || $branding.site_name;
  $: seoOgDescription = seoOverride?.og_description || seoOverride?.meta_description || pageSeo?.ogDescription || pageSeo?.description || $branding.positioning;
  $: seoCanonical = seoOverride?.canonical_url || canonicalUrl;
  // Prefer a page image, then the editor-configured default, then the bundled
  // 1200×630 safari share image. Crawlers need an absolute URL, so a site path
  // is resolved against the site origin.
  $: defaultOgImage = typeof data.defaultOgImage === 'string' && data.defaultOgImage ? data.defaultOgImage : '/images/og-default.jpg';
  // An AVIF set by hand (page override or CMS default) cannot be shown in link
  // previews, so it gives way to the next image rather than a blank card.
  $: seoOgImageRaw = cdnUrl(
    [seoOverride?.og_image_url, pageSeo?.ogImage, defaultOgImage, '/images/og-default.jpg'].find(
      (url) => url && !unreadableShareImage(url)
    ) ?? ''
  );
  $: seoOgImage = seoOgImageRaw.startsWith('/') ? `${siteOrigin}${seoOgImageRaw}` : seoOgImageRaw;
  $: seoOgImageAlt = pageSeo?.imageAlt || seoOgTitle;
  $: seoType = pageSeo?.type || (stripLocale($page.url.pathname).startsWith('/blog/') ? 'article' : 'website');
  $: indexingData = $page.data as { package?: { indexable?: boolean }; lodge?: { indexable?: boolean }; journal?: { noindex?: boolean } };
  // A journal category with nothing published yet is a "coming soon" page: shown, never indexed.
  $: contentNoindex = (indexingData.package && indexingData.package.indexable !== true) || indexingData.lodge?.indexable === false || indexingData.journal?.noindex === true;
  $: seoRobots = contentNoindex || isPrivateOrUtilityPath($page.url.pathname) ? 'noindex, nofollow' : seoOverride?.robots || '';
  $: seoStructured = seoOverride?.structured_data && !Array.isArray(seoOverride.structured_data) ? seoOverride.structured_data : null;

  // Company facts from Settings (the ones the footer shows), each only when set.
  $: organizationFacts = organizationFactsLd(data.organization);

  // ── SEO suite (Admin → SEO): automatic links, schema templates, offices ────
  // One object per visit, read by every RichText on the page. Filled during
  // set-up as well, so the first server render already has the links.
  const autoLinker: AutoLinker = { rules: [], path: '', locale: DEFAULT_LOCALE, used: new Map() };
  setContext(AUTO_LINKS, autoLinker);
  const prepareLinks = (rules: AutoLinker['rules'], path: string, locale: string) => Object.assign(autoLinker, { rules, path, locale });
  prepareLinks(data.seoSuite?.link_rules ?? [], stripLocale($page.url.pathname), data.locale ?? DEFAULT_LOCALE);
  $: prepareLinks(isAdmin ? [] : data.seoSuite?.link_rules ?? [], stripLocale($page.url.pathname), activeLocale);

  $: seoPath = stripLocale($page.url.pathname);
  $: suiteActive = Boolean(data.seoSuite) && !isAdmin && !$page.error && !disallowsIndexing(seoRobots);
  $: extraStructured = suiteActive && data.seoSuite
    ? [
        ...templatesFor(data.seoSuite.schema_templates, { type: typeOfRoute($page.route.id), path: seoPath })
          .map((item) => fillTemplate(item.data, { title: seoTitle, description: seoDescription, url: seoCanonical, image: seoOgImage }) as Record<string, unknown> | undefined),
        // Offices belong on the pages about the company, not on every tour.
        ...(['/', '/contact', '/about'].includes(seoPath) ? locationsLd(data.seoSuite.locations, orgUrl) : [])
      ].filter((item): item is Record<string, unknown> => Boolean(item))
    : [];

  let smoothScrollCleanup: (() => void) | undefined;

  const runWhenIdle = (fn: () => void) => {
    if (!browser) return;
    const idle = (window as Window & { requestIdleCallback?: (callback: () => void, options?: { timeout?: number }) => number })
      .requestIdleCallback;
    if (idle) idle(() => fn(), { timeout: 1800 });
    else window.setTimeout(fn, 500);
  };

  $: if (browser) {
    if (isAdmin && smoothScrollCleanup) {
      smoothScrollCleanup();
      smoothScrollCleanup = undefined;
    }

    if (!isAdmin && !smoothScrollCleanup) {
      smoothScrollCleanup = initSmoothScrolling();
    }
  }

  const loadBranding = async () => {
    try {
      const response = await api.branding.get();
      applyBranding(response.data as Record<string, unknown>);
    } catch {
      // Defaults already live in app.css :root — nothing to do on failure.
    }
  };

  // Local dev / preview hosts must never pollute the production GA4 / Clarity
  // data — isProdHost (lib/analytics) also keeps them out of the in-house record.

  // Load GA4 (gtag) on the public site — gated by the consent mode below and a
  // configured PUBLIC_GA4_MEASUREMENT_ID. send_page_view is off so the SPA page-view
  // tracker (afterNavigate → trackPageView) is the single source of truth; we send
  // the current page once here to catch the entry page.
  const loadGa4 = () => {
    // When the GA4 stream has been combined into a Google tag (GT-…), Google
    // only serves GA4 through that tag — gtag/js?id=G-… answers 404 and nothing
    // is measured. PUBLIC_GOOGLE_TAG_ID names the combined tag; GA4 hits still
    // land in the PUBLIC_GA4_MEASUREMENT_ID stream it carries.
    const id = publicEnv.PUBLIC_GOOGLE_TAG_ID || publicEnv.PUBLIC_GA4_MEASUREMENT_ID;
    if (!browser || !id || isAdmin || !isProdHost() || document.getElementById('ga4-src')) return;
    const script = document.createElement('script');
    script.id = 'ga4-src';
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.appendChild(script);
    const w = window as unknown as { dataLayer: unknown[]; gtag: (...args: unknown[]) => void };
    w.dataLayer = w.dataLayer || [];
    w.gtag = function gtag() { w.dataLayer.push(arguments); };
    w.gtag('js', new Date());
    w.gtag('config', id, { anonymize_ip: true, send_page_view: false });
    trackPageView();
  };

  // Microsoft Clarity — UX companion to GA4 (session recordings, heatmaps, rage/dead
  // clicks). Analytics consent, production host, public site, and a
  // configured PUBLIC_CLARITY_PROJECT_ID. Clarity handles SPA route changes itself.
  const loadClarityIfReady = () => {
    const id = publicEnv.PUBLIC_CLARITY_PROJECT_ID;
    if (!browser || !id || isAdmin || !isProdHost()) return;
    loadClarity(id);
  };

  // Google Tag Manager — the official container snippet, behind the same gates as
  // GA4: the consent mode below, production host, public site, and a configured
  // PUBLIC_GTM_ID. It shares the `dataLayer` gtag already uses. If the container also
  // fires a GA4 page-view tag, page views will count twice alongside loadGa4 — pick one.
  const loadGtm = () => {
    const id = publicEnv.PUBLIC_GTM_ID;
    if (!browser || !id || isAdmin || !isProdHost() || document.getElementById('gtm-src')) return;
    const w = window as unknown as { dataLayer: unknown[] };
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
    const script = document.createElement('script');
    script.id = 'gtm-src';
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`;
    const first = document.getElementsByTagName('script')[0];
    (first?.parentNode ?? document.head).insertBefore(script, first ?? null);
  };

  // Google Consent Mode v2 (defaults set in app.html, updates in lib/consent).
  // 'advanced' (default): GA4 and GTM load for every visitor and stay
  // cookieless until the matching consent, so a lead from someone who declined
  // still reaches Google as an anonymous signal it can model. 'basic'
  // (PUBLIC_CONSENT_MODE=basic): they load only after consent, as before.
  // Clarity records sessions, so it waits for analytics consent either way.
  const advancedConsent = publicEnv.PUBLIC_CONSENT_MODE !== 'basic';
  $: if (browser) {
    if (advancedConsent || $consentChoice?.analytics) loadGa4();
    if (advancedConsent || $consentChoice?.marketing) loadGtm();
    if ($consentChoice?.analytics) loadClarityIfReady();
  }

  // One page_view per navigation (initial + every client-side route change). Deduped
  // + query-stripped inside trackPageView. Public site only.
  afterNavigate(() => {
    if (!isAdmin) trackPageView();
  });

  /**
   * Arrive in the language you last chose.
   *
   * The prefix in the address already carries the locale through refreshes,
   * shared links and browsing. What it cannot carry is an arrival with no
   * prefix at all — the bare domain, an old bookmark, a link from elsewhere —
   * so the remembered choice is applied once, on load.
   *
   * An address that names its own locale always wins, and this never runs for
   * the default language, so nobody who switched back to English is dragged
   * away from it.
   */
  const applyRememberedLocale = () => {
    if (isAdmin) return;
    const stored = rememberedLocale();
    if (!stored || stored === DEFAULT_LOCALE || stored === activeLocale) return;
    if (localeFromPath($page.url.pathname) !== DEFAULT_LOCALE) return;
    // Entity pages publish the locales they exist in; do not send anyone to one
    // this page has no translation for.
    if (pageLocales && !pageLocales.includes(stored)) return;

    const target = localizeHref($page.url.pathname, stored) + $page.url.search;
    if (target !== $page.url.pathname + $page.url.search) void goto(target, { replaceState: true });
  };

  onMount(() => {
    localeLinks = installLocaleLinks(() => ({ locale: activeLocale, admin: isAdmin, origin: siteOrigin }));
    runWhenIdle(() => void setupGsap());
    void loadBranding();
    void loadPublicSettings();
    void initCurrency();
    setupPwaInstall();
    applyRememberedLocale();
    if (!isAdmin) trackSession(); // fire-and-forget attribution beacon (public only)
    // Every WhatsApp link on the public site is a lead — one listener counts them all.
    const stopWhatsApp = isAdmin ? undefined : installWhatsAppTracking();
    return () => {
      smoothScrollCleanup?.();
      stopWhatsApp?.();
      localeLinks?.stop();
    };
  });
</script>


<svelte:head>
  <title>{seoTitle}</title>
  <meta name="description" content={seoDescription} />
  <meta property="og:title" content={seoOgTitle} />
  <meta property="og:description" content={seoOgDescription} />
  <meta property="og:type" content={seoType} />
  <meta property="og:url" content={seoCanonical} />
  <meta property="og:site_name" content={$branding.site_name} />
  {#if seoOgImage}<meta property="og:image" content={seoOgImage} />{/if}
  {#if seoOgImage}<meta property="og:image:alt" content={seoOgImageAlt} />{/if}
  <meta name="twitter:card" content={seoOgImage ? 'summary_large_image' : 'summary'} />
  <meta name="twitter:title" content={seoOgTitle} />
  <meta name="twitter:description" content={seoOgDescription} />
  {#if seoOgImage}<meta name="twitter:image" content={seoOgImage} />{/if}
  {#if seoOgImage}<meta name="twitter:image:alt" content={seoOgImageAlt} />{/if}
  <link rel="canonical" href={seoCanonical} />
  {#if seoRobots}<meta name="robots" content={seoRobots} />{/if}
  <!-- hreflang for every locale this page genuinely exists in, plus x-default
       pointing at the unprefixed default-language address. Locales without a
       published translation are excluded, so search engines are never sent to
       a page that would simply fall back to English. -->
  {#if !isPrivateOrUtilityPath($page.url.pathname) && !disallowsIndexing(seoRobots) && seoCanonical === canonicalUrl && alternateLocales.length > 1}
    {#each alternateLocales as code (code)}
      <link rel="alternate" hreflang={code} href={`${siteOrigin}${localizeHref($page.url.pathname, code)}${canonicalSearch}`} />
    {/each}
    <link rel="alternate" hreflang="x-default" href={`${siteOrigin}${localizeHref($page.url.pathname, DEFAULT_LOCALE)}${canonicalSearch}`} />
  {/if}
  <!-- Search Console / Bing Webmaster ownership, when the owner sets the code
       they were given (PUBLIC_GOOGLE_SITE_VERIFICATION, PUBLIC_BING_SITE_VERIFICATION).
       Nothing is written while they are empty. -->
  {#if !isAdmin && googleVerification}<meta name="google-site-verification" content={googleVerification} />{/if}
  {#if !isAdmin && bingVerification}<meta name="msvalidate.01" content={bingVerification} />{/if}
  {#if mediaCdnOrigin}
    <link rel="preconnect" href={mediaCdnOrigin} crossorigin="anonymous" />
    <link rel="dns-prefetch" href={mediaCdnOrigin} />
  {/if}
</svelte:head>

<!-- Org-wide schema (JsonLd injects via {@html}; a {mustache} inside <script> is
     not interpolated by Svelte, which is what broke the old inline block). -->
<JsonLd
  data={{
    '@graph': [
      {
        '@id': `${orgUrl}#organization`,
        '@type': 'TravelAgency',
        name: $branding.company_name,
        url: orgUrl,
        slogan: $branding.tagline,
        // The same bird mark as the site's icon, at a size search engines accept.
        logo: { '@type': 'ImageObject', url: `${siteOrigin}/icons/icon-512.png`, width: 512, height: 512 },
        ...organizationFacts
      },
      {
        '@id': `${orgUrl}#website`,
        '@type': 'WebSite',
        name: $branding.site_name,
        url: orgUrl,
        publisher: { '@id': `${orgUrl}#organization` },
        // Every language the site is published in, not just this page's.
        inLanguage: languages
          .filter((language) => language.enabled && (KNOWN_LOCALES as readonly string[]).includes(language.code))
          .map((language) => language.code)
      }
    ]
  }}
/>
<!-- Per-page structured data override (Tier 2), only when an admin has set one. -->
{#if seoStructured}
  <JsonLd data={seoStructured} />
{/if}
{#each extraStructured as item, index (index)}
  <JsonLd data={item} />
{/each}

{#if !isAdmin}
  <NavigationProgress />
  <Navbar />
{/if}

<slot />

{#if !isAdmin}
  <Footer />
  <ShortlistFab />
  <CompareDock />
  <BackToTop />
  <WhatsAppFab />
  <LiveChat />
  <ConsentDialog />
{/if}
