<script lang="ts">
  import { t } from '$lib/i18n/ui';
  import { onDestroy } from 'svelte';
  import { page } from '$app/stores';
  import { fly } from 'svelte/transition';
  import { ArrowUp } from '@lucide/svelte';
  import { publicSettings, settingBool } from '$lib/settings';

  // Show once the visitor has scrolled well past the hero.
  const THRESHOLD = 600;
  let visible = false;
  let scrollFrame = 0;
  // Settings → Floating buttons → "Show the back-to-top arrow" (shown when unset).
  $: enabled = settingBool($publicSettings, 'show_back_to_top', true);
  $: isTourDetail = /^(\/[a-z]{2})?\/tours\/[^/]+\/?$/.test($page.url.pathname);

  const onScroll = () => {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      const next = window.scrollY > THRESHOLD;
      if (next !== visible) visible = next;
    });
  };

  const toTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  onDestroy(() => scrollFrame && cancelAnimationFrame(scrollFrame));
</script>

<svelte:window on:scroll={onScroll} />

{#if visible && enabled}
  <button
    type="button"
    class={`back-to-top-fab package-aware-fab group fixed right-4 z-50 grid h-12 w-12 place-items-center rounded-full bg-goldfinch-gold text-heading shadow-[0_12px_34px_rgba(57,61,50,0.30)] transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/40 md:right-6 ${isTourDetail ? 'bottom-[5.75rem] lg:bottom-6' : 'bottom-5 md:bottom-6'}`}
    style="margin-bottom: calc(env(safe-area-inset-bottom) + var(--package-dock-space, 0px) + var(--wa-fab-space, 0px) + var(--compare-dock-space, 0px) + var(--chat-right-space, 0px) + var(--chat-stack-space, 0px)); margin-right: calc(var(--wa-fab-inset, 0px) + var(--chat-right-x, 0px));"
    aria-label={$t('ui.back_to_top')}
    title={$t('ui.back_to_top')}
    transition:fly={{ y: 14, duration: 180 }}
    on:click={toTop}
  >
    <span class="relative grid h-full w-full place-items-center rounded-full bg-goldfinch-gold">
      <ArrowUp size={20} strokeWidth={2.8} class="transition-transform group-hover:-translate-y-0.5" />
    </span>
  </button>
{/if}
