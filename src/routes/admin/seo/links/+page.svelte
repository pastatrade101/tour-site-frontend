<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { Download, ExternalLink, Plus, RefreshCw, Trash2 } from '@lucide/svelte';
  import { api } from '$lib/api/client';
  import ErrorState from '$lib/components/public/ErrorState.svelte';
  import LoadingState from '$lib/components/public/LoadingState.svelte';
  import Switch from '$lib/components/admin/seo/Switch.svelte';
  import { toast } from '$lib/components/admin/seo/SeoToast';
  import { newId, readSettings, saveParts } from '$lib/components/admin/seo/settings';
  import { dayMonth, errorText, keyOf, loadSuite, numbers, suite } from '$lib/components/admin/seo/suite';
  import { downloadCsv } from '$lib/csv';
  import { SEO_SPECS } from '$lib/seoContent';
  import type { LinkReport, LinkRow, LinkRule, RunProgress, SeoSettings } from '$lib/seoTypes';

  type View = 'broken' | 'redirect' | 'unknown' | 'ignored' | 'all' | 'orphans' | 'rules';
  let view: View = 'broken';
  let report: LinkReport | null = null;
  let run: RunProgress | null = null;
  let error = '';
  let limit = 50;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const load = async () => {
    try { const { data } = await api.seo.links(); report = data; run = data.run; error = ''; if (data.run.running) poll(); }
    catch (cause) { error = errorText(cause, 'The links could not be loaded.'); }
  };
  const poll = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        run = (await api.seo.linkProgress()).data;
        if (run.running) poll();
        else { await load(); toast(run.error || 'Link check finished.', run.error ? 'error' : 'success'); }
      } catch { poll(); }
    }, 2000);
  };
  const check = async (urls?: string[]) => {
    try { run = (await api.seo.checkLinks(urls)).data; poll(); }
    catch (cause) { toast(errorText(cause, 'The check could not start.'), 'error'); }
  };
  const ignore = async (link: LinkRow) => {
    if (!link.id) return;
    try { await api.seo.ignoreLink(link.id, !link.is_ignored); link.is_ignored = !link.is_ignored; report = report; }
    catch (cause) { toast(errorText(cause, 'The link could not be changed.'), 'error'); }
  };

  onMount(() => { void loadSuite(); void load(); void loadRules(); });
  onDestroy(() => clearTimeout(timer));

  $: links = report?.links ?? [];
  $: lists = {
    broken: links.filter((link) => link.result === 'broken' && !link.is_ignored),
    redirect: links.filter((link) => link.result === 'redirect' && !link.is_ignored),
    unknown: links.filter((link) => link.result === 'unknown' && !link.is_ignored),
    ignored: links.filter((link) => link.is_ignored),
    all: links
  };
  $: linkedPaths = new Set(links.filter((link) => link.internal).map((link) => { try { return new URL(link.url).pathname.replace(/\/$/, '') || '/'; } catch { return ''; } }));
  $: orphans = $suite.entries.filter((entry) => entry.page.live && !linkedPaths.has(entry.page.path));
  $: rows = view === 'orphans' || view === 'rules' ? [] : [...lists[view]].sort((a, b) => b.pages.length - a.pages.length);
  $: void view, (limit = 50);
  $: last = links.map((link) => link.checked_at).filter(Boolean).sort().at(-1) ?? null;
  $: editLinks = new Map($suite.entries.map((entry) => [entry.key, entry.page.editHref]));
  $: views = [
    ['broken', 'Broken', last ? lists.broken.length : null], ['redirect', 'Moved', last ? lists.redirect.length : null], ['unknown', 'Could not check', last ? lists.unknown.length : null],
    ['orphans', 'Pages nobody links to', report && $suite.status === 'ready' ? orphans.length : null], ['all', 'All links', report ? links.length : null], ['ignored', 'Ignored', lists.ignored.length], ['rules', 'Automatic links', rules.length]
  ] as Array<[View, string, number | null]>;
  const pathOf = (url: string) => { try { return new URL(url).pathname; } catch { return url; } };
  const status: Record<string, string> = { ok: 'Works', redirect: 'Moved', broken: 'Broken', unknown: 'Could not check' };
  const exportCsv = () => downloadCsv('goldfinch-links.csv', [['link', 'result', 'code', 'now_at', 'note', 'used_on'], ...rows.map((link) => [link.url, link.result ? status[link.result] : 'Not checked', link.status_code ?? '', link.final_url ?? '', link.detail ?? '', link.pages.map((page) => page.path).join(' | ')])]);

  // ── Automatic links ─────────────────────────────────────────────────────────
  let rules: LinkRule[] = [];
  let savedRules = '[]';
  let modules: SeoSettings['modules'] | null = null;
  let saving = false;
  const loadRules = async () => {
    try { const { settings } = await readSettings(); rules = settings.link_rules; savedRules = JSON.stringify(rules); modules = settings.modules; } catch { /* the tab says it could not load */ }
  };
  $: dirty = JSON.stringify(rules) !== savedRules;
  const addRule = (phrase = '', href = '') => { rules = [...rules, { id: newId(), phrase, href, max_per_page: 1, enabled: true }]; };
  const saveRules = async () => {
    const bad = rules.find((rule) => rule.phrase.trim().length < 3 || !/^(\/(?!\/)|https:\/\/)/.test(rule.href.trim()));
    if (bad) { toast(`Give “${bad.phrase || 'the empty row'}” at least 3 letters and an address starting with / or https://`, 'error'); return; }
    saving = true;
    try { const data = await saveParts({ link_rules: rules.map((rule) => ({ ...rule, phrase: rule.phrase.trim(), href: rule.href.trim() })) }); rules = data.settings.link_rules; savedRules = JSON.stringify(rules); toast('Automatic links saved.'); }
    catch (cause) { toast(errorText(cause, 'The links could not be saved.'), 'error'); } finally { saving = false; }
  };
  const toggle = async (on: boolean) => {
    if (!modules) return;
    try { const data = await saveParts({ modules: { ...modules, auto_links: on } }); modules = data.settings.modules; toast(on ? 'Automatic links are on. Pages update within the hour.' : 'Automatic links are off.'); }
    catch (cause) { toast(errorText(cause, 'This could not be changed.'), 'error'); }
  };
  // Pages with a keyword that has no rule yet.
  $: ideas = $suite.entries.filter((entry) => entry.page.live && entry.keywords.length && !rules.some((rule) => rule.href === entry.page.path)).sort((a, b) => Number(b.isPillar) - Number(a.isPillar)).slice(0, 8);
  const control = 'h-10 rounded-md border border-ink/15 bg-surface px-3 text-sm text-ink outline-none focus:border-forest focus:ring-2 focus:ring-forest/15';
  const button = 'inline-flex h-10 items-center gap-2 rounded-md border border-ink/15 bg-surface px-3.5 text-sm text-ink hover:border-forest/40 disabled:opacity-50';
</script>

<svelte:head><title>SEO links</title></svelte:head>

{#if error && !report}
  <ErrorState message={error} />
{:else if !report}
  <LoadingState message="Collecting links from every page…" />
{:else}
  <div class="flex flex-wrap items-center justify-between gap-4">
    <p class="text-sm text-ink/60">{numbers(links.length)} links on our pages. {last ? `Last checked ${dayMonth(last)}.` : 'Not checked yet.'}</p>
    <button type="button" class="inline-flex h-10 items-center gap-2 rounded-md bg-forest px-4 text-sm text-white hover:bg-deep-green disabled:opacity-60" disabled={run?.running} on:click={() => check()}><RefreshCw size={15} class={run?.running ? 'animate-spin' : ''} />{run?.running ? `Checking ${run.done} of ${run.total}` : 'Check all links'}</button>
  </div>
  {#if run?.running && run.total}<div class="h-1.5 overflow-hidden rounded-full bg-ink/10" role="progressbar" aria-valuenow={run.done} aria-valuemin="0" aria-valuemax={run.total} aria-label="Link check"><div class="h-full bg-forest transition-all" style={`width:${(run.done / run.total) * 100}%`}></div></div>{/if}

  <div class="no-scrollbar flex gap-1.5 overflow-x-auto" role="tablist" aria-label="Links">
    {#each views as [key, label, count] (key)}
      <button type="button" role="tab" aria-selected={view === key} class={`flex h-9 shrink-0 items-center gap-2 rounded-md px-3 text-[13px] transition ${view === key ? 'bg-forest text-white' : 'bg-surface text-ink/70 ring-1 ring-ink/10 hover:text-ink'}`} on:click={() => (view = key)}>{label}{#if count !== null}<span class={`tabular-nums ${view === key ? 'text-white/75' : 'text-ink/45'}`}>{count}</span>{/if}</button>
    {/each}
  </div>

  {#if view === 'rules'}
    <section class="rounded-[10px] border border-ink/10 bg-surface p-5 shadow-card">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="max-w-2xl"><h2 class="text-base text-heading">Link a phrase wherever it appears</h2><p class="mt-1 text-sm leading-6 text-ink/60">The website links the first use of each phrase in page text. Headings, existing links and the page itself are left alone, and the stored text never changes.</p></div>
        {#if modules}<div class="flex items-center gap-3 text-sm text-ink/70">{modules.auto_links ? 'On' : 'Off'}<Switch checked={modules.auto_links} label="Automatic links" on:change={(event) => toggle(event.detail)} /></div>{/if}
      </div>
      <div class="mt-5 grid gap-2.5">
        {#each rules as rule, index (rule.id)}
          <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2.5 border-b border-ink/[0.07] pb-2.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_150px_auto_auto] md:items-center md:border-0 md:pb-0">
            <input class={`${control} col-span-2 md:col-span-1`} bind:value={rule.phrase} placeholder="Phrase, e.g. Ngorongoro Crater" aria-label="Phrase" maxlength="80" />
            <input class={`${control} col-span-2 md:col-span-1`} bind:value={rule.href} placeholder="/destinations/ngorongoro" aria-label="Link to" maxlength="500" list="seo-paths" />
            <select class={control} bind:value={rule.max_per_page} aria-label="How often per page"><option value={1}>Once a page</option><option value={2}>Twice a page</option><option value={3}>Three times</option></select>
            <span class="hidden md:block"><Switch checked={rule.enabled} label={`Use “${rule.phrase}”`} on:change={(event) => (rule.enabled = event.detail)} /></span>
            <button type="button" class="grid h-10 w-10 place-items-center rounded-md text-ink/50 hover:bg-ink/[0.05] hover:text-clay" aria-label={`Remove ${rule.phrase || 'row'}`} on:click={() => (rules = rules.filter((_, i) => i !== index))}><Trash2 size={16} /></button>
          </div>
        {:else}<p class="text-sm text-ink/55">No phrases yet.</p>{/each}
      </div>
      <datalist id="seo-paths">{#each $suite.entries.filter((entry) => entry.page.live) as entry (entry.key)}<option value={entry.page.path}>{entry.page.name}</option>{/each}</datalist>
      <div class="mt-4 flex flex-wrap gap-2"><button type="button" class={button} on:click={() => addRule()}><Plus size={15} />Add phrase</button><button type="button" class="h-10 rounded-md bg-forest px-4 text-sm text-white hover:bg-deep-green disabled:opacity-50" disabled={!dirty || saving} on:click={saveRules}>{saving ? 'Saving…' : 'Save'}</button></div>
      {#if ideas.length}
        <div class="mt-6 border-t border-ink/10 pt-5"><p class="text-[13px] text-ink/60">From your focus keywords</p>
          <div class="mt-3 flex flex-wrap gap-2">{#each ideas as entry (entry.key)}<button type="button" class="inline-flex items-center gap-1.5 rounded-md bg-ink/[0.05] px-2.5 py-1.5 text-[13px] text-ink/75 hover:bg-forest/10 hover:text-forest" title={entry.page.path} on:click={() => addRule(entry.keywords[0], entry.page.path)}><Plus size={13} />{entry.keywords[0]}</button>{/each}</div>
        </div>
      {/if}
    </section>
  {:else if view === 'orphans'}
    <p class="text-sm text-ink/60">These pages are in menus or lists, but no other page's text links to them.</p>
    <ul class="divide-y divide-ink/[0.08] rounded-[10px] border border-ink/10 bg-surface shadow-card">
      {#each orphans.slice(0, limit) as entry (entry.key)}
        <li class="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 px-5 py-3.5"><div class="min-w-0"><p class="text-sm text-ink">{entry.page.name}</p><p class="truncate text-[12px] text-ink/50">{SEO_SPECS[entry.page.type].one} · {entry.page.path}</p></div>{#if entry.keywords.length}<button type="button" class="text-[13px] text-forest hover:underline" on:click={() => { addRule(entry.keywords[0], entry.page.path); view = 'rules'; }}>Link “{entry.keywords[0]}” automatically</button>{/if}</li>
      {:else}<li class="px-5 py-12 text-center text-sm text-ink/55">Every live page has a link from another page's text.</li>{/each}
    </ul>
    {#if orphans.length > limit}<button type="button" class={`${button} mx-auto`} on:click={() => (limit += 50)}>Show more</button>{/if}
  {:else}
    {#if rows.length}<div class="flex justify-end"><button type="button" class={button} on:click={exportCsv}><Download size={15} />Export CSV</button></div>{/if}
    <ul class="divide-y divide-ink/[0.08] rounded-[10px] border border-ink/10 bg-surface shadow-card">
      {#each rows.slice(0, limit) as link (link.url)}
        <li class="grid gap-3 px-5 py-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto] lg:gap-6">
          <div class="min-w-0">
            <a class="inline-flex max-w-full items-start gap-1.5 text-sm text-ink hover:text-forest" href={link.url} target="_blank" rel="noopener noreferrer"><span class="min-w-0 [overflow-wrap:anywhere]">{link.internal ? pathOf(link.url) : link.url}</span><ExternalLink size={13} class="mt-1 shrink-0 text-ink/40" /></a>
            <p class={`mt-1 text-[13px] ${link.result === 'broken' ? 'text-clay' : 'text-ink/55'}`}>{link.result ? status[link.result] : 'Not checked'}{link.status_code ? ` (${link.status_code})` : ''}{link.detail ? `. ${link.detail}` : ''}{link.result === 'broken' && link.first_broken_at ? ` Since ${dayMonth(link.first_broken_at)}.` : ''}</p>
            {#if link.result === 'redirect' && link.final_url}<p class="mt-0.5 text-[13px] text-ink/55 [overflow-wrap:anywhere]">Now at {link.internal ? pathOf(link.final_url) : link.final_url}</p>{/if}
          </div>
          <div class="min-w-0 text-[13px]"><p class="text-ink/45">Used on {link.pages.length} {link.pages.length === 1 ? 'page' : 'pages'}</p>{#each link.pages.slice(0, 3) as page (page.type + page.id)}<a class="block truncate text-forest hover:underline" href={editLinks.get(keyOf(page.type, page.id)) ?? page.path}>{page.name}</a>{/each}{#if link.pages.length > 3}<p class="text-ink/45">and {link.pages.length - 3} more</p>{/if}</div>
          <div class="flex flex-wrap items-start gap-1.5">
            {#if link.internal && link.result === 'broken'}<a class="inline-flex h-9 items-center rounded-md border border-ink/15 px-3 text-[13px] hover:border-forest/40" href={`/admin/redirects?from=${encodeURIComponent(pathOf(link.url))}`}>Add redirect</a>{/if}
            <button type="button" class="h-9 rounded-md border border-ink/15 px-3 text-[13px] hover:border-forest/40 disabled:opacity-50" disabled={run?.running} on:click={() => check([link.url])}>Check again</button>
            {#if link.id}<button type="button" class="h-9 rounded-md px-3 text-[13px] text-ink/60 hover:bg-ink/[0.05]" on:click={() => ignore(link)}>{link.is_ignored ? 'Stop ignoring' : 'Ignore'}</button>{/if}
          </div>
        </li>
      {:else}<li class="px-5 py-12 text-center text-sm text-ink/55">{last || view === 'all' ? 'Nothing here.' : 'Run the first check to see which links work.'}</li>{/each}
    </ul>
    {#if rows.length > limit}<button type="button" class={`${button} mx-auto`} on:click={() => (limit += 50)}>Show more</button>{/if}
  {/if}
{/if}
