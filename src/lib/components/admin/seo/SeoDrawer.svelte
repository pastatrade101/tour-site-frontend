<script lang="ts">
  /**
   * The score panel every content editor shares: a button showing the live
   * score, and a side panel with General, Advanced, Schema and Social tabs.
   *
   * It scores the unsaved form, so the number moves while someone types. Title,
   * description and share image are bound to the editor's own fields and saved
   * with the page; focus keywords save by themselves (seo_focus table).
   */
  import { createEventDispatcher, onDestroy, onMount } from 'svelte';
  import { fly } from 'svelte/transition';
  import { ChevronDown, CircleCheck, CircleX, ExternalLink, Info, Pencil, Settings2, Share2, Braces, Gauge, TrendingUp, TriangleAlert, X } from '@lucide/svelte';
  import { api, ApiRequestError } from '$lib/api/client';
  import { cdnUrl } from '$lib/img';
  import { SEO_SPECS, keywordConflicts, scoreSeoPage, seoPageOf, type SeoPage, type SeoType } from '$lib/seoContent';
  import { BAND_LABELS, GROUPS, linksOf, normaliseText, type ScoreCheck, type ScoreResult } from '$lib/seoScore';
  import { templatesFor } from '$lib/seoTemplates';
  import type { FocusItem, PublicSeo } from '$lib/seoTypes';
  import MediaPicker from '../MediaPicker.svelte';
  import KeywordChips from './KeywordChips.svelte';
  import ScoreBadge from './ScoreBadge.svelte';
  import SnippetEditor from './SnippetEditor.svelte';
  import SnippetPreview from './SnippetPreview.svelte';
  import { portal, titleWidth } from './portal';

  export let type: SeoType;
  /** null until the page is saved for the first time. */
  export let entityId: string | null = null;
  /** The page as it stands in the form, with the column names of its table. */
  export let record: Record<string, unknown> = {};
  /** The page as last saved: what is on the website now. */
  export let saved: Record<string, unknown> | null = null;
  export let title = '';
  export let description = '';
  export let shareImage: string | undefined = undefined;
  export let siteHost = 'goldfinch-adventures.com';

  const dispatch = createEventDispatcher<{ toast: { message: string; type: 'success' | 'error' } }>();
  const spec = SEO_SPECS[type];
  const uid = Math.random().toString(36).slice(2, 8);

  let open = false;
  let tab: 'general' | 'advanced' | 'schema' | 'social' = 'general';
  let editingSnippet = false;

  // ── Score ──────────────────────────────────────────────────────────────────
  $: current = {
    ...record,
    [spec.titleField]: title,
    meta_description: description,
    ...(spec.imageField && shareImage !== undefined ? { [spec.imageField]: shareImage } : {})
  } as Record<string, unknown>;
  let page: SeoPage = seoPageOf(type, {});
  let result: ScoreResult | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let mounted = false;
  const compute = () => {
    page = seoPageOf(type, current);
    const conflicts = keywords.length ? keywordConflicts({ type, id: entityId ?? '', keyword: keywords[0] }, focusItems) : [];
    result = scoreSeoPage(page, keywords, { siteHost, titlePx: titleWidth(page.title), currentYear: new Date().getFullYear(), keywordAlsoOn: conflicts });
  };
  // Long articles are re-read on every pause in typing, not on every key.
  $: if (mounted) { void current; void keywords; void focusItems; clearTimeout(timer); timer = setTimeout(compute, result ? 250 : 0); }

  $: score = result?.score ?? null;
  $: groups = result ? GROUPS.map((group) => {
    const checks = result!.checks.filter((check) => check.group === group.id);
    const open = checks.filter((check) => check.status === 'bad' || check.status === 'partial').length;
    return { ...group, checks: [...checks].sort((a, b) => ORDER[a.status] - ORDER[b.status]), open };
  }).filter((group) => group.checks.length) : [];
  const ORDER: Record<ScoreCheck['status'], number> = { bad: 0, partial: 1, info: 2, good: 3 };
  let folded: Record<string, boolean> = {};

  // ── Focus keywords ──────────────────────────────────────────────────────────
  let keywords: string[] = [];
  let pillar = false;
  let focusItems: FocusItem[] = [];
  let focusReady = true;
  let focusLoaded = false;
  let saveState: 'idle' | 'saving' | 'saved' | 'error' = 'idle';
  let saveMessage = '';
  let saveTimer: ReturnType<typeof setTimeout> | undefined;

  const loadFocus = async () => {
    try {
      const { data } = await api.seo.focus();
      focusReady = data.ready;
      focusItems = data.items;
      const mine = data.items.find((item) => item.type === type && item.id === entityId);
      // Someone may already be typing while this loads.
      if (mine && !keywords.length) { keywords = mine.keywords; pillar = mine.is_pillar; }
      focusLoaded = true;
    } catch (cause) {
      saveState = 'error';
      saveMessage = cause instanceof ApiRequestError && cause.status === 404 ? 'The server does not have the SEO suite yet.' : 'Focus keywords could not be loaded.';
    }
  };
  const persist = async (id: string) => {
    saveState = 'saving';
    try {
      await api.seo.saveFocus(type, id, { keywords, is_pillar: pillar });
      saveState = 'saved';
    } catch (cause) {
      saveState = 'error';
      saveMessage = cause instanceof Error ? cause.message : 'The keywords could not be saved.';
    }
  };
  const focusChanged = () => {
    if (!entityId || !focusReady || !focusLoaded) return;
    clearTimeout(saveTimer);
    saveState = 'saving';
    saveTimer = setTimeout(() => { saveTimer = undefined; if (entityId) void persist(entityId); }, 600);
  };
  /** For new pages: the editor calls this with the id it got from saving. */
  export const saveFor = async (id: string) => { if (keywords.length || pillar) await persist(id); };

  // ── Links worth adding ──────────────────────────────────────────────────────
  // Pillar pages first, then pages whose main keyword this text already uses.
  $: suggestions = open && result ? suggest(focusItems, page) : [];
  const suggest = (items: FocusItem[], here: SeoPage) => {
    const text = ` ${normaliseText(here.html.replace(/<[^>]+>/g, ' '))} `;
    const linked = new Set(linksOf(here.html).map((link) => { try { return new URL(link.href, `https://${siteHost}`).pathname.replace(/\/$/, ''); } catch { return ''; } }));
    return items
      .filter((item) => item.live && !(item.type === type && item.id === entityId) && !linked.has(item.path))
      .map((item) => ({ ...item, phrase: item.keywords.find((keyword) => text.includes(` ${normaliseText(keyword)} `)) ?? '' }))
      .filter((item) => item.is_pillar || item.phrase)
      .sort((a, b) => Number(Boolean(b.phrase)) - Number(Boolean(a.phrase)) || Number(b.is_pillar) - Number(a.is_pillar))
      .slice(0, 6);
  };
  let copied = '';
  const copyLink = async (path: string) => {
    try { await navigator.clipboard.writeText(path); copied = path; setTimeout(() => { if (copied === path) copied = ''; }, 1800); } catch { dispatch('toast', { message: `Copy this address: ${path}`, type: 'success' }); }
  };

  // ── What is live, and the rule for this address ─────────────────────────────
  $: savedPage = saved ? seoPageOf(type, saved) : null;
  $: livePath = savedPage?.live ? savedPage.path : '';
  let rule: { id: string | null; noindex: boolean; nofollow: boolean; canonical: string; rest: string } | null = null;
  let ruleFor = '';
  let ruleError = '';
  let ruleSaving = false;
  $: if (open && tab === 'advanced' && livePath && ruleFor !== livePath) void loadRule(livePath);
  const loadRule = async (path: string) => {
    ruleFor = path; rule = null; ruleError = '';
    try {
      const { data } = await api.pageSeo.list({ search: path, limit: 100 });
      const found = (data.items as unknown as Array<Record<string, unknown>>).find((item) => item.path === path);
      const robots = String(found?.robots ?? 'index,follow').toLowerCase().split(',').map((part) => part.trim());
      rule = {
        id: found ? String(found.id) : null,
        noindex: robots.includes('noindex') || robots.includes('none'),
        nofollow: robots.includes('nofollow') || robots.includes('none'),
        canonical: String(found?.canonical_url ?? ''),
        // Keep rarer directives, such as max-snippet, exactly as they were.
        rest: robots.filter((part) => part && !['index', 'noindex', 'follow', 'nofollow', 'none', 'all'].includes(part)).join(',')
      };
    } catch (cause) {
      ruleError = cause instanceof ApiRequestError && cause.status === 403 ? 'Your role cannot change these settings.' : 'These settings could not be loaded.';
    }
  };
  const saveRule = async () => {
    if (!rule || !livePath) return;
    const canonical = rule.canonical.trim();
    if (canonical && !/^https:\/\/[^\s]+$/i.test(canonical)) { ruleError = 'Write the full address, starting with https://'; return; }
    ruleSaving = true; ruleError = '';
    try {
      const robots = [rule.noindex ? 'noindex' : 'index', rule.nofollow ? 'nofollow' : 'follow', rule.rest].filter(Boolean).join(',');
      if (rule.id) await api.pageSeo.update(rule.id, { robots, canonical_url: canonical || null });
      else {
        const created = await api.pageSeo.create({ path: livePath, robots, canonical_url: canonical || null });
        rule.id = String((created.data as { id?: string } | null)?.id ?? '') || null;
      }
      dispatch('toast', { message: 'Search engine settings saved. They are live now.', type: 'success' });
    } catch (cause) {
      ruleError = cause instanceof Error ? cause.message : 'These settings could not be saved.';
    } finally {
      ruleSaving = false;
    }
  };

  // ── Schema ──────────────────────────────────────────────────────────────────
  let suite: PublicSeo | null = null;
  $: if (open && tab === 'schema' && !suite) api.seo.public().then(({ data }) => (suite = data)).catch(() => {});
  $: extraSchema = suite ? templatesFor(suite.schema_templates, { type, path: page.path }) : [];
  const typeName = (data: Record<string, unknown>) => [data['@type']].flat().join(', ');

  // ── Panel ───────────────────────────────────────────────────────────────────
  onMount(() => { mounted = true; void loadFocus(); });
  const shift = (on: boolean) => { if (typeof document !== 'undefined') document.body.classList.toggle('seo-panel-open', on); };
  $: if (mounted) shift(open);
  onDestroy(() => {
    shift(false);
    clearTimeout(timer);
    // Keywords typed just before leaving still count.
    if (saveTimer && entityId) { clearTimeout(saveTimer); void persist(entityId); }
  });
  const tabs = [['general', Settings2, 'General'], ['advanced', Gauge, 'Advanced'], ['schema', Braces, 'Schema'], ['social', Share2, 'Social']] as const;
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !editingSnippet) { event.stopPropagation(); open = false; }
    if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT') event.preventDefault();
  };
  $: image = page.shareImage;
  const ring = 2 * Math.PI * 26;
  const colour = { good: 'text-emerald-600', fair: 'text-goldfinch-gold', poor: 'text-clay', none: 'text-ink/30' };
</script>

<button
  type="button"
  class="inline-flex h-10 shrink-0 items-center gap-2 rounded-md border border-ink/15 bg-surface pl-3 pr-1.5 text-sm text-ink shadow-sm transition hover:border-forest/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/25"
  aria-expanded={open}
  aria-controls={`seo-panel-${uid}`}
  on:click={() => (open = !open)}
>
  <span>SEO score</span>
  <ScoreBadge {score} />
</button>

{#if open}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <aside
    use:portal
    id={`seo-panel-${uid}`}
    data-seo-layer
    class="fixed inset-y-0 right-0 z-[200] flex w-full flex-col border-l border-ink/10 bg-surface font-admin text-ink shadow-[-18px_0_50px_rgba(24,33,31,0.12)] sm:w-[420px]"
    aria-label="SEO"
    transition:fly={{ x: 420, duration: 180, opacity: 1 }}
    on:keydown={onKey}
  >
    <header class="flex items-center gap-4 border-b border-ink/10 px-5 py-4">
      <div class="relative h-[60px] w-[60px] shrink-0">
        <svg viewBox="0 0 60 60" class="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="30" cy="30" r="26" fill="none" stroke="currentColor" stroke-width="5" class="text-ink/10" />
          {#if score !== null}<circle cx="30" cy="30" r="26" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-dasharray={ring} stroke-dashoffset={ring * (1 - score / 100)} class={`transition-all duration-500 ${colour[result?.band ?? 'none']}`} />{/if}
        </svg>
        <span class="absolute inset-0 grid place-items-center text-[19px] tabular-nums text-heading">{score ?? '–'}</span>
      </div>
      <div class="min-w-0 flex-1" aria-live="polite">
        <p class="text-base text-heading">{score === null ? 'No focus keyword yet' : `${BAND_LABELS[result?.band ?? 'none']}, ${score} out of 100`}</p>
        {#if result}<p class="mt-0.5 text-[13px] text-ink/55">{result.stats.words.toLocaleString('en')} words · {result.stats.internalLinks} {result.stats.internalLinks === 1 ? 'link' : 'links'} to our pages</p>{/if}
      </div>
      <button type="button" class="grid h-9 w-9 shrink-0 place-items-center self-start rounded-md text-ink/55 hover:bg-ink/[0.05]" aria-label="Close SEO panel" on:click={() => (open = false)}><X size={18} /></button>
    </header>

    <div class="flex border-b border-ink/10 px-2" role="tablist" aria-label="SEO sections">
      {#each tabs as [key, icon, label] (key)}
        <button type="button" role="tab" id={`seo-tab-${key}-${uid}`} aria-selected={tab === key} class={`relative flex flex-1 items-center justify-center gap-1.5 py-3 text-[13px] transition ${tab === key ? 'text-heading' : 'text-ink/55 hover:text-ink'}`} on:click={() => (tab = key)}>
          <svelte:component this={icon} size={14} />{label}
          {#if tab === key}<span class="absolute inset-x-3 bottom-0 h-0.5 bg-goldfinch-gold"></span>{/if}
        </button>
      {/each}
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto" role="tabpanel" aria-labelledby={`seo-tab-${tab}-${uid}`}>
      {#if tab === 'general'}
        <section class="border-b border-ink/10 p-5">
          <SnippetPreview title={page.title} description={page.description} path={page.path} {siteHost} keyword={keywords[0] ?? ''} />
          <button type="button" class="mt-3 inline-flex h-9 items-center gap-2 rounded-md border border-ink/15 px-3 text-[13px] text-ink hover:border-forest/40" on:click={() => (editingSnippet = true)}><Pencil size={14} /> Edit snippet</button>
        </section>

        <section class="border-b border-ink/10 p-5">
          <div class="mb-2 flex items-baseline justify-between gap-3">
            <label class="text-[13px] text-ink/65" for={`focus-${uid}`}>Focus keywords</label>
            {#if keywords.length}
              <a class="inline-flex items-center gap-1 text-[12px] text-forest hover:underline" href={`https://trends.google.com/trends/explore?q=${encodeURIComponent(keywords.slice(0, 5).join(','))}`} target="_blank" rel="noopener noreferrer"><TrendingUp size={13} /> Google Trends</a>
            {/if}
          </div>
          <KeywordChips id={`focus-${uid}`} bind:keywords on:change={focusChanged} placeholder="e.g. 4 day Serengeti safari" />
          <label class="mt-3 flex cursor-pointer items-start gap-2.5 text-[13px] text-ink/80">
            <input type="checkbox" class="mt-0.5 h-4 w-4 accent-forest" bind:checked={pillar} on:change={focusChanged} />
            <span>Pillar page <span class="block text-ink/50">A main page others should link to.</span></span>
          </label>
          <p class={`mt-3 text-[12px] ${saveState === 'error' || !focusReady ? 'text-clay' : 'text-ink/50'}`} role="status">
            {#if !focusReady}Keywords cannot be saved until the SEO database file has been run. The score still works.
            {:else if saveState === 'error'}{saveMessage}
            {:else if !entityId}Saved together with the new page.
            {:else if saveState === 'saving'}Saving…
            {:else if saveState === 'saved'}Keywords saved
            {:else}Keywords save by themselves.{/if}
          </p>
          {#if result && result.keywordUse.length > 1}
            <table class="mt-3 w-full text-left text-[12px]">
              <thead class="text-ink/45"><tr><th class="py-1 font-normal">Keyword</th><th class="py-1 text-right font-normal">Uses</th><th class="py-1 text-right font-normal">Title</th><th class="py-1 text-right font-normal">Heading</th></tr></thead>
              <tbody>{#each result.keywordUse as use}<tr class="border-t border-ink/[0.07]"><td class="py-1.5 pr-2 text-ink/80 [overflow-wrap:anywhere]">{use.keyword}</td><td class="text-right tabular-nums">{use.uses}</td><td class="text-right">{use.inTitle ? 'Yes' : 'No'}</td><td class="text-right">{use.inHeading ? 'Yes' : 'No'}</td></tr>{/each}</tbody>
            </table>
          {/if}
        </section>

        {#each groups as group (group.id)}
          <section class="border-b border-ink/10">
            <button type="button" class="flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-ink/[0.02]" aria-expanded={!folded[group.id]} on:click={() => (folded = { ...folded, [group.id]: !folded[group.id] })}>
              <span class="flex-1 text-[14px] text-heading">{group.label}</span>
              <span class={`rounded-md px-2 py-0.5 text-[12px] ${group.open ? 'bg-clay/[0.12] text-clay' : 'bg-emerald-600/[0.12] text-emerald-700 dark:text-emerald-400'}`}>{group.open ? `${group.open} to fix` : 'All good'}</span>
              <ChevronDown size={16} class={`text-ink/40 transition-transform ${folded[group.id] ? '' : 'rotate-180'}`} />
            </button>
            {#if !folded[group.id]}
              <ul class="grid gap-3 px-5 pb-5">
                {#each group.checks as check (check.id)}
                  <li class="flex gap-2.5 text-[13px] leading-5">
                    <span class={`mt-px shrink-0 ${check.status === 'good' ? 'text-emerald-700 dark:text-emerald-400' : check.status === 'info' ? 'text-ink/35' : 'text-clay'}`}>
                      {#if check.status === 'good'}<CircleCheck size={16} aria-label="Good" />{:else if check.status === 'bad'}<CircleX size={16} aria-label="To fix" />{:else if check.status === 'partial'}<TriangleAlert size={16} aria-label="Could be better" />{:else}<Info size={16} aria-label="Note" />{/if}
                    </span>
                    <div class="min-w-0 [overflow-wrap:anywhere]"><p class="text-ink/85">{check.label}</p>{#if check.status !== 'good' && check.help}<p class="mt-0.5 text-ink/55">{check.help}</p>{/if}</div>
                  </li>
                {/each}
              </ul>
            {/if}
          </section>
        {/each}

        {#if suggestions.length}
          <section class="p-5">
            <p class="text-[14px] text-heading">Links worth adding</p>
            <ul class="mt-3 grid gap-3">
              {#each suggestions as item (item.type + item.id)}
                <li class="flex items-start gap-3 text-[13px]">
                  <div class="min-w-0 flex-1"><p class="text-ink/85">{item.label}</p><p class="text-ink/50 [overflow-wrap:anywhere]">{item.phrase ? `Your text already says “${item.phrase}”` : 'Pillar page'}</p></div>
                  <button type="button" class="h-8 shrink-0 rounded-md border border-ink/15 px-2.5 text-[12px] hover:border-forest/40" on:click={() => copyLink(item.path)}>{copied === item.path ? 'Copied' : 'Copy link'}</button>
                </li>
              {/each}
            </ul>
          </section>
        {/if}

      {:else if tab === 'advanced'}
        <section class="grid gap-5 p-5">
          {#if !livePath}
            <p class="text-sm leading-6 text-ink/60">These settings belong to the page's address, so they open once the page is published.</p>
          {:else if ruleError && !rule}
            <p class="text-sm text-clay">{ruleError}</p>
          {:else if !rule}
            <p class="text-sm text-ink/55">Loading…</p>
          {:else}
            {#if !page.indexable}<p class="text-[13px] leading-5 text-clay">This page is also set to stay out of search engines in its own form.</p>{/if}
            <label class="flex cursor-pointer items-start gap-3 text-sm"><input type="checkbox" class="mt-0.5 h-4 w-4 accent-forest" checked={!rule.noindex} on:change={(event) => { if (rule) rule.noindex = !event.currentTarget.checked; }} /><span>Show this page in search engines<span class="block text-[13px] text-ink/50">Untick to hide it from Google and take it out of the results.</span></span></label>
            <label class="flex cursor-pointer items-start gap-3 text-sm"><input type="checkbox" class="mt-0.5 h-4 w-4 accent-forest" checked={!rule.nofollow} on:change={(event) => { if (rule) rule.nofollow = !event.currentTarget.checked; }} /><span>Follow the links on this page<span class="block text-[13px] text-ink/50">Leave this on for every normal page.</span></span></label>
            <label class="grid gap-1.5 text-[13px] text-ink/65">Main address (canonical)
              <input class="h-10 rounded-md border border-ink/15 bg-surface px-3 text-sm text-ink outline-none focus:border-forest focus:ring-2 focus:ring-forest/15" bind:value={rule.canonical} placeholder={`https://${siteHost}${livePath}`} />
              <span class="text-[12px] text-ink/50">Only fill this in when another page has the same content and should be shown instead.</span>
            </label>
            {#if ruleError}<p class="text-[13px] text-clay" role="alert">{ruleError}</p>{/if}
            <div class="flex flex-wrap items-center gap-3">
              <button type="button" class="h-10 rounded-md bg-forest px-4 text-sm text-white hover:bg-deep-green disabled:opacity-55" disabled={ruleSaving} on:click={saveRule}>{ruleSaving ? 'Saving…' : 'Save and apply'}</button>
              <span class="text-[12px] text-ink/50">Changes the live page at once.</span>
            </div>
          {/if}
        </section>

      {:else if tab === 'schema'}
        <section class="grid gap-5 p-5 text-sm">
          <div>
            <p class="text-heading">Added by the website</p>
            <ul class="mt-2 grid gap-2">{#each spec.schema as item}<li class="flex items-center gap-2.5 text-ink/80"><CircleCheck size={16} class="text-emerald-700 dark:text-emerald-400" />{item}</li>{/each}</ul>
          </div>
          <div>
            <p class="text-heading">Added by your templates</p>
            {#if extraSchema.length}
              <ul class="mt-2 grid gap-2">{#each extraSchema as item}<li class="flex items-center gap-2.5 text-ink/80"><Braces size={16} class="text-ink/45" />{typeName(item.data)}</li>{/each}</ul>
            {:else}<p class="mt-1 text-ink/55">None for this page.</p>{/if}
            <a class="mt-3 inline-flex items-center gap-1.5 text-[13px] text-forest hover:underline" href="/admin/seo/schema" target="_blank">Open schema templates <ExternalLink size={13} /></a>
          </div>
          {#if livePath}
            <a class="inline-flex h-10 w-fit items-center gap-2 rounded-md border border-ink/15 px-4 hover:border-forest/40" href={`https://search.google.com/test/rich-results?url=${encodeURIComponent(`https://${siteHost}${livePath}`)}`} target="_blank" rel="noopener noreferrer">Test the live page in Google <ExternalLink size={14} /></a>
          {/if}
        </section>

      {:else}
        <section class="grid gap-5 p-5">
          <div class="overflow-hidden rounded-[8px] border border-black/10 bg-white">
            <div class="aspect-[1.91/1] bg-[#e9e7df]">{#if image}<img class="h-full w-full object-cover" src={cdnUrl(image)} alt="" loading="lazy" />{/if}</div>
            <div class="border-t border-black/10 bg-[#f0f2f5] px-3 py-2.5 font-[Helvetica,Arial,sans-serif]">
              <p class="text-[12px] uppercase text-[#65676b]">{siteHost}</p>
              <p class="mt-0.5 line-clamp-2 text-[16px] leading-snug text-[#050505]">{page.title}</p>
              <p class="mt-0.5 truncate text-[14px] text-[#65676b]">{page.description}</p>
            </div>
          </div>
          {#if spec.imageField && shareImage !== undefined}
            <MediaPicker label="Share image" bind:value={shareImage} aspect="aspect-[1.91/1]" />
            <p class="text-[12px] leading-5 text-ink/50">1200×630 pixels, JPEG or PNG. Left empty, the page's main photo is used. It is saved with the page.</p>
          {:else}
            <p class="text-[13px] leading-5 text-ink/55">{image ? 'The page’s main photo is used when its link is shared.' : 'This page has no photo, so the website’s general share image is used.'}</p>
          {/if}
        </section>
      {/if}
    </div>
  </aside>
{/if}

{#if editingSnippet}
  <SnippetEditor bind:title bind:description shownTitle={page.title} shownDescription={page.description} path={page.path} {siteHost} keyword={keywords[0] ?? ''} on:close={() => (editingSnippet = false)} />
{/if}

<style>
  /* On wide screens the editor moves over, so both can be used at once. */
  @media (min-width: 1280px) {
    :global(body.seo-panel-open .admin-shell) {
      padding-right: 420px;
    }
    :global(body.seo-panel-open .admin-shell .fixed.inset-0),
    :global(body.seo-panel-open .admin-shell .package-workspace) {
      right: 420px;
      width: auto;
    }
  }
</style>
