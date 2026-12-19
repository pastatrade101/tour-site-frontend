<script lang="ts">
  /**
   * The Guide button in the CMS top bar: a tour of the page you are on, the
   * CMS basics tour, and every other page you can open, with ticks for the
   * ones already taken. The basics tour starts by itself once, the first time
   * someone opens the CMS in this browser. While a pop-up form is open (it
   * covers this button), a "Guide me through this form" button offers that
   * form's own tour. driver.js loads only when a tour starts (guide-run.ts).
   */
  import { afterNavigate, goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import { fly, scale } from 'svelte/transition';
  import { Check, ChevronRight, LifeBuoy, Play, RotateCcw } from '@lucide/svelte';
  import { groups } from '$lib/admin-navigation';
  import { adminSession, can } from '$lib/admin-session';
  import { FORM_SUFFIX, PAGE_GUIDES, WELCOME_KEY, markDone, pageKey, readDone, resetDone, setPending, takePending } from '$lib/admin/guide/guide-data';
  import { openFormPanel } from '$lib/admin/guide/guide-dom';

  /** The page's name, as the top bar shows it. */
  export let title = '';

  const OFFERED = 'welcome:offered';
  let open = false;
  let running = false;
  let done = new Set<string>();
  let loadedFor: string | null = null;
  let formOpen = false;

  $: user = $adminSession?.sub ?? '';
  $: currentKey = pageKey($page.url.pathname);
  $: currentName = PAGE_GUIDES[currentKey]?.title ?? title;
  $: formKey = `${currentKey}${FORM_SUFFIX}`;
  $: visibleGroups = groups
    .map((group) => ({ label: group.label, links: group.links.filter((link) => !link.inactivePlaceholder && $can(link.permission)) }))
    .filter((group) => group.links.length > 0);
  $: pageKeys = visibleGroups.flatMap((group) => group.links.map((link) => link.href));
  $: explored = pageKeys.filter((key) => done.has(key)).length;
  $: progress = pageKeys.length ? Math.round((explored / pageKeys.length) * 100) : 0;

  const start = async (key: string) => {
    open = false;
    if (running) return;
    running = true;
    try {
      const { runTour } = await import('$lib/admin/guide/guide-run');
      const started = await runTour(key, (finished) => {
        running = false;
        if (finished) done = markDone(user, key);
      });
      if (!started) running = false;
    } catch {
      running = false;
    }
  };

  /** Another page's tour: open the page, then start its tour there. */
  const openTour = async (href: string) => {
    const key = pageKey(href);
    if (key === currentKey) return start(key);
    open = false;
    setPending(key);
    await goto(href);
  };

  /**
   * Moves the form button's holder to <body>: inside the top bar it would sit
   * in the bar's layer, under the pop-up form it is meant to float above.
   */
  const toBody = (node: HTMLElement) => {
    document.body.append(node);
    return { destroy: () => node.remove() };
  };

  const reset = () => {
    done = resetDone(user);
    done = markDone(user, OFFERED);
  };

  // Progress is per person; the first visit gets the basics tour once.
  $: if (user && loadedFor !== user) {
    loadedFor = user;
    done = readDone(user);
    if (!done.has(WELCOME_KEY) && !done.has(OFFERED)) {
      done = markDone(user, OFFERED);
      setTimeout(() => void start(WELCOME_KEY), 900);
    }
  }

  afterNavigate(() => {
    const pending = takePending();
    if (pending && pending === pageKey(window.location.pathname)) void start(pending);
  });

  onMount(() => {
    const close = () => (open = false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') open = false;
    };
    document.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    // Notice pop-up forms opening and closing (checked once per frame at most).
    let queued = 0;
    const check = () => {
      queued = 0;
      formOpen = !!openFormPanel();
    };
    const observer = new MutationObserver(() => {
      if (!queued) queued = requestAnimationFrame(check);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      document.removeEventListener('click', close);
      document.removeEventListener('keydown', onKey);
      observer.disconnect();
      if (queued) cancelAnimationFrame(queued);
    };
  });
</script>

<!-- On phones the panel hangs from the full-width top bar; from sm up, from this button. -->
<div class="sm:relative">
  <button
    class="relative inline-flex h-11 items-center gap-2 rounded-2xl border border-ink/10 bg-surface px-3 text-sm font-medium text-ink/75 shadow-sm transition hover:border-goldfinch-gold/40 hover:bg-sand hover:text-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/30"
    type="button"
    data-guide="guide-button"
    aria-haspopup="dialog"
    aria-expanded={open}
    title="Guided tours"
    on:click|stopPropagation={() => (open = !open)}
  >
    <LifeBuoy size={18} />
    <span class="hidden sm:inline">Guide</span>
    {#if user && !done.has(currentKey)}
      <span class="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-goldfinch-gold ring-2 ring-surface" aria-hidden="true"></span>
      <span class="sr-only">(this page has a tour you have not taken)</span>
    {/if}
  </button>

  {#if open}
    <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions -->
    <div
      class="absolute inset-x-3 top-[calc(100%+0.5rem)] z-50 overflow-hidden sm:inset-x-auto sm:right-0 sm:top-[calc(100%+0.75rem)] sm:w-[23rem] rounded-[12px] border border-ink/10 bg-surface shadow-[0_28px_80px_-20px_rgba(12,21,16,0.45)]"
      role="dialog"
      tabindex="-1"
      aria-label="Guided tours"
      transition:scale={{ duration: 140, start: 0.97 }}
      on:click|stopPropagation
    >
      <div class="bg-gradient-to-br from-deep-green via-forest to-deep-green px-5 pb-4 pt-4 text-white">
        <p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-goldfinch-gold">Guided tours</p>
        <p class="mt-1 text-[15px] font-medium leading-snug">Learn the CMS, one page at a time</p>
        <div class="mt-3 flex items-center gap-3">
          <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
            <div class="h-full rounded-full bg-goldfinch-gold transition-[width] duration-500" style={`width:${progress}%`}></div>
          </div>
          <span class="shrink-0 text-xs tabular-nums text-white/70">{explored} of {pageKeys.length} pages</span>
        </div>
      </div>

      <div class="grid gap-2 p-3">
        <button
          class="group flex items-center gap-3 rounded-[10px] bg-forest px-3.5 py-3 text-left text-white shadow-sm transition hover:bg-deep-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/30 focus-visible:ring-offset-2"
          type="button"
          on:click={() => start(currentKey)}
        >
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 transition group-hover:bg-goldfinch-gold group-hover:text-heading">
            <Play size={15} class="translate-x-px" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-medium">Tour this page</span>
            <span class="block truncate text-xs text-white/70">{currentName}</span>
          </span>
          {#if done.has(currentKey)}
            <Check size={16} class="shrink-0 text-goldfinch-gold" />
          {/if}
        </button>

        <button
          class="flex items-center gap-3 rounded-[10px] border border-ink/10 px-3.5 py-3 text-left transition hover:border-forest/25 hover:bg-sand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/25"
          type="button"
          on:click={() => start(WELCOME_KEY)}
        >
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sand/70 text-forest">
            <LifeBuoy size={16} />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-medium text-ink">CMS basics</span>
            <span class="block truncate text-xs text-ink/55">The menu, search, and your account</span>
          </span>
          {#if done.has(WELCOME_KEY)}
            <Check size={16} class="shrink-0 text-forest" />
          {/if}
        </button>
      </div>

      <div class="border-t border-ink/[0.07] px-3 pb-2 pt-3">
        <p class="px-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">Explore other pages</p>
        <div class="mt-1 max-h-[min(42vh,340px)] overflow-y-auto pr-1 [scrollbar-width:thin]">
          {#each visibleGroups as group (group.label)}
            <p class="px-2 pb-1 pt-3 text-[10px] font-medium uppercase tracking-[0.14em] text-ink/40">{group.label}</p>
            {#each group.links as link (link.href)}
              {@const Icon = link.icon}
              <button
                class={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/25 ${
                  link.href === currentKey ? 'bg-sand/50 text-ink' : 'text-ink/75 hover:bg-sand/40 hover:text-ink'
                }`}
                type="button"
                on:click={() => openTour(link.href)}
              >
                <span class="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-sand/60 text-forest">
                  <Icon size={15} />
                </span>
                <span class="min-w-0 flex-1 truncate">{link.label}</span>
                {#if done.has(link.href)}
                  <Check size={15} class="shrink-0 text-forest" aria-label="Taken" />
                {:else}
                  <ChevronRight size={15} class="shrink-0 text-ink/30" />
                {/if}
              </button>
            {/each}
          {/each}
        </div>
      </div>

      <div class="flex items-center justify-between gap-3 border-t border-ink/[0.07] px-5 py-3 text-xs text-ink/50">
        <span class="hidden sm:inline">During a tour, use ← → and Esc.</span>
        <span class="sm:hidden">Tap Next to move on.</span>
        <button class="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 transition hover:bg-sand/50 hover:text-ink" type="button" on:click={reset}>
          <RotateCcw size={13} />
          Start over
        </button>
      </div>
    </div>
  {/if}
</div>

<div use:toBody>
{#if formOpen && !running}
  <button
    class="fixed bottom-4 left-4 z-[80] inline-flex h-11 items-center gap-2 rounded-full border border-ink/10 bg-surface pl-3 pr-4 text-sm font-medium text-ink shadow-[0_16px_40px_-12px_rgba(12,21,16,0.45)] transition hover:border-goldfinch-gold/50 hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/30"
    type="button"
    data-guide="form-guide-button"
    transition:fly={{ y: 12, duration: 260 }}
    on:click|stopPropagation={() => start(formKey)}
  >
    <span class="relative grid h-7 w-7 place-items-center rounded-full bg-forest text-surface">
      <LifeBuoy size={15} />
      {#if user && !done.has(formKey)}
        <span class="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-goldfinch-gold ring-2 ring-surface" aria-hidden="true"></span>
      {/if}
    </span>
    <span class="sm:hidden">Form guide</span>
    <span class="hidden sm:inline">Guide me through this form</span>
  </button>
{/if}
</div>
