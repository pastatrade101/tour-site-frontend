<script lang="ts">
  import { tick } from 'svelte';
  import { page } from '$app/stores';
  import { Braces, ChartLine, FileText, Image, LayoutDashboard, Link2, ScanSearch, Settings } from '@lucide/svelte';
  import ToastStack from '$lib/components/admin/ToastStack.svelte';
  import { dismissToast, toasts } from '$lib/components/admin/seo/SeoToast';
  import { suite } from '$lib/components/admin/seo/suite';

  const tabs = [
    { href: '/admin/seo', label: 'Overview', icon: LayoutDashboard },
    { href: '/admin/seo/content', label: 'Content', icon: FileText },
    { href: '/admin/seo/search', label: 'Search performance', icon: ChartLine },
    { href: '/admin/seo/links', label: 'Links', icon: Link2 },
    { href: '/admin/seo/analyzer', label: 'Analyzer', icon: ScanSearch },
    { href: '/admin/seo/schema', label: 'Schema', icon: Braces },
    { href: '/admin/seo/images', label: 'Images', icon: Image },
    { href: '/admin/seo/settings', label: 'Settings', icon: Settings }
  ];
  $: path = $page.url.pathname;

  /** On a phone the tabs scroll sideways: keep the open one in view, without moving the page. */
  const follow = (nav: HTMLElement, _path: string) => {
    const show = () => {
      const tab = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (tab) nav.scrollLeft = tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2;
    };
    show();
    return { update: () => void tick().then(show) };
  };
</script>

<ToastStack toasts={$toasts} on:dismiss={(event) => dismissToast(event.detail)} />

<div class="mx-auto grid w-full max-w-[1500px] grid-cols-1 gap-5">
  <nav use:follow={path} class="no-scrollbar relative -mx-1 flex gap-1 overflow-x-auto border-b border-ink/10 px-1" aria-label="SEO">
    {#each tabs as tab (tab.href)}
      <a href={tab.href} aria-current={path === tab.href ? 'page' : undefined} class={`relative flex shrink-0 items-center gap-2 whitespace-nowrap px-3 pb-3 pt-1 text-sm transition ${path === tab.href ? 'text-heading' : 'text-ink/55 hover:text-ink'}`}>
        <svelte:component this={tab.icon} size={16} />{tab.label}
        {#if path === tab.href}<span class="absolute inset-x-2 bottom-0 h-0.5 bg-goldfinch-gold"></span>{/if}
      </a>
    {/each}
  </nav>

  {#if !$suite.ready}
    <p class="rounded-[10px] border border-goldfinch-gold/40 bg-goldfinch-gold/[0.12] px-5 py-3.5 text-sm leading-6 text-ink" role="status">
      One step left: run <code class="text-[13px]">database/migrations/2026-12-11-seo-suite.sql</code> in Supabase. Until then nothing on these screens can be saved, except titles, descriptions and settings.
    </p>
  {/if}

  <slot />
</div>
