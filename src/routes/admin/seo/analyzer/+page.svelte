<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { Monitor, RefreshCw, Smartphone } from '@lucide/svelte';
  import { api } from '$lib/api/client';
  import AuditTests from '$lib/components/admin/seo/AuditTests.svelte';
  import ScoreBadge from '$lib/components/admin/seo/ScoreBadge.svelte';
  import { toast } from '$lib/components/admin/seo/SeoToast';
  import { dayMonth, errorText, loadSuite, numbers, suite } from '$lib/components/admin/seo/suite';
  import { downloadCsv } from '$lib/csv';
  import type { AuditTest, RunProgress, SeoAudit, SitePageRow } from '$lib/seoTypes';

  let view: 'site' | 'competitor' | 'speed' = 'site';
  let site: SeoAudit[] = [];
  let competitors: SeoAudit[] = [];
  let speeds: SeoAudit[] = [];
  let run: RunProgress | null = null;
  let loaded = false;
  let problem = '';
  let timer: ReturnType<typeof setTimeout> | undefined;

  const load = async () => {
    try {
      const [a, b, c] = await Promise.all([api.seo.audits('site'), api.seo.audits('competitor'), api.seo.audits('speed')]);
      site = a.data.items; run = a.data.run; competitors = b.data.items; speeds = c.data.items; problem = '';
      if (run.running) poll();
    } catch (cause) { problem = errorText(cause, 'The checks could not be loaded.'); }
    loaded = true;
  };
  const poll = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        run = (await api.seo.auditProgress()).data;
        if (run.running) poll();
        else { await load(); toast(run?.error || 'Website check finished.', run?.error ? 'error' : 'success'); }
      } catch { poll(); }
    }, 2500);
  };
  const start = async () => { try { run = (await api.seo.runSiteAudit()).data; poll(); } catch (cause) { toast(errorText(cause, 'The check could not start.'), 'error'); } };
  onMount(() => { void loadSuite(); void load(); });
  onDestroy(() => clearTimeout(timer));

  $: latest = site[0] ?? null;
  $: tests = (latest?.results?.tests ?? []) as AuditTest[];
  $: pages = ((latest?.results?.pages ?? []) as SitePageRow[]).slice().sort((a, b) => (a.score ?? -1) - (b.score ?? -1));
  let showAll = false;

  // ── Compare with a competitor ───────────────────────────────────────────────
  let theirs = '';
  let mine = '/';
  let comparing = false;
  let result: { ours: SeoAudit | null; theirs: SeoAudit } | null = null;
  const compare = async () => {
    const address = /^https?:\/\//i.test(theirs.trim()) ? theirs.trim() : `https://${theirs.trim()}`;
    comparing = true; result = null;
    try {
      const [other, own] = await Promise.all([api.seo.runCompetitor(address), mine ? api.seo.runCompetitor(`${$suite.origin}${mine}`).catch(() => null) : null]);
      result = { theirs: other.data, ours: own?.data ?? null };
      competitors = (await api.seo.audits('competitor')).data.items;
    } catch (cause) { toast(errorText(cause, 'That page could not be checked.'), 'error'); } finally { comparing = false; }
  };
  const facts: Array<[string, (audit: SeoAudit) => string]> = [
    ['Score', (audit) => String(audit.score ?? '–')],
    ['Title', (audit) => audit.results.page.title || 'None'],
    ['Description', (audit) => audit.results.page.description || 'None'],
    ['Main heading', (audit) => audit.results.page.h1.join(' / ') || 'None'],
    ['Subheadings', (audit) => numbers(audit.results.page.h2.length)],
    ['Words', (audit) => numbers(audit.results.page.words)],
    ['Photos', (audit) => numbers(audit.results.page.images)],
    ['Links inside the site', (audit) => numbers(audit.results.page.internalLinks)],
    ['Structured data', (audit) => audit.results.page.schemaTypes.join(', ') || 'None'],
    ['Languages', (audit) => String(new Set(audit.results.page.hreflang.filter((code: string) => code !== 'x-default')).size || 1)]
  ];
  const ownHost = (url: string) => { try { return new URL(url).host === new URL($suite.origin).host; } catch { return false; } };
  $: rivals = competitors.filter((audit) => !ownHost(audit.target));

  // ── PageSpeed ───────────────────────────────────────────────────────────────
  let speedPath = '/';
  let measuring = '';
  const measure = async (device: 'mobile' | 'desktop') => {
    measuring = device;
    try { const { data } = await api.seo.runSpeed(speedPath, device); speeds = [data, ...speeds]; }
    catch (cause) { toast(errorText(cause, 'Google could not measure this page.'), 'error'); } finally { measuring = ''; }
  };
  const control = 'h-11 rounded-md border border-ink/15 bg-surface px-3 text-sm text-ink outline-none focus:border-forest focus:ring-2 focus:ring-forest/15';
  const card = 'rounded-[10px] border border-ink/10 bg-surface p-5 shadow-card sm:p-6';
  const primary = 'inline-flex h-11 items-center justify-center gap-2 rounded-md bg-forest px-5 text-sm text-white hover:bg-deep-green disabled:opacity-60';
</script>

<svelte:head><title>SEO analyzer</title></svelte:head>

<div class="flex gap-1.5" role="tablist" aria-label="Analyzer">
  {#each [['site', 'Our website'], ['competitor', 'Compare with a competitor'], ['speed', 'Page speed']] as [key, label] (key)}
    <button type="button" role="tab" aria-selected={view === key} class={`h-9 rounded-md px-3 text-[13px] ${view === key ? 'bg-forest text-white' : 'bg-surface text-ink/70 ring-1 ring-ink/10 hover:text-ink'}`} on:click={() => (view = key as typeof view)}>{label}</button>
  {/each}
</div>
{#if problem}<p class="rounded-[10px] border border-ink/10 bg-surface p-5 text-sm text-clay shadow-card">{problem}</p>{/if}

{#if view === 'site'}
  <section class={card}>
    <div class="flex flex-wrap items-center justify-between gap-5">
      <div class="flex items-center gap-5">
        <p class="text-[52px] leading-none tabular-nums text-heading">{latest?.score ?? '–'}</p>
        <div><p class="text-base text-heading">{latest ? 'out of 100' : 'Check the whole website'}</p><p class="text-[13px] text-ink/55">{latest ? `${latest.results.checked} pages read on ${dayMonth(latest.created_at)}${latest.results.skipped ? `, ${latest.results.skipped} left out` : ''}` : 'Reads every English page in the sitemap as a search engine does. It takes a few minutes.'}</p></div>
      </div>
      <button type="button" class={primary} disabled={run?.running} on:click={start}><RefreshCw size={15} class={run?.running ? 'animate-spin' : ''} />{run?.running ? (run.total ? `Page ${run.done} of ${run.total}` : 'Starting…') : latest ? 'Check again' : 'Start check'}</button>
    </div>
    {#if run?.running && run.total}<div class="mt-5 h-1.5 overflow-hidden rounded-full bg-ink/10" role="progressbar" aria-valuenow={run.done} aria-valuemin="0" aria-valuemax={run.total} aria-label="Website check"><div class="h-full bg-forest transition-all" style={`width:${(run.done / run.total) * 100}%`}></div></div>{/if}
    {#if site.length > 1}
      <div class="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-ink/10 pt-4 text-[13px] text-ink/60"><span>Earlier checks</span>{#each site.slice(1, 7) as item (item.id)}<span class="tabular-nums">{dayMonth(item.created_at)}: <span class="text-ink">{item.score}</span></span>{/each}</div>
    {/if}
  </section>
  {#if tests.length}<section class={card}><AuditTests {tests} /></section>{/if}
  {#if pages.length}
    <section class="rounded-[10px] border border-ink/10 bg-surface shadow-card">
      <div class="flex items-center justify-between gap-3 px-5 py-4"><h2 class="text-base text-heading">Page by page</h2><button type="button" class="text-[13px] text-forest hover:underline" on:click={() => downloadCsv('goldfinch-website-check.csv', [['address', 'score', 'title', 'description', 'words', 'to_improve'], ...pages.map((page) => [page.path, page.score ?? '', page.title, page.description, page.words, page.problem ?? page.issues.join(' | ')])])}>Export CSV</button></div>
      <ul class="divide-y divide-ink/[0.08] border-t border-ink/10">
        {#each showAll ? pages : pages.slice(0, 20) as page (page.path)}
          <li class="flex items-center gap-4 px-5 py-3"><ScoreBadge score={page.score} /><div class="min-w-0"><a class="block truncate text-sm text-ink hover:text-forest" href={page.path} target="_blank" rel="noopener">{page.path}</a><p class={`text-[12px] ${page.problem ? 'text-clay' : 'text-ink/50'}`}>{page.problem ?? (page.issues.length ? page.issues.join(', ') : 'Nothing to improve')}</p></div></li>
        {/each}
      </ul>
      {#if pages.length > 20}<button type="button" class="w-full border-t border-ink/10 py-3 text-[13px] text-forest hover:bg-canvas/60" on:click={() => (showAll = !showAll)}>{showAll ? 'Show fewer' : `Show all ${pages.length}`}</button>{/if}
    </section>
  {/if}
{:else if view === 'competitor'}
  <form class={`${card} grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end`} on:submit|preventDefault={compare}>
    <label class="grid gap-1.5 text-[13px] text-ink/65">Competitor's page<input class={control} bind:value={theirs} placeholder="https://example.com/serengeti-safari" required maxlength="2000" /></label>
    <label class="grid gap-1.5 text-[13px] text-ink/65">Our page<input class={control} bind:value={mine} list="seo-own-pages" placeholder="/tours/…" pattern="/.*" title="Start with /" /></label>
    <button type="submit" class={primary} disabled={comparing || !theirs.trim() || !$suite.origin}>{comparing ? 'Reading both pages…' : 'Compare'}</button>
    <datalist id="seo-own-pages"><option value="/">Homepage</option>{#each $suite.entries.filter((entry) => entry.page.live) as entry (entry.key)}<option value={entry.page.path}>{entry.page.name}</option>{/each}</datalist>
  </form>
  {#if result}
    {#if result.theirs.results.state === 'blocked'}<p class={`${card} text-sm text-ink/75`}>{result.theirs.results.reason} No score is given.</p>
    {:else}
      <section class="overflow-x-auto rounded-[10px] border border-ink/10 bg-surface shadow-card">
        <table class="w-full min-w-[680px] table-fixed text-left text-sm">
          <thead class="border-b border-ink/10 text-[13px] text-ink/55"><tr><th class="w-[170px] px-5 py-3 font-normal"><span class="sr-only">Fact</span></th><th class="px-4 py-3 font-normal">Our page</th><th class="px-4 py-3 font-normal">Their page</th></tr></thead>
          <tbody>{#each facts as [label, read] (label)}<tr class="border-b border-ink/[0.07] align-top last:border-0"><td class="px-5 py-3 text-ink/55">{label}</td><td class="px-4 py-3 text-ink [overflow-wrap:anywhere]">{result.ours?.results.page ? read(result.ours) : result.ours?.results.reason ?? '–'}</td><td class="px-4 py-3 text-ink [overflow-wrap:anywhere]">{read(result.theirs)}</td></tr>{/each}</tbody>
        </table>
      </section>
      <section class={card}><h2 class="mb-5 text-base text-heading">Their page, test by test</h2><AuditTests tests={result.theirs.results.tests} /></section>
    {/if}
  {/if}
  {#if rivals.length}
    <section class="rounded-[10px] border border-ink/10 bg-surface shadow-card"><h2 class="px-5 py-4 text-base text-heading">Earlier checks</h2>
      <ul class="divide-y divide-ink/[0.08] border-t border-ink/10">{#each rivals.slice(0, 20) as item (item.id)}<li class="flex items-center gap-4 px-5 py-3"><ScoreBadge score={item.score} /><span class="min-w-0 flex-1 truncate text-sm text-ink">{item.target}</span><span class="shrink-0 text-[12px] text-ink/50">{dayMonth(item.created_at)}</span></li>{/each}</ul>
    </section>
  {/if}
{:else}
  <section class={`${card} flex flex-wrap items-end gap-3`}>
    <label class="grid min-w-[240px] flex-1 gap-1.5 text-[13px] text-ink/65">Our page<input class={control} bind:value={speedPath} list="seo-speed-pages" pattern="/.*" /></label>
    <datalist id="seo-speed-pages"><option value="/">Homepage</option><option value="/tours">Tours</option>{#each $suite.entries.filter((entry) => entry.page.live) as entry (entry.key)}<option value={entry.page.path}>{entry.page.name}</option>{/each}</datalist>
    <button type="button" class={primary} disabled={Boolean(measuring) || !speedPath.startsWith('/')} on:click={() => measure('mobile')}><Smartphone size={16} />{measuring === 'mobile' ? 'Measuring…' : 'Test on phone'}</button>
    <button type="button" class="inline-flex h-11 items-center gap-2 rounded-md border border-ink/15 bg-surface px-5 text-sm hover:border-forest/40 disabled:opacity-60" disabled={Boolean(measuring) || !speedPath.startsWith('/')} on:click={() => measure('desktop')}><Monitor size={16} />{measuring === 'desktop' ? 'Measuring…' : 'Test on computer'}</button>
    <p class="w-full text-[13px] text-ink/55">Measured by Google PageSpeed, up to a minute per test. Results move a little each time.</p>
  </section>
  <section class="overflow-x-auto rounded-[10px] border border-ink/10 bg-surface shadow-card">
    <table class="w-full min-w-[760px] text-left text-sm">
      <thead class="border-b border-ink/10 text-[12px] text-ink/50"><tr><th class="py-3 pl-5 font-normal">Score</th><th class="px-3 font-normal">Page</th><th class="px-3 font-normal">Device</th><th class="px-3 font-normal">Main content shown</th><th class="px-3 font-normal">Layout shift</th><th class="px-3 font-normal">Blocked time</th><th class="px-3 pr-5 font-normal">Date</th></tr></thead>
      <tbody>{#each speeds as item (item.id)}<tr class="border-b border-ink/[0.07] last:border-0"><td class="py-3 pl-5"><ScoreBadge score={item.score} /></td><td class="max-w-[280px] truncate px-3">{item.target}</td><td class="px-3 text-ink/70">{item.results.device === 'mobile' ? 'Phone' : 'Computer'}</td><td class="px-3 tabular-nums">{item.results.metrics.lcp ?? '–'}</td><td class="px-3 tabular-nums">{item.results.metrics.cls ?? '–'}</td><td class="px-3 tabular-nums">{item.results.metrics.tbt ?? '–'}</td><td class="px-3 pr-5 text-ink/55">{dayMonth(item.created_at)}</td></tr>{:else}<tr><td colspan="7" class="py-12 text-center text-ink/55">{loaded ? 'No page has been measured yet.' : 'Loading…'}</td></tr>{/each}</tbody>
    </table>
  </section>
{/if}
