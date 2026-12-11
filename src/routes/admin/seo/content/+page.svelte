<script lang="ts">
  import { onMount } from 'svelte';
  import { page as route } from '$app/stores';
  import { ChevronDown, Download, ExternalLink, Pencil, Star, Upload } from '@lucide/svelte';
  import ErrorState from '$lib/components/public/ErrorState.svelte';
  import LoadingState from '$lib/components/public/LoadingState.svelte';
  import KeywordChips from '$lib/components/admin/seo/KeywordChips.svelte';
  import ScoreBadge from '$lib/components/admin/seo/ScoreBadge.svelte';
  import { toast } from '$lib/components/admin/seo/SeoToast';
  import { errorText, keyOf, loadSuite, saveContent, suite, type SeoEntry } from '$lib/components/admin/seo/suite';
  import { csvRecords, downloadCsv, readCsvFile } from '$lib/csv';
  import { SEO_SPECS, SEO_TYPES, type SeoType } from '$lib/seoContent';
  import { BAND_LABELS, topFixes, type Band } from '$lib/seoScore';
  import { DESCRIPTION_MAX_CHARS, TITLE_MAX_CHARS } from '$lib/seoPreview';
  import type { SeoContentChange } from '$lib/seoTypes';

  let search = '';
  let type: SeoType | 'all' = 'all';
  let band: Band | 'all' = 'all';
  let state: 'live' | 'draft' | 'all' = 'live';
  let extra: 'all' | 'pillar' | 'no-title' | 'no-description' | 'hidden' = 'all';
  let sort: 'score' | 'name' | 'words' = 'score';
  let limit = 40;

  onMount(() => {
    void loadSuite();
    const wanted = $route.url.searchParams.get('band');
    if (wanted && wanted in BAND_LABELS) band = wanted as Band;
  });

  $: filtered = $suite.entries
    .filter((entry) => type === 'all' || entry.page.type === type)
    .filter((entry) => state === 'all' || (state === 'live') === entry.page.live)
    .filter((entry) => band === 'all' || entry.result.band === band)
    .filter((entry) =>
      extra === 'all' ? true
      : extra === 'pillar' ? entry.isPillar
      : extra === 'no-title' ? entry.page.ownTitle === entry.page.name
      : extra === 'no-description' ? !ownDescription(entry)
      : !entry.page.indexable)
    .filter((entry) => `${entry.page.name} ${entry.page.path} ${entry.keywords.join(' ')} ${entry.page.title}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) =>
      sort === 'name' ? a.page.name.localeCompare(b.page.name)
      : sort === 'words' ? a.result.stats.words - b.result.stats.words
      : (a.result.score ?? 101) - (b.result.score ?? 101) || a.page.name.localeCompare(b.page.name));
  $: shown = filtered.slice(0, limit);
  $: void [search, type, band, state, extra, sort], (limit = 40);

  const ownDescription = (entry: SeoEntry) => entry.page.metaDescription;

  // ── Editing ────────────────────────────────────────────────────────────────
  type Draft = { title: string; description: string; keywords: string[]; pillar: boolean };
  let drafts: Record<string, Draft> = {};
  let openRow = '';
  let bulk = false;
  let saving = false;
  const draftOf = (entry: SeoEntry): Draft => ({ title: entry.page.ownTitle === entry.page.name ? '' : entry.page.ownTitle, description: ownDescription(entry), keywords: entry.keywords, pillar: entry.isPillar });
  // Rows being edited get a draft; everything else is read straight from the store.
  const ensure = (entries: SeoEntry[]) => {
    const missing = entries.filter((entry) => !drafts[entry.key]);
    if (missing.length) drafts = { ...drafts, ...Object.fromEntries(missing.map((entry) => [entry.key, draftOf(entry)])) };
  };
  $: if (bulk) ensure(shown);
  const changeOf = (entry: SeoEntry, draft: Draft | undefined): SeoContentChange | null => {
    if (!draft) return null;
    const before = draftOf(entry);
    const change: SeoContentChange = { type: entry.page.type, id: entry.page.id };
    if (draft.title.trim() !== before.title) change.title = draft.title.trim();
    if (draft.description.trim() !== before.description) change.description = draft.description.trim();
    if (draft.keywords.join('\n') !== before.keywords.join('\n')) change.keywords = draft.keywords;
    if (draft.pillar !== before.pillar) change.is_pillar = draft.pillar;
    return Object.keys(change).length > 2 ? change : null;
  };
  $: changes = $suite.entries.map((entry) => changeOf(entry, drafts[entry.key])).filter((item): item is SeoContentChange => item !== null);

  const save = async (items: SeoContentChange[]) => {
    if (!items.length || saving) return;
    saving = true;
    try {
      const result = await saveContent(items);
      const bad = new Set(result.failed.map((item) => keyOf(item.type, item.id)));
      drafts = Object.fromEntries(Object.entries(drafts).filter(([key]) => bad.has(key)));
      if (bulk) ensure(shown);
      openRow = '';
      if (result.failed.length) toast(`${result.saved} saved, ${result.failed.length} not saved: ${result.failed[0].message}`, 'error');
      else toast(`${result.saved} ${result.saved === 1 ? 'page' : 'pages'} saved.`);
    } catch (cause) {
      toast(errorText(cause, 'The changes could not be saved.'), 'error');
    } finally {
      saving = false;
    }
  };
  const edit = (entry: SeoEntry) => { if (openRow === entry.key) { openRow = ''; return; } ensure([entry]); openRow = entry.key; };
  const discard = () => { drafts = {}; bulk = false; openRow = ''; };

  // ── CSV ─────────────────────────────────────────────────────────────────────
  const columns = ['type', 'id', 'name', 'address', 'score', 'focus_keywords', 'pillar', 'seo_title', 'seo_description'];
  const exportCsv = () => downloadCsv('goldfinch-seo.csv', [columns, ...filtered.map((entry) => {
    const own = draftOf(entry);
    return [entry.page.type, entry.page.id, entry.page.name, entry.page.path, entry.result.score ?? '', own.keywords.join(' | '), own.pillar ? 'yes' : 'no', own.title, own.description];
  })]);
  let fileInput: HTMLInputElement;
  let pending: { items: SeoContentChange[]; skipped: number; unknown: number } | null = null;
  const readFile = async (event: Event) => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const rows = csvRecords(await readCsvFile(file));
    if (!rows.length || !('type' in rows[0]) || !('id' in rows[0])) { toast('This file has no "type" and "id" columns. Export first, then change that file.', 'error'); return; }
    const byKey = new Map($suite.entries.map((entry) => [entry.key, entry]));
    const items: SeoContentChange[] = [];
    let skipped = 0, unknown = 0;
    for (const row of rows) {
      const entry = byKey.get(keyOf(row.type, row.id));
      if (!entry) { unknown += 1; continue; }
      const before = draftOf(entry);
      // A column missing from the file leaves that field alone.
      const change = changeOf(entry, {
        title: 'seo_title' in row ? row.seo_title : before.title,
        description: 'seo_description' in row ? row.seo_description : before.description,
        keywords: 'focus_keywords' in row ? [...new Set(row.focus_keywords.split('|').map((word) => word.trim()).filter(Boolean))].slice(0, 20) : before.keywords,
        pillar: 'pillar' in row ? /^(yes|true|1)$/i.test(row.pillar) : before.pillar
      });
      if (change) items.push(change); else skipped += 1;
    }
    pending = { items, skipped, unknown };
  };
  const runImport = async () => { if (!pending) return; const items = pending.items; pending = null; await save(items); };

  const control = 'h-10 rounded-md border border-ink/15 bg-surface px-3 text-sm text-ink outline-none focus:border-forest focus:ring-2 focus:ring-forest/15';
  const button = 'inline-flex h-10 items-center justify-center gap-2 rounded-md border border-ink/15 bg-surface px-3.5 text-sm text-ink hover:border-forest/40 disabled:opacity-50';
</script>

<svelte:head><title>SEO content</title></svelte:head>

{#if $suite.status === 'error'}
  <ErrorState message={$suite.error} />
{:else if $suite.status !== 'ready'}
  <LoadingState message="Reading every page…" />
{:else}
  <div class="grid grid-cols-2 gap-2.5 md:flex md:flex-wrap md:items-center">
    <input class={`${control} col-span-2 min-w-0 md:min-w-[200px] md:flex-1`} type="search" placeholder="Search name, address or keyword" aria-label="Search pages" bind:value={search} />
    <select class={control} bind:value={type} aria-label="Kind of page"><option value="all">All kinds</option>{#each SEO_TYPES as item}<option value={item}>{SEO_SPECS[item].label}</option>{/each}</select>
    <select class={control} bind:value={band} aria-label="Score"><option value="all">Any score</option>{#each Object.entries(BAND_LABELS) as [value, label]}<option {value}>{label}</option>{/each}</select>
    <select class={control} bind:value={state} aria-label="Status"><option value="live">Live</option><option value="draft">Not live</option><option value="all">Live and not live</option></select>
    <select class={control} bind:value={extra} aria-label="More filters"><option value="all">No other filter</option><option value="pillar">Pillar pages</option><option value="no-title">No SEO title</option><option value="no-description">No SEO description</option><option value="hidden">Hidden from Google</option></select>
  </div>

  <div class="flex flex-wrap items-center justify-between gap-3">
    <p class="text-sm text-ink/60" aria-live="polite">{filtered.length} {filtered.length === 1 ? 'page' : 'pages'}</p>
    <div class="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
      <select class={control} bind:value={sort} aria-label="Sort by"><option value="score">Lowest score first</option><option value="name">Name</option><option value="words">Fewest words first</option></select>
      <button type="button" class={button} on:click={() => (bulk ? discard() : (bulk = true))}><Pencil size={15} />{bulk ? 'Close bulk edit' : 'Bulk edit'}</button>
      <button type="button" class={button} on:click={exportCsv}><Download size={15} />Export CSV</button>
      <button type="button" class={button} on:click={() => fileInput.click()}><Upload size={15} />Import CSV</button>
      <input bind:this={fileInput} type="file" accept=".csv,text/csv" class="hidden" on:change={readFile} aria-label="CSV file" />
    </div>
  </div>

  {#if pending}
    <div class="flex flex-wrap items-center justify-between gap-4 rounded-[10px] border border-ink/10 bg-surface p-5 shadow-card" role="status">
      <p class="text-sm leading-6 text-ink/80">{pending.items.length} {pending.items.length === 1 ? 'page changes' : 'pages change'}, {pending.skipped} stay the same{pending.unknown ? `, ${pending.unknown} rows were not recognised` : ''}. Changed titles and descriptions go live at once.</p>
      <div class="flex gap-2"><button type="button" class={button} on:click={() => (pending = null)}>Cancel</button><button type="button" class="h-10 rounded-md bg-forest px-4 text-sm text-white hover:bg-deep-green disabled:opacity-50" disabled={!pending.items.length || saving} on:click={runImport}>Import {pending.items.length}</button></div>
    </div>
  {/if}

  <div class="overflow-x-auto rounded-[10px] border border-ink/10 bg-surface shadow-card">
    <table class={`w-full text-left text-sm ${bulk ? 'min-w-[1080px]' : 'md:min-w-[720px]'}`}>
      <thead class="border-b border-ink/10 text-[12px] text-ink/50">
        <tr>
          <th class="w-[72px] py-3 pl-5 font-normal">Score</th>
          <th class="px-3 py-3 font-normal">Page</th>
          {#if bulk}
            <th class="w-[26%] px-3 py-3 font-normal">Focus keywords</th><th class="w-[24%] px-3 py-3 font-normal">SEO title</th><th class="w-[28%] px-3 py-3 font-normal">SEO description</th>
          {:else}
            <th class="hidden px-3 py-3 font-normal md:table-cell">Focus keyword</th><th class="hidden px-3 py-3 font-normal md:table-cell">To improve</th><th class="hidden px-3 py-3 text-right font-normal md:table-cell">Words</th><th class="w-[56px] py-3 pr-5 md:w-[112px]"><span class="sr-only">Actions</span></th>
          {/if}
        </tr>
      </thead>
      <tbody>
        {#each shown as entry (entry.key)}
          <tr class="border-b border-ink/[0.07] align-top last:border-b-0">
            <td class="py-3.5 pl-5"><ScoreBadge score={entry.result.score} /></td>
            <td class="w-full max-w-0 px-3 py-3.5 md:w-auto md:max-w-[320px]">
              <a class="text-ink hover:text-forest" href={entry.page.editHref}>{entry.page.name}</a>
              <p class="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-ink/50"><span class="min-w-0 truncate">{entry.page.path}</span>{#if !entry.page.live}<span class="text-clay">{entry.page.status === 'published' ? 'Not public' : entry.page.status}</span>{:else if !entry.page.indexable}<span class="text-clay">Hidden from Google</span>{/if}</p>
              {#if !bulk}<p class="mt-1.5 text-[13px] leading-5 text-ink/65 md:hidden">{entry.keywords.length ? `${entry.keywords[0]}: ${topFixes(entry.result, 1)[0]?.label ?? 'nothing to fix'}` : 'Choose a focus keyword'}</p>{/if}
            </td>
            {#if bulk && drafts[entry.key]}
              <td class="px-3 py-3"><KeywordChips id={`kw-${entry.key}`} bind:keywords={drafts[entry.key].keywords} placeholder="Add a keyword" /></td>
              <td class="px-3 py-3"><input class={`${control} w-full`} bind:value={drafts[entry.key].title} placeholder={entry.page.title} aria-label={`SEO title for ${entry.page.name}`} maxlength="200" /></td>
              <td class="px-3 py-3"><textarea class="min-h-[64px] w-full rounded-md border border-ink/15 bg-surface px-3 py-2 text-[13px] leading-5 text-ink outline-none focus:border-forest focus:ring-2 focus:ring-forest/15" bind:value={drafts[entry.key].description} placeholder={entry.page.description} aria-label={`SEO description for ${entry.page.name}`} maxlength="400"></textarea></td>
            {:else if !bulk}
              <td class="hidden max-w-[220px] px-3 py-3.5 text-ink/80 md:table-cell">{#if entry.keywords.length}<span class="inline-flex items-center gap-1.5">{#if entry.isPillar}<Star size={13} class="shrink-0 fill-goldfinch-gold text-goldfinch-gold" aria-label="Pillar page" />{/if}{entry.keywords[0]}</span>{#if entry.keywords.length > 1}<span class="text-[12px] text-ink/50"> +{entry.keywords.length - 1}</span>{/if}{:else}<span class="text-ink/40">None</span>{/if}</td>
              <td class="hidden max-w-[300px] px-3 py-3.5 text-[13px] text-ink/60 md:table-cell">{entry.keywords.length ? topFixes(entry.result, 1)[0]?.label ?? '–' : 'Choose a focus keyword'}</td>
              <td class="hidden px-3 py-3.5 text-right tabular-nums text-ink/70 md:table-cell">{entry.result.stats.words.toLocaleString('en')}</td>
              <td class="py-2.5 pr-4"><div class="flex justify-end gap-1">
                {#if entry.page.live}<a class="hidden h-9 w-9 place-items-center rounded-md text-ink/50 hover:bg-ink/[0.05] hover:text-ink md:grid" href={entry.page.path} target="_blank" rel="noopener" aria-label={`View ${entry.page.name}`}><ExternalLink size={15} /></a>{/if}
                <button type="button" class="grid h-9 w-9 place-items-center rounded-md text-ink/50 hover:bg-ink/[0.05] hover:text-ink" aria-expanded={openRow === entry.key} aria-label={`Quick edit ${entry.page.name}`} on:click={() => edit(entry)}><ChevronDown size={17} class={`transition-transform ${openRow === entry.key ? 'rotate-180' : ''}`} /></button>
              </div></td>
            {/if}
          </tr>
          {#if !bulk && openRow === entry.key && drafts[entry.key]}
            <tr class="border-b border-ink/[0.07] bg-canvas/50"><td colspan="6" class="px-4 py-5 md:px-5">
              <div class="grid gap-4 lg:grid-cols-2">
                <div class="grid content-start gap-4">
                  <div class="grid gap-1.5"><label class="text-[13px] text-ink/60" for={`q-${entry.key}`}>Focus keywords</label><KeywordChips id={`q-${entry.key}`} bind:keywords={drafts[entry.key].keywords} /></div>
                  <label class="flex items-center gap-2.5 text-[13px] text-ink/80"><input type="checkbox" class="h-4 w-4 accent-forest" bind:checked={drafts[entry.key].pillar} /> Pillar page</label>
                </div>
                <div class="grid gap-4">
                  <label class="grid gap-1.5 text-[13px] text-ink/60"><span class="flex justify-between"><span>SEO title</span><span class="tabular-nums">{(drafts[entry.key].title || entry.page.title).length}/{TITLE_MAX_CHARS}</span></span><input class={control} bind:value={drafts[entry.key].title} placeholder={entry.page.title} maxlength="200" /></label>
                  <label class="grid gap-1.5 text-[13px] text-ink/60"><span class="flex justify-between"><span>SEO description</span><span class="tabular-nums">{(drafts[entry.key].description || entry.page.description).length}/{DESCRIPTION_MAX_CHARS}</span></span><textarea class="min-h-[80px] rounded-md border border-ink/15 bg-surface px-3 py-2 text-sm leading-6 text-ink outline-none focus:border-forest focus:ring-2 focus:ring-forest/15" bind:value={drafts[entry.key].description} placeholder={entry.page.description} maxlength="400"></textarea></label>
                </div>
              </div>
              <div class="mt-4 flex flex-wrap items-center gap-3">
                <button type="button" class="h-10 rounded-md bg-forest px-4 text-sm text-white hover:bg-deep-green disabled:opacity-50" disabled={saving || !changeOf(entry, drafts[entry.key])} on:click={() => { const change = changeOf(entry, drafts[entry.key]); if (change) void save([change]); }}>{saving ? 'Saving…' : 'Save'}</button>
                <a class="text-[13px] text-forest hover:underline" href={entry.page.editHref}>Open the full editor</a>
              </div>
            </td></tr>
          {/if}
        {:else}
          <tr><td colspan="6" class="px-5 py-12 text-center text-sm text-ink/55">No page matches these filters.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if filtered.length > shown.length}<button type="button" class={`${button} mx-auto`} on:click={() => (limit += 40)}>Show more</button>{/if}

  {#if bulk && changes.length}
    <div class="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-ink/10 bg-surface px-5 py-3 shadow-card-hover">
      <p class="text-sm text-ink/75">{changes.length} {changes.length === 1 ? 'page' : 'pages'} changed. Titles and descriptions go live at once.</p>
      <div class="flex gap-2"><button type="button" class={button} on:click={discard}>Discard</button><button type="button" class="h-10 rounded-md bg-forest px-4 text-sm text-white hover:bg-deep-green disabled:opacity-50" disabled={saving} on:click={() => save(changes)}>{saving ? 'Saving…' : 'Save all'}</button></div>
    </div>
  {/if}
{/if}
