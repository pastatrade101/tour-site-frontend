<script lang="ts">
  import { onMount } from 'svelte';
  import { ArrowRight } from '@lucide/svelte';
  import { api } from '$lib/api/client';
  import ErrorState from '$lib/components/public/ErrorState.svelte';
  import LoadingState from '$lib/components/public/LoadingState.svelte';
  import ScoreBadge from '$lib/components/admin/seo/ScoreBadge.svelte';
  import SearchTrend from '$lib/components/admin/seo/SearchTrend.svelte';
  import { dayMonth, loadSuite, numbers, suite } from '$lib/components/admin/seo/suite';
  import { SEO_SPECS } from '$lib/seoContent';
  import { BAND_LABELS, topFixes, type Band } from '$lib/seoScore';
  import type { LinkReport, SearchConnection, SearchReport, SeoAudit, SeoOverview } from '$lib/seoTypes';

  let overview: SeoOverview | null = null;
  let links: LinkReport | null = null;
  let audit: SeoAudit | null = null;
  let connection: SearchConnection | null = null;
  let report: SearchReport | null = null;
  // Each figure loads on its own: one slow source must not hold up the rest.
  let failed: Record<string, boolean> = {};
  async function load<T>(source: string, request: Promise<{ data: T }>, set: (value: T) => void) {
    try { set((await request).data); } catch { failed = { ...failed, [source]: true }; }
  }
  onMount(() => {
    void loadSuite();
    void load('overview', api.seo.overview(30), (value) => (overview = value));
    void load('links', api.seo.links(), (value) => (links = value));
    void load('audit', api.seo.audits('site'), (value) => (audit = value.items[0] ?? null));
    void load('search', api.seo.searchConnection(), (value) => {
      connection = value;
      if (value.state === 'connected') void load('search', api.seo.searchReport(30), (data) => (report = data));
    });
  });

  $: live = $suite.entries.filter((entry) => entry.page.live);
  const bands: Band[] = ['good', 'fair', 'poor', 'none'];
  const fill: Record<Band, string> = { good: 'bg-emerald-600', fair: 'bg-goldfinch-gold', poor: 'bg-clay', none: 'bg-ink/15' };
  $: counts = Object.fromEntries(bands.map((band) => [band, live.filter((entry) => entry.result.band === band).length])) as Record<Band, number>;
  $: scored = live.filter((entry) => entry.result.score !== null);
  $: average = scored.length ? Math.round(scored.reduce((sum, entry) => sum + (entry.result.score ?? 0), 0) / scored.length) : null;
  $: fixFirst = [...scored].filter((entry) => entry.result.band !== 'good').sort((a, b) => (a.result.score ?? 0) - (b.result.score ?? 0)).slice(0, 8);
  $: checkedLinks = links?.links.some((link) => link.checked_at) ?? false;
  $: broken = links?.links.filter((link) => link.result === 'broken' && !link.is_ignored).length ?? 0;
  const change = (now: number, before: number) => (before ? `${now >= before ? '+' : ''}${Math.round(((now - before) / before) * 100)}%` : '');
  const card = 'rounded-[10px] border border-ink/10 bg-surface p-5 shadow-card';
</script>

<svelte:head><title>SEO overview</title></svelte:head>

{#if $suite.status === 'error'}
  <ErrorState message={$suite.error} />
{:else if $suite.status !== 'ready'}
  <LoadingState message="Reading every page…" />
{:else}
  <section class={`${card} grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-center`}>
    <div>
      <p class="text-sm text-ink/60">Average score</p>
      <p class="mt-1 text-[52px] leading-none tabular-nums text-heading">{average ?? '–'}</p>
      <p class="mt-2 text-[13px] text-ink/55">{scored.length} of {live.length} live pages have a focus keyword</p>
    </div>
    <div>
      <div class="flex h-4 overflow-hidden rounded-full bg-ink/[0.06]" role="img" aria-label={bands.map((band) => `${BAND_LABELS[band]}: ${counts[band]}`).join(', ')}>
        {#each bands as band (band)}{#if counts[band]}<span class={`${fill[band]} border-r-2 border-surface last:border-r-0`} style={`width:${(counts[band] / Math.max(1, live.length)) * 100}%`}></span>{/if}{/each}
      </div>
      <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {#each bands as band (band)}
          <a href={`/admin/seo/content?band=${band}`} class="group">
            <p class="flex items-center gap-2 text-[13px] text-ink/60 group-hover:text-heading"><span class={`h-2.5 w-2.5 rounded-full ${fill[band]}`}></span>{BAND_LABELS[band]}</p>
            <p class="mt-1 text-2xl tabular-nums text-heading">{counts[band]}</p>
          </a>
        {/each}
      </div>
    </div>
  </section>

  <section class="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-ink/10 bg-ink/10 shadow-card lg:grid-cols-4">
    <a href="/admin/seo/analyzer" class="bg-surface p-5 hover:bg-canvas/60">
      <p class="text-[13px] text-ink/60">Website check</p>
      <p class="mt-1.5 text-2xl tabular-nums text-heading">{audit?.score ?? '–'}</p>
      <p class="mt-1 text-[12px] text-ink/50">{audit ? dayMonth(audit.created_at) : failed.audit ? 'Not available' : 'Not run yet'}</p>
    </a>
    <a href="/admin/seo/links" class="bg-surface p-5 hover:bg-canvas/60">
      <p class="text-[13px] text-ink/60">Broken links</p>
      <p class={`mt-1.5 text-2xl tabular-nums ${broken ? 'text-clay' : 'text-heading'}`}>{checkedLinks ? broken : '–'}</p>
      <p class="mt-1 text-[12px] text-ink/50">{links ? (checkedLinks ? `of ${numbers(links.links.length)} links` : 'Not checked yet') : failed.links ? 'Not available' : 'Loading…'}</p>
    </a>
    <a href="/admin/error-logs" class="bg-surface p-5 hover:bg-canvas/60">
      <p class="text-[13px] text-ink/60">Missing pages (404)</p>
      <p class="mt-1.5 text-2xl tabular-nums text-heading">{overview?.errors.available ? numbers(overview.errors.total) : '–'}</p>
      <p class="mt-1 text-[12px] text-ink/50">{overview?.errors.hidden ? `${numbers(overview.errors.hidden)} scanner hits left out` : 'Asked for by visitors'}</p>
    </a>
    <a href="/admin/redirects" class="bg-surface p-5 hover:bg-canvas/60">
      <p class="text-[13px] text-ink/60">Active redirects</p>
      <p class="mt-1.5 text-2xl tabular-nums text-heading">{numbers(overview?.redirects)}</p>
      <p class="mt-1 text-[12px] text-ink/50">Old address to new</p>
    </a>
  </section>

  <div class="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
    <section class={card}>
      <div class="flex items-baseline justify-between gap-3"><h2 class="text-base text-heading">Google Search, last 30 days</h2><a class="text-[13px] text-forest hover:underline" href="/admin/seo/search">Open</a></div>
      {#if report}
        <div class="mt-4 flex flex-wrap gap-x-10 gap-y-4">
          <div><p class="text-[13px] text-ink/60">Visits</p><p class="text-2xl tabular-nums text-heading">{numbers(report.totals.clicks)} <span class="text-[13px] text-ink/50">{change(report.totals.clicks, report.totalsBefore.clicks)}</span></p></div>
          <div><p class="text-[13px] text-ink/60">Times shown</p><p class="text-2xl tabular-nums text-heading">{numbers(report.totals.impressions)} <span class="text-[13px] text-ink/50">{change(report.totals.impressions, report.totalsBefore.impressions)}</span></p></div>
          <div><p class="text-[13px] text-ink/60">Average position</p><p class="text-2xl tabular-nums text-heading">{numbers(report.totals.position, 1)}</p></div>
        </div>
        <div class="mt-4"><SearchTrend rows={report.byDay} height={210} /></div>
      {:else if connection && connection.state !== 'connected'}
        <p class="mt-4 max-w-xl text-sm leading-6 text-ink/60">Not connected yet. Once connected, this shows real visits, keywords and positions from Google, up to 16 months back.</p>
        <a class="mt-4 inline-flex h-10 items-center gap-2 rounded-md bg-forest px-4 text-sm text-white hover:bg-deep-green" href="/admin/seo/search">Connect Search Console <ArrowRight size={15} /></a>
      {:else if failed.search}<p class="mt-4 text-sm text-ink/55">Google’s figures could not be loaded.</p>
      {:else}<p class="mt-4 text-sm text-ink/55">Loading…</p>{/if}
    </section>

    <section class={card}>
      <h2 class="text-base text-heading">Visits from AI assistants</h2>
      {#if overview?.assistants.available}
        <p class="mt-3 text-[34px] leading-none tabular-nums text-heading">{numbers(overview.assistants.total)}</p>
        <p class="mt-1.5 text-[13px] text-ink/55">Last 30 days, at least. Some assistants hide where a visitor came from.</p>
        {#if overview.assistants.assistants.length}
          <ul class="mt-4 grid gap-2.5">
            {#each overview.assistants.assistants as item (item.label)}
              <li class="text-[13px]"><span class="flex justify-between"><span class="text-ink/75">{item.label}</span><span class="tabular-nums text-ink/75">{item.value}</span></span><span class="mt-1 block h-1.5 rounded-full bg-ink/[0.06]"><span class="block h-full rounded-full bg-forest" style={`width:${(item.value / overview.assistants.assistants[0].value) * 100}%`}></span></span></li>
            {/each}
          </ul>
        {/if}
      {:else}<p class="mt-3 text-sm text-ink/55">{failed.overview ? 'Not available.' : 'Loading…'}</p>{/if}
    </section>
  </div>

  <section class={card}>
    <div class="flex items-baseline justify-between gap-3"><h2 class="text-base text-heading">Improve these first</h2><a class="text-[13px] text-forest hover:underline" href="/admin/seo/content">All pages</a></div>
    {#if fixFirst.length}
      <ul class="mt-3 divide-y divide-ink/[0.08]">
        {#each fixFirst as entry (entry.key)}
          <li><a class="group flex items-center gap-4 py-3" href={entry.page.editHref}>
            <ScoreBadge score={entry.result.score} />
            <span class="min-w-0 flex-1"><span class="block truncate text-sm text-ink group-hover:text-forest">{entry.page.name}</span><span class="block truncate text-[12px] text-ink/50">{SEO_SPECS[entry.page.type].one} · {topFixes(entry.result, 2).map((check) => check.label).join(' · ')}</span></span>
            <ArrowRight size={16} class="shrink-0 text-ink/30 group-hover:text-forest" />
          </a></li>
        {/each}
      </ul>
    {:else}
      <p class="mt-3 text-sm text-ink/60">{scored.length ? 'Every page with a keyword scores 80 or more.' : 'Start by giving your most important pages a focus keyword.'}</p>
      {#if !scored.length}<a class="mt-4 inline-flex h-10 items-center gap-2 rounded-md bg-forest px-4 text-sm text-white hover:bg-deep-green" href="/admin/seo/content?band=none">Choose keywords <ArrowRight size={15} /></a>{/if}
    {/if}
  </section>
{/if}
