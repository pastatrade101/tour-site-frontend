<script lang="ts">
  import { createEventDispatcher, onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { Monitor, Smartphone, X } from '@lucide/svelte';
  import { DESCRIPTION_MAX_CHARS, TITLE_MAX_PX } from '$lib/seoPreview';
  import SnippetPreview from './SnippetPreview.svelte';
  import { portal, titleWidth } from './portal';

  /** Own fields; empty means the page falls back to its own text. */
  export let title = '';
  export let description = '';
  /** What the page outputs with the fields above. */
  export let shownTitle = '';
  export let shownDescription = '';
  export let path = '';
  export let siteHost = 'goldfinch-adventures.com';
  export let keyword = '';

  const dispatch = createEventDispatcher<{ close: void }>();
  let mobile = false;
  let panel: HTMLDivElement;
  onMount(() => { const before = document.activeElement as HTMLElement | null; panel?.querySelector<HTMLInputElement>('input')?.focus(); return () => before?.focus?.(); });

  $: px = titleWidth(shownTitle) ?? 0;
  $: titleOver = px > TITLE_MAX_PX;
  $: length = (description.trim() || shownDescription).length;
  $: descriptionOver = length > DESCRIPTION_MAX_CHARS;
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { event.stopPropagation(); dispatch('close'); }
    // Enter in the title must not submit the editor's form.
    if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT') event.preventDefault();
  };
  const field = 'w-full rounded-md border border-ink/15 bg-surface px-3 text-sm text-ink outline-none transition focus:border-forest focus:ring-2 focus:ring-forest/15';
</script>

<!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions a11y_no_noninteractive_element_interactions -->
<div use:portal data-seo-layer class="fixed inset-0 z-[230] grid place-items-center bg-black/50 p-3 font-admin text-ink sm:p-6" transition:fade={{ duration: 120 }} on:click|self={() => dispatch('close')} on:keydown={onKey}>
  <div bind:this={panel} class="flex max-h-[92dvh] w-full max-w-[720px] flex-col overflow-hidden rounded-[10px] bg-surface shadow-[0_24px_80px_rgba(0,0,0,0.28)]" role="dialog" aria-modal="true" aria-labelledby="snippet-title">
    <header class="flex items-center justify-between gap-4 border-b border-ink/10 px-5 py-4">
      <h2 id="snippet-title" class="text-lg text-heading">Edit snippet</h2>
      <div class="flex items-center gap-2">
        <div class="flex rounded-md border border-ink/12 p-0.5" role="group" aria-label="Preview size">
          <button type="button" class={`grid h-8 w-9 place-items-center rounded ${mobile ? 'text-ink/50' : 'bg-forest text-white'}`} aria-pressed={!mobile} aria-label="Computer" on:click={() => (mobile = false)}><Monitor size={16} /></button>
          <button type="button" class={`grid h-8 w-9 place-items-center rounded ${mobile ? 'bg-forest text-white' : 'text-ink/50'}`} aria-pressed={mobile} aria-label="Phone" on:click={() => (mobile = true)}><Smartphone size={16} /></button>
        </div>
        <button type="button" class="grid h-9 w-9 place-items-center rounded-md text-ink/55 hover:bg-ink/[0.05]" aria-label="Close" on:click={() => dispatch('close')}><X size={18} /></button>
      </div>
    </header>
    <div class="grid gap-5 overflow-y-auto p-5">
      <SnippetPreview title={shownTitle} description={shownDescription} {path} {siteHost} {mobile} {keyword} />
      <label class="grid gap-1.5">
        <span class="flex items-baseline justify-between gap-3 text-[13px] text-ink/65"><span>Title</span><span class={`tabular-nums ${titleOver ? 'text-clay' : 'text-ink/50'}`}>{shownTitle.length} characters, {Math.round(px)} of {TITLE_MAX_PX}px</span></span>
        <input class={`h-11 ${field}`} bind:value={title} placeholder={shownTitle} maxlength="200" />
        <span class="h-1 overflow-hidden rounded-full bg-ink/10" aria-hidden="true"><span class={`block h-full rounded-full transition-all ${titleOver ? 'bg-clay' : 'bg-emerald-600'}`} style={`width:${Math.min(100, (px / TITLE_MAX_PX) * 100)}%`}></span></span>
      </label>
      <label class="grid gap-1.5">
        <span class="flex items-baseline justify-between gap-3 text-[13px] text-ink/65"><span>Description</span><span class={`tabular-nums ${descriptionOver ? 'text-clay' : 'text-ink/50'}`}>{length} of {DESCRIPTION_MAX_CHARS}</span></span>
        <textarea class={`min-h-[92px] py-2.5 leading-6 ${field}`} bind:value={description} placeholder={shownDescription || 'Say what the visitor gets on this page.'} maxlength="400"></textarea>
        <span class="h-1 overflow-hidden rounded-full bg-ink/10" aria-hidden="true"><span class={`block h-full rounded-full transition-all ${descriptionOver ? 'bg-clay' : 'bg-emerald-600'}`} style={`width:${Math.min(100, (length / DESCRIPTION_MAX_CHARS) * 100)}%`}></span></span>
      </label>
      <p class="text-[12px] leading-5 text-ink/50">Leave a field empty to use the page's own text, shown in grey. Changes go live when you save the page.</p>
    </div>
    <footer class="flex justify-end border-t border-ink/10 px-5 py-3">
      <button type="button" class="h-10 rounded-md bg-forest px-5 text-sm text-white hover:bg-deep-green" on:click={() => dispatch('close')}>Done</button>
    </footer>
  </div>
</div>
