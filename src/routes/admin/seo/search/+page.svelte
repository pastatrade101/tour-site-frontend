<script lang="ts">
  import { onMount } from 'svelte';
  import { Copy, Download, Plus, RefreshCw, X } from '@lucide/svelte';
  import { api } from '$lib/api/client';
  import LoadingState from '$lib/components/public/LoadingState.svelte';
  import SearchTrend from '$lib/components/admin/seo/SearchTrend.svelte';
  import { toast } from '$lib/components/admin/seo/SeoToast';
  import { readSettings, saveParts } from '$lib/components/admin/seo/settings';
  import { dayMonth, errorText, loadSuite, numbers, suite } from '$lib/components/admin/seo/suite';
  import { downloadCsv } from '$lib/csv';
  import type { IndexRow, SearchConnection, SearchDetail, SearchLine, SearchReport, SeoAudit } from '$lib/seoTypes';

  let connection: SearchConnection | null = null;
  let report: SearchReport | null = null;
  let days = 30;
  let country = '';
  let metric: 'clicks' | 'impressions' | 'position' = 'clicks';
  let view: 'keywords' | 'pages' | 'tracked' | 'index' = 'keywords';
  let order: 'clicks' | 'up' | 'down' | 'close' = 'clicks';
  let search = '';
  let limit = 25;
  let loading = false;
  let problem = '';
  let checking = false;

  const connect = async (fresh = false) => {
    checking = true;
    try { connection = (await api.seo.searchConnection(fresh)).data; if (connection.state === 'connected') await loadReport(); }
    catch (cause) { problem = errorText(cause, 'The connection could not be checked.'); } finally { checking = false; }
  };
  let turn = 0;
  const loadReport = async () => {
    const mine = ++turn;
    loading = true; problem = '';
    try { const { data } = await api.seo.searchReport(days, country || undefined); if (mine === turn) report = data; }
    catch (cause) { if (mine === turn) problem = errorText(cause, 'Google’s figures could not be loaded.'); } finally { if (mine === turn) loading = false; }
  };
  onMount(() => { void loadSuite(); void connect(); });

  const regions = new Intl.DisplayNames(['en'], { type: 'region' });
  // Search Console uses three-letter codes; these are the markets worth a filter by name.
  const ISO: Record<string, string> = { usa: 'US', gbr: 'GB', deu: 'DE', fra: 'FR', esp: 'ES', ita: 'IT', nld: 'NL', can: 'CA', aus: 'AU', ind: 'IN', tza: 'TZ', ken: 'KE', zaf: 'ZA', bel: 'BE', che: 'CH', aut: 'AT', swe: 'SE', nor: 'NO', dnk: 'DK', pol: 'PL', irl: 'IE', nzl: 'NZ', uga: 'UG', rwa: 'RW', are: 'AE', chn: 'CN', jpn: 'JP', bra: 'BR', prt: 'PT', nga: 'NG', sgp: 'SG', isr: 'IL', tur: 'TR', cze: 'CZ', fin: 'FI' };
  const countryName = (code: string) => (ISO[code] ? regions.of(ISO[code]) ?? code.toUpperCase() : code.toUpperCase());

  const change = (now: number, before: number | null) => (before ? `${now >= before ? '+' : ''}${Math.round(((now - before) / before) * 100)}%` : '');
  const pathOf = (url: string) => { try { return decodeURI(new URL(url).pathname); } catch { return url; } };
  const sorted = (rows: SearchLine[]) => {
    const list = [...rows];
    if (order === 'up') return list.filter((row) => row.clicks > row.clicksBefore).sort((a, b) => b.clicks - b.clicksBefore - (a.clicks - a.clicksBefore));
    if (order === 'down') return list.filter((row) => row.clicks < row.clicksBefore).sort((a, b) => a.clicks - a.clicksBefore - (b.clicks - b.clicksBefore));
    // Just off the first page, with real demand: the quickest wins.
    if (order === 'close') return list.filter((row) => row.position > 8 && row.position <= 20 && row.impressions > 0).sort((a, b) => b.impressions - a.impressions);
    return list.filter((row) => row.impressions > 0).sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);
  };
  $: base = report ? (view === 'pages' ? report.pages : report.keywords) : [];
  $: rows = (void order, sorted(base)).filter((row) => row.key.toLowerCase().includes(search.trim().toLowerCase()));
  $: void [view, order, search], (limit = 25);
  $: groups = report ? ([['Top 3', 'top3'], ['4 to 10', 'top10'], ['11 to 50', 'top50'], ['Below 50', 'beyond']] as const).map(([label, key]) => ({ label, now: report!.groups[key], before: report!.groupsBefore[key] })) : [];
  $: groupTotal = Math.max(1, groups.reduce((sum, group) => sum + group.now, 0));

  // ── One keyword or page ─────────────────────────────────────────────────────
  let detail: { label: string; kind: 'keyword' | 'page'; data: SearchDetail | null } | null = null;
  const openDetail = async (row: { key: string }, kind: 'keyword' | 'page') => {
    if (detail?.label === row.key) { detail = null; return; }
    detail = { label: row.key, kind, data: null };
    try { const { data } = await api.seo.searchDetail({ days, ...(kind === 'keyword' ? { keyword: row.key } : { path: new URL(row.key).pathname }) }); if (detail?.label === row.key) detail = { label: row.key, kind, data }; }
    catch (cause) { toast(errorText(cause, 'The details could not be loaded.'), 'error'); detail = null; }
  };

  // ── Rank tracker ────────────────────────────────────────────────────────────
  let tracked: string[] | null = null;
  let trackedText = '';
  const loadTracked = async () => { try { tracked = (await readSettings()).settings.tracked_keywords; } catch (cause) { toast(errorText(cause, 'The tracked keywords could not be loaded.'), 'error'); } };
  $: if (view === 'tracked' && tracked === null) void loadTracked();
  const saveTracked = async (next: string[]) => {
    try { tracked = (await saveParts({ tracked_keywords: next })).settings.tracked_keywords; } catch (cause) { toast(errorText(cause, 'The keywords could not be saved.'), 'error'); }
  };
  const addTracked = (words: string[]) => {
    const now = tracked ?? [];
    const next = [...now];
    for (const word of words.map((item) => item.trim().slice(0, 100)).filter(Boolean)) if (!next.some((item) => item.toLowerCase() === word.toLowerCase())) next.push(word);
    trackedText = '';
    if (next.length > now.length) void saveTracked(next.slice(0, 500));
  };
  $: lines = new Map((report?.keywords ?? []).map((row) => [row.key.toLowerCase(), row]));
  $: focusWords = [...new Set($suite.entries.filter((entry) => entry.page.live).map((entry) => entry.keywords[0]).filter(Boolean))].filter((word) => !(tracked ?? []).some((item) => item.toLowerCase() === word.toLowerCase()));

  // ── Index status ────────────────────────────────────────────────────────────
  let index: SeoAudit | null = null;
  let indexLoaded = false;
  let inspecting = 0;
  $: if (view === 'index' && !indexLoaded) { indexLoaded = true; api.seo.audits('index').then(({ data }) => (index = data.items[0] ?? null)).catch(() => {}); }
  $: indexRows = ((index?.results?.pages ?? []) as IndexRow[]).slice().sort((a, b) => Number(a.verdict === 'PASS') - Number(b.verdict === 'PASS') || a.path.localeCompare(b.path));
  const inspect = async () => {
    const known = new Map(indexRows.map((row) => [row.path, row.checkedAt]));
    // Never-checked pages first, then the oldest answers. Google allows 2,000 a day.
    const paths = ['/', '/tours', '/destinations', '/blog', ...$suite.entries.filter((entry) => entry.page.live && entry.page.indexable).map((entry) => entry.page.path)]
      .sort((a, b) => (known.get(a) ?? '').localeCompare(known.get(b) ?? ''));
    inspecting = 1;
    try { for (let at = 0; at < paths.length && inspecting; at += 10) { inspecting = at + 1; index = (await api.seo.checkIndex(paths.slice(at, at + 10))).data; } toast('Google’s answer is saved for every page.'); }
    catch (cause) { toast(errorText(cause, 'Google stopped answering. Pages read so far are saved.'), 'error'); } finally { inspecting = 0; }
  };
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); toast('Copied.'); } catch { toast('Select the address and copy it.', 'error'); } };
  const control = 'h-10 rounded-md border border-ink/15 bg-surface px-3 text-sm text-ink outline-none focus:border-forest focus:ring-2 focus:ring-forest/15';
  const button = 'inline-flex h-10 items-center gap-2 rounded-md border border-ink/15 bg-surface px-3.5 text-sm text-ink hover:border-forest/40 disabled:opacity-50';
  const card = 'rounded-[10px] border border-ink/10 bg-surface p-5 shadow-card';
</script>

<svelte:head><title>Search performance</title></svelte:head>

{#if !connection}
  {#if problem}<p class={`${card} text-sm text-clay`}>{problem}</p>{:else}<LoadingState message="Asking Google…" />{/if}
{:else if connection.state !== 'connected'}
  <section class={`${card} max-w-3xl sm:p-7`}>
    <h2 class="text-xl text-heading">Connect Google Search Console</h2>
    {#if connection.state === 'no_credentials'}
      <p class="mt-3 text-sm leading-6 text-ink/65">The server has no Google service account. Add GOOGLE_CLIENT_EMAIL and GOOGLE_PRIVATE_KEY to the backend settings, as for Analytics, then check again.</p>
    {:else}
      <ol class="mt-5 grid gap-5 text-sm leading-6 text-ink/75">
        <li class="flex gap-4"><span class="w-5 shrink-0 text-lg leading-6 text-goldfinch-gold">1</span><div>Switch on the Search Console API in the Google project used for Analytics. <a class="text-forest hover:underline" href="https://console.cloud.google.com/apis/library/searchconsole.googleapis.com" target="_blank" rel="noopener noreferrer">Open it in Google Cloud</a>{#if connection.state === 'no_access'}<p class="text-forest">Done already.</p>{/if}</div></li>
        <li class="flex gap-4"><span class="w-5 shrink-0 text-lg leading-6 text-goldfinch-gold">2</span><div class="min-w-0">In <a class="text-forest hover:underline" href="https://search.google.com/search-console/users" target="_blank" rel="noopener noreferrer">Search Console, Settings, Users and permissions</a>, add this address with Full permission:
          {#if connection.account}<span class="mt-2 flex max-w-full items-center gap-2 rounded-md bg-canvas px-3 py-2"><code class="min-w-0 flex-1 text-[13px] text-ink [overflow-wrap:anywhere]">{connection.account}</code><button type="button" class="grid h-8 w-8 shrink-0 place-items-center rounded-md hover:bg-ink/[0.06]" aria-label="Copy address" on:click={() => copy(connection?.account ?? '')}><Copy size={15} /></button></span>{:else}<p class="mt-1 text-ink/55">Ask an administrator for the address.</p>{/if}</div></li>
      </ol>
      {#if connection.state === 'error'}<p class="mt-5 text-sm text-clay">Google answered: {connection.detail}</p>{/if}
    {/if}
    <button type="button" class="mt-6 inline-flex h-11 items-center gap-2 rounded-md bg-forest px-5 text-sm text-white hover:bg-deep-green disabled:opacity-60" disabled={checking} on:click={() => connect(true)}><RefreshCw size={15} class={checking ? 'animate-spin' : ''} />Check the connection</button>
  </section>
{:else}
  <div class="flex flex-wrap items-center gap-2.5">
    <select class={control} bind:value={days} on:change={loadReport} aria-label="Period"><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 3 months</option><option value={180}>Last 6 months</option><option value={365}>Last 12 months</option></select>
    <select class={control} bind:value={country} on:change={loadReport} aria-label="Country"><option value="">All countries</option>{#each report?.countries.slice(0, 25) ?? [] as item (item.code)}<option value={item.code}>{countryName(item.code)}</option>{/each}</select>
    {#if report}<p class="text-[13px] text-ink/50">{dayMonth(report.period.start)} to {dayMonth(report.period.end)}, compared with the {days} days before. Google is about two days behind.</p>{/if}
  </div>
  {#if problem}<p class={`${card} text-sm text-clay`}>{problem}</p>{/if}

  {#if !report}
    {#if loading}<LoadingState message="Loading Google’s figures…" />{/if}
  {:else}
    <div class={`grid gap-5 transition-opacity ${loading ? 'opacity-50' : ''}`}>
      <section class={card}>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Figure shown in the chart">
          {#each [['clicks', 'Visits', numbers(report.totals.clicks), change(report.totals.clicks, report.totalsBefore.clicks)], ['impressions', 'Times shown', numbers(report.totals.impressions), change(report.totals.impressions, report.totalsBefore.impressions)], ['position', 'Average position', numbers(report.totals.position, 1), report.totalsBefore.position ? `was ${numbers(report.totalsBefore.position, 1)}` : '']] as [key, label, value, note] (key)}
            <button type="button" aria-pressed={metric === key} class={`min-w-[150px] rounded-md px-4 py-3 text-left transition ${metric === key ? 'bg-forest/[0.08] ring-1 ring-forest/30' : 'hover:bg-ink/[0.03]'}`} on:click={() => (metric = key as typeof metric)}><span class="block text-[13px] text-ink/60">{label}</span><span class="text-2xl tabular-nums text-heading">{value}</span> <span class="text-[13px] text-ink/50">{note}</span></button>
          {/each}
          <div class="min-w-[130px] px-4 py-3"><span class="block text-[13px] text-ink/60">Click rate</span><span class="text-2xl tabular-nums text-heading">{numbers(report.totals.ctr * 100, 1)}%</span></div>
        </div>
        <div class="mt-5"><SearchTrend rows={report.byDay} {metric} /></div>
      </section>

      <section class={card}>
        <h2 class="text-base text-heading">Where our keywords stand</h2>
        <div class="mt-4 grid grid-cols-2 gap-5 lg:grid-cols-4">
          {#each groups as group (group.label)}<div><p class="text-[13px] text-ink/60">{group.label}</p><p class="mt-0.5 text-2xl tabular-nums text-heading">{numbers(group.now)} <span class="text-[13px] text-ink/50">{group.now - group.before > 0 ? '+' : ''}{group.now - group.before || ''}</span></p><span class="mt-2 block h-1.5 rounded-full bg-ink/[0.07]"><span class="block h-full rounded-full bg-forest" style={`width:${(group.now / groupTotal) * 100}%`}></span></span></div>{/each}
        </div>
      </section>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex gap-1.5" role="tablist" aria-label="Search details">{#each [['keywords', 'Keywords'], ['pages', 'Pages'], ['tracked', 'Rank tracker'], ['index', 'Index status']] as [key, label] (key)}<button type="button" role="tab" aria-selected={view === key} class={`h-9 rounded-md px-3 text-[13px] ${view === key ? 'bg-forest text-white' : 'bg-surface text-ink/70 ring-1 ring-ink/10 hover:text-ink'}`} on:click={() => { view = key as typeof view; detail = null; }}>{label}</button>{/each}</div>
        {#if view === 'keywords' || view === 'pages'}
          <div class="flex flex-wrap gap-2"><input class={control} type="search" placeholder="Search" aria-label="Search the list" bind:value={search} /><select class={control} bind:value={order} aria-label="Order"><option value="clicks">Most visits</option><option value="up">Going up</option><option value="down">Going down</option><option value="close">Close to page one</option></select>
            <button type="button" class={button} on:click={() => downloadCsv(`goldfinch-${view}.csv`, [[view === 'pages' ? 'page' : 'keyword', 'visits', 'visits_before', 'times_shown', 'click_rate', 'position', 'position_before'], ...rows.map((row) => [row.key, row.clicks, row.clicksBefore, row.impressions, `${(row.ctr * 100).toFixed(1)}%`, row.position.toFixed(1), row.positionBefore?.toFixed(1) ?? ''])])}><Download size={15} />CSV</button></div>
        {/if}
      </div>

      {#if view === 'keywords' || view === 'pages'}
        <div class="overflow-x-auto rounded-[10px] border border-ink/10 bg-surface shadow-card">
          <table class="w-full min-w-[700px] text-left text-sm">
            <thead class="border-b border-ink/10 text-[12px] text-ink/50"><tr><th class="py-3 pl-5 font-normal">{view === 'pages' ? 'Page' : 'Keyword'}</th><th class="px-3 text-right font-normal">Visits</th><th class="px-3 text-right font-normal">Change</th><th class="px-3 text-right font-normal">Times shown</th><th class="px-3 text-right font-normal">Click rate</th><th class="px-3 pr-5 text-right font-normal">Position</th></tr></thead>
            <tbody>
              {#each rows.slice(0, limit) as row (row.key)}
                <tr class="border-b border-ink/[0.07] last:border-0">
                  <td class="max-w-[420px] py-3 pl-5"><button type="button" class="max-w-full truncate text-left text-ink hover:text-forest" on:click={() => openDetail(row, view === 'pages' ? 'page' : 'keyword')}>{view === 'pages' ? pathOf(row.key) : row.key}</button></td>
                  <td class="px-3 text-right tabular-nums">{numbers(row.clicks)}</td><td class={`px-3 text-right tabular-nums ${row.clicks < row.clicksBefore ? 'text-clay' : 'text-ink/55'}`}>{row.clicks - row.clicksBefore > 0 ? '+' : ''}{row.clicks - row.clicksBefore || '–'}</td><td class="px-3 text-right tabular-nums text-ink/70">{numbers(row.impressions)}</td><td class="px-3 text-right tabular-nums text-ink/70">{numbers(row.ctr * 100, 1)}%</td><td class="px-3 pr-5 text-right tabular-nums">{row.impressions ? numbers(row.position, 1) : '–'}</td>
                </tr>
                {#if detail?.label === row.key}<tr class="border-b border-ink/[0.07] bg-canvas/50"><td colspan="6" class="p-5">{#if detail.data}<SearchTrend rows={detail.data.history} {metric} height={180} /><p class="mt-4 text-[13px] text-ink/55">{detail.kind === 'keyword' ? 'Pages shown for this keyword' : 'Keywords this page is shown for'}</p><ul class="mt-1">{#each detail.data.related.slice(0, 10) as item (item.key)}<li class="flex justify-between gap-4 py-1 text-[13px]"><span class="min-w-0 truncate">{detail.kind === 'keyword' ? pathOf(item.key) : item.key}</span><span class="shrink-0 tabular-nums text-ink/60">{numbers(item.clicks)} visits, position {numbers(item.position, 1)}</span></li>{/each}</ul>{:else}<p class="text-ink/55">Loading…</p>{/if}</td></tr>{/if}
              {:else}<tr><td colspan="6" class="py-12 text-center text-ink/55">Nothing in this list for the period.</td></tr>{/each}
            </tbody>
          </table>
        </div>
        {#if rows.length > limit}<button type="button" class={`${button} mx-auto`} on:click={() => (limit += 50)}>Show more</button>{/if}
      {:else if view === 'tracked'}
        <section class="rounded-[10px] border border-ink/10 bg-surface shadow-card">
          <form class="flex flex-wrap gap-2.5 p-5" on:submit|preventDefault={() => addTracked(trackedText.split(/[,\n]/))}><input class={`${control} min-w-[240px] flex-1`} bind:value={trackedText} placeholder="Keywords to follow, separated by commas" aria-label="Keywords to follow" /><button type="submit" class={button}><Plus size={15} />Follow</button>{#if focusWords.length}<button type="button" class={button} on:click={() => addTracked(focusWords)}>Add {focusWords.length} focus keywords</button>{/if}</form>
          <ul class="divide-y divide-ink/[0.08] border-t border-ink/10">
            {#each tracked ?? [] as word (word)}{@const line = lines.get(word.toLowerCase())}
              <li class="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-5 px-5 py-3 text-sm"><span class="truncate">{word}</span><span class="text-right text-[13px] tabular-nums text-ink/60">{#if line && line.impressions}<span class="text-base text-heading">{numbers(line.position, 1)}</span>{#if line.positionBefore} was {numbers(line.positionBefore, 1)}{/if} · {numbers(line.clicks)} visits{:else}Not shown in Google in this period{/if}</span><button type="button" class="grid h-8 w-8 place-items-center rounded-md text-ink/45 hover:bg-ink/[0.05]" aria-label={`Stop following ${word}`} on:click={() => saveTracked((tracked ?? []).filter((item) => item !== word))}><X size={15} /></button></li>
            {:else}<li class="py-12 text-center text-sm text-ink/55">{tracked ? 'Add the keywords you want to follow.' : 'Loading…'}</li>{/each}
          </ul>
        </section>
      {:else}
        <section class="rounded-[10px] border border-ink/10 bg-surface shadow-card">
          <div class="flex flex-wrap items-center justify-between gap-3 p-5"><p class="text-sm text-ink/60">{indexRows.length ? `${indexRows.filter((row) => row.verdict === 'PASS').length} of ${indexRows.length} pages are in Google.` : 'Ask Google about every live page. It takes a few minutes.'}</p><button type="button" class="inline-flex h-10 items-center gap-2 rounded-md bg-forest px-4 text-sm text-white hover:bg-deep-green disabled:opacity-60" disabled={inspecting > 0 || $suite.status !== 'ready'} on:click={inspect}>{inspecting ? `Asking, page ${inspecting}…` : indexRows.length ? 'Ask again' : 'Ask Google'}</button></div>
          <ul class="divide-y divide-ink/[0.08] border-t border-ink/10">{#each indexRows as row (row.path)}<li class="grid gap-1 px-5 py-3 text-sm sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] sm:gap-5"><a class="truncate hover:text-forest" href={row.path} target="_blank" rel="noopener">{row.path}</a><span class={row.verdict === 'PASS' ? 'text-emerald-700 dark:text-emerald-400' : 'text-clay'}>{row.coverage}</span><span class="text-[12px] text-ink/50">{row.lastCrawl ? `Read by Google ${dayMonth(row.lastCrawl)}` : 'Not read by Google yet'}</span></li>{/each}</ul>
        </section>
      {/if}
    </div>
  {/if}
{/if}
