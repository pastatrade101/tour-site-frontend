<script lang="ts">
  import { onMount } from 'svelte';
  import { Download } from '@lucide/svelte';
  import { api } from '$lib/api/client';
  import { imgUrl } from '$lib/img';
  import ErrorState from '$lib/components/public/ErrorState.svelte';
  import LoadingState from '$lib/components/public/LoadingState.svelte';
  import { toast } from '$lib/components/admin/seo/SeoToast';
  import { errorText, numbers } from '$lib/components/admin/seo/suite';
  import { ALT_MAX, fillAlt, isPlaceholderAlt, replaceAlt } from '$lib/altText';
  import { downloadCsv } from '$lib/csv';
  import type { SeoImage } from '$lib/seoTypes';

  const sources: Record<string, string> = { tour_images: 'Tour galleries', lodge_images: 'Lodge galleries', gallery_images: 'Website gallery', blog_posts: 'Journal main photos' };
  let images: SeoImage[] | null = null;
  let error = '';
  let source = 'all';
  let filter: 'missing' | 'placeholder' | 'short' | 'changed' | 'all' = 'missing';
  let search = '';
  let limit = 30;
  let drafts: Record<string, string> = {};
  let saving = false;
  let pattern = '%caption%';
  let find = '';
  let replacement = '';

  const key = (image: SeoImage) => `${image.source}:${image.id}`;
  const load = async () => { try { images = (await api.seo.images()).data; error = ''; } catch (cause) { error = errorText(cause, 'The photos could not be loaded.'); } };
  onMount(load);

  const isShort = (alt: string) => alt.trim().length > 0 && alt.trim().split(/\s+/).length < 3;
  $: all = images ?? [];
  $: missing = all.filter((image) => !image.alt.trim()).length;
  $: placeholders = all.filter((image) => isPlaceholderAlt(image.alt, image.owner)).length;
  $: changed = all.filter((image) => drafts[key(image)] !== undefined && drafts[key(image)].trim() !== image.alt.trim());
  $: changedKeys = new Set(changed.map(key));
  /** Every photo the first menu and the search leave, whatever its description. */
  $: inScope = all.filter((image) => source === 'all' || image.source === source)
    .filter((image) => `${image.owner} ${image.alt} ${image.caption}`.toLowerCase().includes(search.trim().toLowerCase()));
  $: filtered = inScope.filter((image) => filter === 'all' || (filter === 'missing' ? !image.alt.trim() : filter === 'placeholder' ? isPlaceholderAlt(image.alt, image.owner) : filter === 'short' ? isShort(image.alt) : changedKeys.has(key(image))));
  $: shown = filtered.slice(0, limit);
  $: void [source, filter, search], (limit = 30);

  const fill = () => {
    let count = 0;
    const next = { ...drafts };
    for (const image of filtered) {
      if (image.alt.trim() || next[key(image)]?.trim()) continue;
      // A pattern that needs a caption skips photos without one: an empty description helps nobody.
      const text = fillAlt(pattern, image);
      if (text) { next[key(image)] = text; count += 1; }
    }
    drafts = next;
    toast(count ? `${count} photos filled in. Read them before you save.` : 'No photo in this list has the text this pattern needs.', count ? 'success' : 'error');
  };
  const replaceAll = () => {
    let count = 0;
    const next = { ...drafts };
    for (const image of inScope) {
      const text = replaceAlt(next[key(image)] ?? image.alt, find, replacement);
      if (text) { next[key(image)] = text; count += 1; }
    }
    if (!count) { toast(`No description here contains “${find.trim()}”.`, 'error'); return; }
    drafts = next;
    filter = 'changed';
    toast(`${count} ${count === 1 ? 'description' : 'descriptions'} changed. Read them before you save.`);
  };
  const save = async () => {
    saving = true;
    try {
      let saved = 0, failed = 0;
      for (let start = 0; start < changed.length; start += 400) { const { data } = await api.seo.saveImages(changed.slice(start, start + 400).map((image) => ({ source: image.source, id: image.id, alt: drafts[key(image)].trim() }))); saved += data.saved; failed += data.failed; }
      drafts = {};
      if (filter === 'changed') filter = 'all';
      await load();
      toast(failed ? `${saved} saved, ${failed} not saved. Your role may not edit those.` : `${saved} descriptions saved.`, failed ? 'error' : 'success');
    } catch (cause) { toast(errorText(cause, 'The descriptions could not be saved.'), 'error'); } finally { saving = false; }
  };
  const control = 'h-10 rounded-md border border-ink/15 bg-surface px-3 text-sm text-ink outline-none focus:border-forest focus:ring-2 focus:ring-forest/15';
  const button = 'inline-flex h-10 items-center gap-2 rounded-md border border-ink/15 bg-surface px-3.5 text-sm text-ink hover:border-forest/40 disabled:opacity-50';
</script>

<svelte:head><title>SEO images</title></svelte:head>

{#if error && !images}<ErrorState message={error} />
{:else if !images}<LoadingState message="Loading photos…" />
{:else}
  <div class="grid grid-cols-2 gap-2.5 md:flex md:flex-wrap md:items-center">
    <input class={`${control} col-span-2 min-w-0 md:min-w-[200px] md:flex-1`} type="search" placeholder="Search page, caption or description" aria-label="Search photos" bind:value={search} />
    <select class={control} bind:value={source} aria-label="Where the photo is used"><option value="all">All photos</option>{#each Object.entries(sources) as [value, label]}<option {value}>{label}</option>{/each}</select>
    <select class={control} bind:value={filter} aria-label="Filter"><option value="missing">No description</option><option value="placeholder">Only a name or number</option><option value="short">Fewer than 3 words</option><option value="changed">Changed, not saved</option><option value="all">All</option></select>
    <button type="button" class={`${button} col-span-2 justify-center`} on:click={() => downloadCsv('goldfinch-photos.csv', [['used_in', 'page', 'photo', 'description', 'caption'], ...filtered.map((image) => [sources[image.source], image.owner, image.url, image.alt, image.caption])])}><Download size={15} />CSV</button>
  </div>
  <div class="grid gap-3">
    <p class="text-sm text-ink/60">{numbers(all.length)} photos: {numbers(missing)} without a description, {numbers(placeholders)} with only a name or number.{filtered.length !== missing || filter !== 'missing' ? ` ${numbers(filtered.length)} in this list.` : ''}</p>
    <div class="flex flex-wrap gap-x-6 gap-y-2.5">
    <form class="flex w-full items-center gap-2 sm:w-auto" on:submit|preventDefault={fill}><label class="shrink-0 text-[13px] text-ink/60" for="alt-pattern">Fill empty ones with</label><select id="alt-pattern" class={`${control} min-w-0 flex-1`} bind:value={pattern}><option value="%caption%">Caption</option><option value="%caption%, %name%">Caption, page name</option><option value="%name%">Page name</option></select><button type="submit" class={button}>Fill</button></form>
    <form class="flex w-full items-center gap-2 sm:w-auto" on:submit|preventDefault={replaceAll}><input class={`${control} min-w-0 flex-1 sm:w-[150px] sm:flex-none`} bind:value={find} placeholder="Find" aria-label="Words to find in descriptions" /><input class={`${control} min-w-0 flex-1 sm:w-[150px] sm:flex-none`} bind:value={replacement} placeholder="Replace with" aria-label="Replace them with" /><button type="submit" class={button} disabled={!find.trim()}>Replace</button></form>
    </div>
  </div>
  <ul class="grid grid-cols-1 gap-x-6 rounded-[10px] border border-ink/10 bg-surface px-5 shadow-card xl:grid-cols-2">
    {#each shown as image (key(image))}
      <li class="flex min-w-0 gap-4 border-b border-ink/[0.07] py-4">
        <img class="h-[72px] w-[104px] shrink-0 rounded-md bg-sand/50 object-cover" src={imgUrl(image.url, 240)} alt="" loading="lazy" />
        <div class="min-w-0 flex-1"><p class="truncate text-[13px] text-ink/60">{image.owner || 'No page name'} · {sources[image.source]}</p>
          <input class={`${control} mt-1.5 w-full`} value={drafts[key(image)] ?? image.alt} on:input={(event) => (drafts = { ...drafts, [key(image)]: event.currentTarget.value })} placeholder="What the photo shows, e.g. lioness and two cubs in tall grass" aria-label={`Description of a photo in ${image.owner}`} maxlength={ALT_MAX} />
          {#if image.caption}<p class="mt-1 truncate text-[12px] text-ink/45">Caption: {image.caption}</p>{/if}</div>
      </li>
    {:else}<li class="py-12 text-center text-sm text-ink/55 xl:col-span-2">{filter === 'missing' ? 'Every photo here has a description.' : 'No photo matches.'}</li>{/each}
  </ul>
  {#if filtered.length > limit}<button type="button" class={`${button} mx-auto`} on:click={() => (limit += 30)}>Show more</button>{/if}
  {#if changed.length}<div class="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-ink/10 bg-surface px-5 py-3 shadow-card-hover"><p class="text-sm text-ink/75">{changed.length} {changed.length === 1 ? 'description' : 'descriptions'} changed</p><div class="flex gap-2"><button type="button" class={button} on:click={() => (drafts = {})}>Discard</button><button type="button" class="h-10 rounded-md bg-forest px-4 text-sm text-white hover:bg-deep-green disabled:opacity-50" disabled={saving} on:click={save}>{saving ? 'Saving…' : 'Save all'}</button></div></div>{/if}
{/if}
