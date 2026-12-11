<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { Star, X } from '@lucide/svelte';

  /** Focus keywords. The first one is the main one and carries the star. */
  export let keywords: string[] = [];
  export let max = 20;
  export let id = 'focus-keywords';
  export let placeholder = 'Type a keyword and press Enter';

  const dispatch = createEventDispatcher<{ change: string[] }>();
  let draft = '';

  const set = (next: string[]) => { keywords = next; dispatch('change', next); };
  const add = (text: string) => {
    const parts = text.split(/[,\n;]/).map((part) => part.replace(/\s+/g, ' ').trim().slice(0, 100)).filter(Boolean);
    const next = [...keywords];
    for (const part of parts) if (next.length < max && !next.some((item) => item.toLowerCase() === part.toLowerCase())) next.push(part);
    draft = '';
    if (next.length !== keywords.length) set(next);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ',') {
      // Enter must never submit the form this sits in.
      event.preventDefault();
      add(draft);
    } else if (event.key === 'Backspace' && !draft && keywords.length) {
      set(keywords.slice(0, -1));
    }
  };
  const makeMain = (keyword: string) => set([keyword, ...keywords.filter((item) => item !== keyword)]);
</script>

<!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
<div class="flex min-h-11 flex-wrap items-center gap-1.5 rounded-md border border-ink/15 bg-surface px-2 py-1.5 transition focus-within:border-forest focus-within:ring-2 focus-within:ring-forest/15" on:click={(event) => { if (event.target === event.currentTarget) document.getElementById(id)?.focus(); }}>
  {#each keywords as keyword, index (keyword)}
    <span class={`inline-flex max-w-full items-center gap-1 rounded-md py-1 pl-1.5 pr-1 text-[13px] ${index === 0 ? 'bg-forest text-white' : 'bg-ink/[0.06] text-ink/80'}`}>
      {#if index === 0}
        <Star size={13} class="shrink-0 fill-goldfinch-gold text-goldfinch-gold" aria-label="Main keyword" />
      {:else}
        <button type="button" class="shrink-0 rounded text-ink/35 hover:text-forest" title="Make this the main keyword" aria-label={`Make ${keyword} the main keyword`} on:click={() => makeMain(keyword)}><Star size={13} /></button>
      {/if}
      <span class="min-w-0 [overflow-wrap:anywhere]">{keyword}</span>
      <button type="button" class={`shrink-0 rounded p-0.5 ${index === 0 ? 'hover:bg-white/15' : 'hover:bg-ink/10'}`} aria-label={`Remove ${keyword}`} on:click={() => set(keywords.filter((item) => item !== keyword))}><X size={12} /></button>
    </span>
  {/each}
  <input
    {id}
    class="h-7 min-w-[150px] flex-1 bg-transparent px-1 text-[13px] text-ink outline-none placeholder:text-ink/40"
    bind:value={draft}
    placeholder={keywords.length ? 'Add another' : placeholder}
    autocomplete="off"
    maxlength="300"
    on:keydown={onKey}
    on:paste={(event) => { const text = event.clipboardData?.getData('text') ?? ''; if (/[,\n;]/.test(text)) { event.preventDefault(); add(text); } }}
    on:blur={() => draft.trim() && add(draft)}
  />
</div>
