<script lang="ts">
  import type { ArrowRight } from '@lucide/svelte';

  // Onboarding empty state: says what will appear here and how to make it happen,
  // instead of a blank "No data yet" box. `icon` is any Lucide icon component.
  export let icon: typeof ArrowRight;
  export let title: string;
  export let description = '';
  export let hint = '';
  export let minHeight = 220;
</script>

<div
  class="grid place-items-center gap-2.5 rounded-xl bg-ink/[0.035] px-6 py-8 text-center"
  style={`min-height:${minHeight}px`}
>
  <span class="inline-flex text-ink/30" aria-hidden="true">
    <svelte:component this={icon} size={22} strokeWidth={1.8} />
  </span>
  <p class="text-sm font-medium text-ink/75">{title}</p>
  {#if description}<p class="max-w-sm text-xs leading-5 text-ink/55">{description}</p>{/if}
  {#if hint}
    <p class="mt-0.5 inline-flex items-center gap-1.5 rounded-full bg-goldfinch-gold/12 px-3 py-1 text-[11px] font-medium text-clay">
      <span aria-hidden="true">💡</span> {hint}
    </p>
  {/if}
</div>
