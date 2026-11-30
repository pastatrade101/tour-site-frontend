<script lang="ts">
  /**
   * The tour editor's Search & sharing tab.
   *
   * Everything shown here is worked out with the same functions the public
   * tour page uses ($lib/seoPreview), on the unsaved form, so what an editor
   * sees is what Google and link previews get after saving. Nothing here
   * writes anywhere except the three fields it is bound to.
   */
  import { onMount } from 'svelte';
  import { CircleCheck, ExternalLink, Info, TriangleAlert } from '@lucide/svelte';
  import { api } from '$lib/api/client';
  import { cdnUrl, shareImageOf, unreadableShareImage } from '$lib/img';
  import {
    DESCRIPTION_MAX_CHARS,
    FIELD_LABELS,
    SHARE_IMAGE_IDEAL,
    SHARE_IMAGE_MIN_WIDTH,
    TITLE_MAX_CHARS,
    TITLE_MAX_PX,
    TOUR_SHARE_IMAGE_FIELDS,
    descriptionLengthCheck,
    findDuplicates,
    resolveDescription,
    resolveTourTitle,
    shareImageSource,
    titleLengthCheck,
    type Check
  } from '$lib/seoPreview';
  import type { EntityTranslations } from '$lib/types';
  import AdminFormInput from './AdminFormInput.svelte';
  import AdminTextArea from './AdminTextArea.svelte';
  import MediaPicker from './MediaPicker.svelte';

  type MediaItem = { file_name: string; file_url: string; thumbnail_url?: string | null; id: string };
  type Sibling = { id: string; label: string; title: string; description: string; href?: string };

  /** The tour as it stands in the form, unsaved edits included. */
  export let record: Record<string, unknown> = {};
  export let seoTitle = '';
  export let metaDescription = '';
  export let shareImage = '';
  export let slug = '';
  export let status = 'draft';
  /** The address and status as last saved: what is live right now. */
  export let savedSlug = '';
  export let savedStatus = '';
  export let entityId: string | null = null;
  export let mediaItems: MediaItem[] = [];
  export let siteHost = 'goldfinch-adventures.com';

  // ── What the page will output ──────────────────────────────────────────────
  $: current = { ...record, seo_title: seoTitle, meta_description: metaDescription, og_image_url: shareImage };
  $: title = resolveTourTitle(current);
  $: description = resolveDescription(current);
  $: imageSource = shareImageSource(current);
  $: pageImage = shareImageOf(current, ...TOUR_SHARE_IMAGE_FIELDS);
  $: imageUnreadable = Boolean(imageSource) && !pageImage;
  $: cardImage = pageImage || siteDefaultImage;
  $: path = `/tours/${slug || 'new-tour'}`;

  // Google measures titles in pixels of 20px Arial; so does this, in the browser.
  let measure: CanvasRenderingContext2D | null = null;
  $: titlePx = measure ? widthOf(measure, title.text, '20px Arial') : null;
  const widthOf = (ctx: CanvasRenderingContext2D, value: string, font: string) => {
    ctx.font = font;
    return ctx.measureText(value).width;
  };

  // ── The share image's real size ─────────────────────────────────────────────
  let siteDefaultImage = '';
  let imageSize: { width: number; height: number } | null = null;
  let imageFailed = false;
  let probing = '';
  $: if (measure) probe(cardImage);
  const probe = (url: string) => {
    if (url === probing) return;
    probing = url;
    imageSize = null;
    imageFailed = false;
    if (!url) return;
    const img = new Image();
    img.onload = () => {
      if (probing === url) imageSize = { width: img.naturalWidth, height: img.naturalHeight };
    };
    img.onerror = () => {
      if (probing === url) imageFailed = true;
    };
    img.src = cdnUrl(url);
  };

  // ── Things that change what the live page outputs ───────────────────────────
  let override: Record<string, unknown> | null = null;
  let overrideFor = '';
  $: livePath = savedSlug ? `/tours/${savedSlug}` : '';
  $: if (measure && livePath !== overrideFor) loadOverride(livePath);
  const loadOverride = async (target: string) => {
    overrideFor = target;
    override = null;
    if (!target) return;
    try {
      const response = await api.pageSeo.resolve(target);
      if (overrideFor === target) override = response.data?.match ? response.data.seo ?? null : null;
    } catch {
      // Unknown is not "none": the check below says it could not look.
      if (overrideFor === target) override = { unknown: true };
    }
  };

  let translations: EntityTranslations | null = null;

  // Every tour, as its page outputs them, for the duplicate check. The list
  // endpoint has no full_description, so a tour that relies on it for its
  // description simply never matches; that only hides a duplicate, never
  // invents one.
  let siblings: Sibling[] = [];
  const loadSiblings = async () => {
    const rows: Record<string, unknown>[] = [];
    for (let page = 1; page <= 10; page += 1) {
      const response = await api.tours.list({ limit: 100, page, status: 'all' });
      const items = (response.data?.items ?? []) as unknown as Record<string, unknown>[];
      rows.push(...items);
      if (items.length < 100) break;
    }
    siblings = rows.map((row) => ({
      id: String(row.id ?? ''),
      label: String(row.title ?? row.slug ?? 'Untitled tour'),
      title: resolveTourTitle(row).text,
      description: resolveDescription(row).text
    }));
  };

  onMount(() => {
    measure = document.createElement('canvas').getContext('2d');
    api.settings
      .public()
      .then((response) => {
        const value = (response.data as Record<string, unknown> | null)?.default_og_image_url;
        siteDefaultImage = typeof value === 'string' && value.trim() && !unreadableShareImage(value) ? value.trim() : '/images/og-default.jpg';
      })
      .catch(() => (siteDefaultImage = '/images/og-default.jpg'));
    loadSiblings().catch(() => (siblings = []));
    if (entityId) {
      api.translations
        .forEntity('tours', entityId)
        .then((response) => (translations = response.data ?? null))
        .catch(() => (translations = null));
    }
  });

  // ── Each language, as its page will output it ───────────────────────────────
  type LanguageRow = {
    code: string;
    name: string;
    published: boolean;
    title: string;
    titleNote: string;
    titleOk: boolean;
    description: string;
    descriptionNote: string;
    descriptionOk: boolean;
  };
  $: languageRows = languagesOf(translations, current);
  const filled = (value: unknown) => (typeof value === 'string' ? value.trim().length > 0 : Array.isArray(value) && value.length > 0);
  const languagesOf = (data: EntityTranslations | null, base: Record<string, unknown>): LanguageRow[] => {
    if (!data) return [];
    return (data.languages ?? [])
      .filter((language) => language.enabled && !language.is_default)
      .map((language) => {
        const row = data.translations?.[language.code];
        // The site only uses a translation once it is published; until then
        // every field of that language falls back to the English text.
        const published = row?.translation_status === 'published';
        const fields = published ? row?.fields ?? {} : {};
        const translated = Object.keys(fields).filter((key) => filled(fields[key]));
        const merged = { ...base, ...Object.fromEntries(translated.map((key) => [key, fields[key]])), translated_fields: translated };
        const t = resolveTourTitle(merged);
        const d = resolveDescription(merged);
        const titleKey = t.source;
        const titleOk = translated.includes(titleKey);
        const descriptionOk = Boolean(d.source && translated.includes(d.source));
        return {
          code: language.code,
          name: language.name,
          published,
          title: t.text,
          titleOk,
          titleNote: titleOk ? `Translated ${FIELD_LABELS[titleKey]}` : `English ${FIELD_LABELS[titleKey]}`,
          description: d.text,
          descriptionOk,
          descriptionNote: d.source ? (descriptionOk ? `Translated ${FIELD_LABELS[d.source]}` : `English ${FIELD_LABELS[d.source]}`) : 'None'
        };
      });
  };

  // ── The checks ──────────────────────────────────────────────────────────────
  $: duplicates = findDuplicates({ id: entityId, title: title.text, description: description.text }, siblings);
  $: checks = buildChecks({
    title,
    titlePx,
    description,
    duplicates,
    imageSource,
    imageUnreadable,
    imageSize,
    imageFailed,
    status,
    savedStatus,
    slug,
    savedSlug,
    override
  });

  const names = (rows: Sibling[]) => rows.slice(0, 3).map((row) => row.label).join(', ') + (rows.length > 3 ? ` and ${rows.length - 3} more` : '');

  const buildChecks = (s: {
    title: ReturnType<typeof resolveTourTitle>;
    titlePx: number | null;
    description: ReturnType<typeof resolveDescription>;
    duplicates: { titles: Sibling[]; descriptions: Sibling[] };
    imageSource: string | null;
    imageUnreadable: boolean;
    imageSize: { width: number; height: number } | null;
    imageFailed: boolean;
    status: string;
    savedStatus: string;
    slug: string;
    savedSlug: string;
    override: Record<string, unknown> | null;
  }): Check[] => {
    const list: Check[] = [];

    if (s.savedStatus === 'published' && s.savedSlug && s.slug.trim() && s.slug.trim() !== s.savedSlug) {
      list.push({
        id: 'address',
        verdict: 'warn',
        label: 'You are changing the address of a live tour',
        detail: `It is published at /tours/${s.savedSlug}. After saving, that address stops working for anyone who saved or shared it, and for search results. Add a redirect from /tours/${s.savedSlug} to /tours/${s.slug.trim()}.`,
        href: '/admin/redirects',
        hrefLabel: 'Open Redirects'
      });
    }

    if (s.override?.unknown) {
      list.push({ id: 'override', verdict: 'info', label: 'Could not check Page SEO for this address', detail: 'Admin → Page SEO can replace the title, description and indexing of any address.' });
    } else if (s.override) {
      const replaced = [
        s.override.title && 'title',
        s.override.meta_description && 'description',
        s.override.og_image_url && 'share image',
        s.override.canonical_url && 'canonical address'
      ].filter(Boolean);
      const robots = String(s.override.robots ?? '');
      if (/noindex|none/i.test(robots)) {
        list.push({
          id: 'override-robots',
          verdict: 'warn',
          label: 'Page SEO hides this tour from search engines',
          detail: `A Page SEO rule for ${livePath} sets "${robots}".`,
          href: '/admin/page-seo',
          hrefLabel: 'Open Page SEO'
        });
      }
      if (replaced.length) {
        list.push({
          id: 'override',
          verdict: 'warn',
          label: `Page SEO replaces this tour's ${replaced.join(', ')}`,
          detail: `A rule for ${livePath} in Page SEO wins over the fields on this tab, so edits here will not show for those parts.`,
          href: '/admin/page-seo',
          hrefLabel: 'Open Page SEO'
        });
      }
    }

    list.push(titleLengthCheck(s.title.text, s.titlePx));
    if (s.title.source !== 'seo_title') {
      list.push({
        id: 'title-source',
        verdict: 'info',
        label: s.title.source === 'meta_title' ? 'Using the title from the old SEO field' : 'Using the tour title',
        detail: 'Fill in the SEO title when people search with different words than the tour name, for example the number of days and the parks.'
      });
    }
    if (s.duplicates.titles.length) {
      list.push({ id: 'title-duplicate', verdict: 'warn', label: 'Another tour has the same title', detail: `Same as ${names(s.duplicates.titles)}. Search engines show one and hide the other.` });
    }

    list.push(descriptionLengthCheck(s.description));
    if (s.description.source && s.description.source !== 'meta_description') {
      list.push({
        id: 'description-source',
        verdict: 'info',
        label: `Using the ${FIELD_LABELS[s.description.source]}`,
        detail: 'A meta description written for the search result, with the trip, the place and the reason to choose it, usually gets more clicks.'
      });
    }
    if (s.duplicates.descriptions.length) {
      list.push({ id: 'description-duplicate', verdict: 'warn', label: 'Another tour has the same description', detail: `Same as ${names(s.duplicates.descriptions)}.` });
    }

    if (s.imageUnreadable) {
      list.push({
        id: 'image',
        verdict: 'warn',
        label: 'Link previews cannot show this image',
        detail: 'It is an AVIF file, which Facebook, WhatsApp and LinkedIn do not read, and no other size of it exists. Choose a JPEG or PNG.'
      });
    } else if (!s.imageSource) {
      list.push({ id: 'image', verdict: 'info', label: 'No image of its own: links show the site-wide share image', detail: 'Set a main image or a share image so links to this tour show the trip.' });
    } else if (s.imageFailed) {
      list.push({ id: 'image', verdict: 'warn', label: 'The share image does not load', detail: 'Check the address of the image, or choose it again from the Media Library.' });
    } else if (s.imageSize) {
      const { width, height } = s.imageSize;
      const ratio = width / height;
      if (width < SHARE_IMAGE_MIN_WIDTH) {
        list.push({ id: 'image', verdict: 'warn', label: 'The share image is small', detail: `${width}×${height}px. Below ${SHARE_IMAGE_MIN_WIDTH}px wide, previews show it as a small thumbnail. ${SHARE_IMAGE_IDEAL.width}×${SHARE_IMAGE_IDEAL.height}px is ideal.` });
      } else if (ratio < 1.6 || ratio > 2.2) {
        list.push({ id: 'image', verdict: 'info', label: 'Previews will crop the share image', detail: `${width}×${height}px. Previews are about twice as wide as they are tall (${SHARE_IMAGE_IDEAL.width}×${SHARE_IMAGE_IDEAL.height}px), so the top and bottom are cut off.` });
      } else {
        list.push({ id: 'image', verdict: 'good', label: 'Share image is a good size', detail: `${width}×${height}px${s.imageSource !== 'og_image_url' ? `, from the ${FIELD_LABELS[s.imageSource]}` : ''}.` });
      }
    }

    if (s.status === 'published') {
      list.push({ id: 'status', verdict: 'good', label: 'Published: listed in the sitemap and open to search engines' });
    } else {
      list.push({ id: 'status', verdict: 'info', label: s.status === 'archived' ? 'Archived: not on the website' : 'Draft: not on the website yet', detail: 'Search engines only see published tours.' });
    }

    const order: Record<string, number> = { warn: 0, info: 1, good: 2 };
    return list.sort((a, b) => order[a.verdict] - order[b.verdict]);
  };

  $: warnings = checks.filter((check) => check.verdict === 'warn').length;
  $: titleMeterMax = titlePx !== null ? TITLE_MAX_PX : TITLE_MAX_CHARS;
  $: titleMeterValue = titlePx !== null ? titlePx : title.text.length;
  $: titleOver = titleMeterValue > titleMeterMax;
  $: descriptionLength = description.fullLength;
</script>

<section class="rounded-[10px] border border-ink/10 bg-surface p-5 shadow-[0_18px_50px_rgba(57,61,50,0.06)]">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-forest/70">Search &amp; sharing</p>
      <p class="mt-1 max-w-2xl text-sm text-ink/60">
        What Google and link previews show for this tour. Empty fields fall back to the tour's own text, shown below exactly as the page will use it.
      </p>
    </div>
    <slot name="actions" />
  </div>

  <div class="mt-6 grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <!-- Fields -->
    <div class="grid min-w-0 grid-cols-1 content-start gap-6">
      <div class="grid gap-2">
        <AdminFormInput label="SEO title" name="seo_title" bind:value={seoTitle} placeholder={String(record.title ?? '') || 'The tour title is used'} />
        <div class="h-1 overflow-hidden rounded-full bg-ink/10" aria-hidden="true">
          <div class={`h-full rounded-full transition-all ${titleOver ? 'bg-clay' : 'bg-forest'}`} style={`width:${Math.min(100, (titleMeterValue / titleMeterMax) * 100)}%`}></div>
        </div>
        <p class="text-[12px] text-ink/55">
          <span class={titleOver ? 'text-clay' : ''}>{title.text.length} characters{#if titlePx !== null}, about {Math.round(titlePx)}px of {TITLE_MAX_PX}{/if}</span>
          · The brand name is added for you.
        </p>
      </div>

      <div class="grid gap-2">
        <AdminTextArea label="Meta description" name="meta_description" bind:value={metaDescription} rows={3} placeholder="Leave empty to use the short description" />
        <div class="h-1 overflow-hidden rounded-full bg-ink/10" aria-hidden="true">
          <div
            class={`h-full rounded-full transition-all ${descriptionLength > DESCRIPTION_MAX_CHARS ? 'bg-clay' : 'bg-forest'}`}
            style={`width:${Math.min(100, (descriptionLength / DESCRIPTION_MAX_CHARS) * 100)}%`}
          ></div>
        </div>
        <p class="text-[12px] text-ink/55">
          {#if description.source && description.source !== 'meta_description'}
            Empty, so the {FIELD_LABELS[description.source]} is used: {descriptionLength} characters.
          {:else}
            <span class={descriptionLength > DESCRIPTION_MAX_CHARS ? 'text-clay' : ''}>{descriptionLength} of {DESCRIPTION_MAX_CHARS} characters</span>
          {/if}
          · The page cuts anything past {DESCRIPTION_MAX_CHARS}.
        </p>
      </div>

      <div class="grid gap-2">
        <MediaPicker label="Share image (Open Graph)" media={mediaItems} bind:value={shareImage} aspect="aspect-[1.91/1]" />
        <p class="text-[12px] text-ink/55">
          {SHARE_IMAGE_IDEAL.width}×{SHARE_IMAGE_IDEAL.height}px JPEG or PNG works everywhere.
          {#if !shareImage && imageSource}Empty, so the {FIELD_LABELS[imageSource]} is used.{/if}
        </p>
      </div>
    </div>

    <!-- Previews -->
    <div class="grid min-w-0 grid-cols-1 content-start gap-6">
      <div>
        <p class="text-[13px] font-semibold text-ink/65">In Google</p>
        <div class="mt-2 rounded-[8px] border border-ink/10 bg-white p-4 font-[Arial,Helvetica,sans-serif]">
          <div class="flex items-center gap-2.5">
            <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-black/10 bg-[#f1f3f4] text-[11px] text-[#4d5156]">G</span>
            <div class="min-w-0 leading-tight">
              <p class="truncate text-[14px] text-[#202124]">Goldfinch Adventures</p>
              <p class="truncate text-[12px] text-[#4d5156]">https://{siteHost} › tours › {slug || '…'}</p>
            </div>
          </div>
          <p class="mt-2 max-w-[600px] overflow-hidden text-ellipsis whitespace-nowrap text-[20px] leading-[1.3] text-[#1a0dab]">{title.text}</p>
          <p class="mt-1 line-clamp-2 max-w-[600px] text-[14px] leading-[1.58] text-[#4d5156]">
            {description.text || 'Google writes its own snippet from the page when there is no description.'}
          </p>
        </div>
        <p class="mt-2 text-[12px] text-ink/45">A close approximation. Google sometimes rewrites titles and snippets to match the search.</p>
      </div>

      <div>
        <p class="text-[13px] font-semibold text-ink/65">When the link is shared</p>
        <div class="mt-2 max-w-[520px] overflow-hidden rounded-[8px] border border-ink/10 bg-white">
          <div class="aspect-[1.91/1] bg-sand/40">
            {#if cardImage}
              <img class="h-full w-full object-cover" src={cdnUrl(cardImage)} alt="" loading="lazy" />
            {/if}
          </div>
          <div class="border-t border-ink/10 bg-[#f0f2f5] px-3 py-2.5 font-[Helvetica,Arial,sans-serif]">
            <p class="text-[12px] uppercase text-[#65676b]">{siteHost}</p>
            <p class="mt-0.5 line-clamp-2 text-[16px] leading-snug text-[#050505]">{title.text}</p>
            <p class="mt-0.5 truncate text-[14px] text-[#65676b]">{description.text}</p>
          </div>
        </div>
        {#if !imageSource}
          <p class="mt-2 text-[12px] text-ink/45">No tour image is set, so the site-wide share image is shown.</p>
        {/if}
      </div>
    </div>
  </div>

  <!-- Checks -->
  <div class="mt-8 border-t border-ink/10 pt-6">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <p class="text-[13px] font-semibold text-ink/65">Checks</p>
      <p class="text-[12px] text-ink/50">{warnings ? `${warnings} to look at` : 'Nothing to fix'}</p>
    </div>
    <ul class="mt-3 grid gap-3">
      {#each checks as check (check.id)}
        <li class="flex gap-3">
          <span class={`mt-0.5 shrink-0 ${check.verdict === 'good' ? 'text-forest' : check.verdict === 'warn' ? 'text-clay' : 'text-ink/40'}`}>
            {#if check.verdict === 'good'}<CircleCheck size={17} />{:else if check.verdict === 'warn'}<TriangleAlert size={17} />{:else}<Info size={17} />{/if}
          </span>
          <div class="min-w-0 text-sm">
            <p class="text-ink/85">{check.label}</p>
            {#if check.detail}<p class="mt-0.5 text-[13px] leading-6 text-ink/55">{check.detail}</p>{/if}
            {#if check.href}
              <a class="mt-1 inline-flex items-center gap-1 text-[13px] text-forest underline decoration-forest/30 underline-offset-4 hover:text-heading" href={check.href} target="_blank" rel="noopener">
                {check.hrefLabel}<ExternalLink size={13} />
              </a>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  </div>

  <!-- Languages -->
  {#if languageRows.length}
    <div class="mt-8 border-t border-ink/10 pt-6">
      <p class="text-[13px] font-semibold text-ink/65">Other languages</p>
      <p class="mt-1 text-[12px] text-ink/50">
        What each language's page shows, from its published translation. A field that is not translated shows the English text. Edit them on the Translations tab.
      </p>
      <div class="mt-3 overflow-x-auto">
        <table class="w-full min-w-[640px] text-left text-[13px]">
          <thead class="text-[11px] uppercase tracking-[0.12em] text-ink/45">
            <tr>
              <th class="py-2 pr-4 font-normal">Language</th>
              <th class="py-2 pr-4 font-normal">Title in search</th>
              <th class="py-2 font-normal">Description in search</th>
            </tr>
          </thead>
          <tbody>
            {#each languageRows as row (row.code)}
              <tr class="border-t border-ink/10 align-top">
                <td class="py-2.5 pr-4 text-ink/80">
                  {row.name}
                  {#if !row.published}<span class="block text-[12px] text-ink/45">Translation not published</span>{/if}
                </td>
                <td class="py-2.5 pr-4">
                  <p class="text-ink/80">{row.title}</p>
                  <p class={`text-[12px] ${row.titleOk ? 'text-forest' : 'text-clay'}`}>{row.titleNote}</p>
                </td>
                <td class="py-2.5">
                  <p class="line-clamp-2 text-ink/70">{row.description || '—'}</p>
                  <p class={`text-[12px] ${row.descriptionOk ? 'text-forest' : 'text-clay'}`}>{row.descriptionNote}</p>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  {/if}

  {#if savedStatus === 'published' && savedSlug}
    <a
      class="mt-6 inline-flex items-center gap-1.5 text-[13px] text-forest underline decoration-forest/30 underline-offset-4 hover:text-heading"
      href={`/tours/${savedSlug}`}
      target="_blank"
      rel="noopener"
    >
      Open the live page<ExternalLink size={13} />
    </a>
  {/if}
</section>
