<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { Component } from 'svelte';
  import AdminButton from './AdminButton.svelte';

  export let actionLabel = '';
  export let actionIcon: Component | null = null;
  export let description = '';
  export let eyebrow = 'Admin CMS';
  export let secondaryLabel = '';
  export let title = '';

  const dispatch = createEventDispatcher<{ action: void; secondary: void }>();
</script>

<section class="rounded-[10px] border border-ink/10 bg-surface p-5 shadow-card sm:p-6" data-guide="page-header">
  <div class="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
    <div class="min-w-0 max-w-3xl">
      <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-forest/70">{eyebrow}</p>
      <h1 class="mt-2 text-2xl font-bold tracking-normal text-ink sm:text-3xl">{title}</h1>
      {#if description}
        <p class="mt-2 max-w-2xl text-sm leading-6 text-ink/62" data-guide="page-description">{description}</p>
      {/if}
    </div>

    {#if actionLabel || secondaryLabel}
      <!-- Never squeezed by a long description: the labels stay on one line. -->
      <div class="flex shrink-0 flex-wrap gap-3" data-guide="page-actions">
        {#if secondaryLabel}
          <AdminButton variant="secondary" className="whitespace-nowrap" on:click={() => dispatch('secondary')}>{secondaryLabel}</AdminButton>
        {/if}
        {#if actionLabel}
          <AdminButton className="whitespace-nowrap" on:click={() => dispatch('action')}>
            {#if actionIcon}
              <svelte:component this={actionIcon} size={17} />
            {/if}
            {actionLabel}
          </AdminButton>
        {/if}
      </div>
    {/if}
  </div>
</section>
