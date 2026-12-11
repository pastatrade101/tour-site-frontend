<script lang="ts">
  /** How Google draws the result. Fixed Google colours on purpose: it is a picture of another site. */
  export let title = '';
  export let description = '';
  export let path = '';
  export let siteHost = 'goldfinch-adventures.com';
  export let mobile = false;
  export let keyword = '';

  $: crumbs = path.split('/').filter(Boolean).join(' › ');
  // The searched words are bold in Google's description.
  $: parts = (() => {
    const words = keyword.trim().split(/\s+/).filter((word) => word.length > 2).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!words.length || !description) return [{ text: description, hit: false }];
    return description.split(new RegExp(`\\b(${words.join('|')})\\b`, 'gi')).map((text, index) => ({ text, hit: index % 2 === 1 }));
  })();
</script>

<div class={`rounded-[8px] border border-black/10 bg-white p-4 font-[Arial,Helvetica,sans-serif] ${mobile ? 'mx-auto max-w-[380px]' : ''}`}>
  <div class="flex items-center gap-2.5">
    <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-black/10 bg-[#f1f3f4] text-[11px] text-[#4d5156]">G</span>
    <div class="min-w-0 leading-tight">
      <p class="truncate text-[14px] text-[#202124]">Goldfinch Adventures</p>
      <p class="truncate text-[12px] text-[#4d5156]">https://{siteHost}{crumbs ? ` › ${crumbs}` : ''}</p>
    </div>
  </div>
  <p class={`mt-2 text-[#1a0dab] ${mobile ? 'line-clamp-2 text-[18px] leading-[1.35]' : 'overflow-hidden text-ellipsis whitespace-nowrap text-[20px] leading-[1.3]'}`}>{title || 'Untitled'}</p>
  <p class={`mt-1 text-[14px] leading-[1.58] text-[#4d5156] ${mobile ? 'line-clamp-3' : 'line-clamp-2'}`}>
    {#if description}{#each parts as part}{#if part.hit}<b>{part.text}</b>{:else}{part.text}{/if}{/each}{:else}Google writes its own text from the page when there is no description.{/if}
  </p>
</div>
