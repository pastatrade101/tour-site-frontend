<script lang="ts">
  import { page } from '$app/stores';
  import { onMount, type Component } from 'svelte';
  import { slide } from 'svelte/transition';
  import {
    Bot,
    CalendarDays,
    CalendarRange,
    ChevronDown,
    ChevronLeft,
    CircleDollarSign,
    CircleHelp,
    ClipboardList,
    Compass,
    GitCompare,
    LayoutTemplate,
    Heart,
    CreditCard,
    FileText,
    FolderTree,
    Gauge,
    Globe,
    Home,
    Hotel,
    Image,
    Images,
    LayoutDashboard,
    ChartColumnBig,
    Plug,
    ListCheck,
    Mail,
    Map,
    MapPin,
    MessageCircle,
    MessageCircleHeart,
    Newspaper,
    Palette,
    Plane,
    Route,
    ScrollText,
    Search,
    Settings,
    ShieldCheck,
    Signpost,
    Star,
    Tags,
    TriangleAlert,
    Upload,
    Users,
    Waypoints,
    X
  } from '@lucide/svelte';
  import { brand } from '$lib/brand';

  export let collapsed = false;
  export let currentPath = '/admin';
  export let mobileOpen = false;
  export let onCloseMobile: () => void = () => {};
  export let onToggleDesktop: () => void = () => {};

  type NavLink = {
    exact?: boolean;
    href: string;
    icon: Component;
    inactivePlaceholder?: boolean;
    label: string;
  };

  type NavGroup = {
    label: string;
    links: NavLink[];
  };

  const groups: NavGroup[] = [
    { label: 'Dashboard', links: [{ href: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true }, { href: '/admin/analytics', label: 'Analytics', icon: ChartColumnBig }, { href: '/admin/attribution', label: 'Attribution', icon: Waypoints }] },
    {
      label: 'Tour Management',
      links: [
        { href: '/admin/tours', label: 'Tours', icon: Map, exact: true },
        { href: '/admin/categories', label: 'Categories', icon: Tags },
        { href: '/admin/destinations', label: 'Destinations', icon: MapPin },
        { href: '/admin/lodges', label: 'Lodges & Camps', icon: Hotel },
        { href: '/admin/specialists', label: 'Tour Specialists', icon: Users },
        { href: '/admin/activities', label: 'Activities', icon: Compass },
        { href: '/admin/trip-points', label: 'Start & End Points', icon: Plane },
        { href: '/admin/itineraries', label: 'Itineraries', icon: Route },
        { href: '/admin/available-dates', label: 'Available Dates', icon: CalendarDays },
        { href: '/admin/pricing-options', label: 'Pricing Options', icon: CircleDollarSign },
        { href: '/admin/exchange-rates', label: 'Exchange Rates', icon: CircleDollarSign },
        { href: '/admin/tour-details', label: 'Tour Details', icon: ListCheck },
        { href: '/admin/import', label: 'Import Content (CSV)', icon: Upload }
      ]
    },
    {
      label: 'Booking Management',
      links: [
        { href: '/admin/bookings', label: 'Bookings', icon: ClipboardList },
        { href: '/admin/quotations', label: 'Quotations', icon: FileText },
        { href: '/admin/payments', label: 'Payments', icon: CreditCard },
        { href: '/admin/messages', label: 'Messages', icon: Mail }
      ]
    },
    {
      label: 'Content Management',
      links: [
        { href: '/admin/blog', label: 'Blog', icon: Newspaper, exact: true },
        { href: '/admin/blog/categories', label: 'Blog Categories', icon: FolderTree },
        { href: '/admin/gallery', label: 'Gallery', icon: Images },
        { href: '/admin/media', label: 'Media Library', icon: Image },
        { href: '/admin/testimonials', label: 'Testimonials', icon: MessageCircleHeart },
        { href: '/admin/reviews', label: 'Reviews', icon: Star },
        { href: '/admin/migration-calendar', label: 'Migration Calendar', icon: CalendarRange },
        { href: '/admin/faqs', label: 'FAQs', icon: CircleHelp },
        { href: '/admin/safety', label: 'Safety Guide', icon: ShieldCheck },
        { href: '/admin/travel-styles', label: 'Travel Styles', icon: Heart },
        { href: '/admin/safari-packages', label: 'Safari Packages', icon: LayoutTemplate },
        { href: '/admin/comparisons', label: 'Comparisons', icon: GitCompare },
        { href: '/admin/homepage', label: 'Homepage', icon: Home }
      ]
    },
    {
      label: 'SEO',
      links: [
        { href: '/admin/seo', label: 'SEO Suite', icon: Gauge },
        { href: '/admin/page-seo', label: 'Page SEO', icon: Globe },
        { href: '/admin/redirects', label: 'Redirects', icon: Signpost },
        { href: '/admin/error-logs', label: 'Error Logs', icon: TriangleAlert }
      ]
    },
    {
      label: 'AI System',
      links: [
        { href: '/admin/ai-conversations', label: 'AI Conversations', icon: Bot, exact: true },
        { href: '/admin/whatsapp', label: 'WhatsApp Inbox', icon: MessageCircle, exact: true },
        { href: '/admin/ai-usage', label: 'AI Usage & Cost', icon: CircleDollarSign }
      ]
    },
    {
      label: 'Administration',
      links: [
        { href: '/admin/users', label: 'Users', icon: Users },
        { href: '/admin/roles', label: 'Roles & Permissions', icon: ShieldCheck },
        { href: '/admin/branding', label: 'Branding', icon: Palette },
        { href: '/admin/settings', label: 'Settings', icon: Settings },
        { href: '/admin/settings/integrations', label: 'Integrations', icon: Plug },
        { href: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText }
      ]
    }
  ];

  $: path = $page.url.pathname || currentPath || '/admin';

  // All real (non-placeholder) nav targets, used for "longest match wins" so a
  // parent link (e.g. /admin/blog) never stays active on a child route
  // (e.g. /admin/blog/categories) — only the most specific match lights up.
  const allHrefs = groups.flatMap((group) => group.links.filter((link) => !link.inactivePlaceholder).map((link) => link.href));

  const matchScore = (currentPath: string, href: string) => {
    // The /admin root is a prefix of every admin route, so it only matches exactly.
    if (href === '/admin') return currentPath === '/admin' ? href.length : -1;
    if (currentPath === href || currentPath.startsWith(`${href}/`)) return href.length;
    return -1;
  };

  // The single most specific matching href for the current path.
  $: activeHref = allHrefs.reduce(
    (best, href) => {
      const score = matchScore(path, href);
      return score > best.score ? { href, score } : best;
    },
    { href: '', score: -1 }
  ).href;

  // `activeHref` is passed explicitly so the template tracks it as a dependency.
  const isActive = (currentActiveHref: string, href: string, inactivePlaceholder?: boolean) =>
    !inactivePlaceholder && href === currentActiveHref && currentActiveHref !== '';

  // ── Collapsible category groups (accordion) ───────────────────────────────
  const STORAGE_KEY = 'admin_sidebar_groups';
  let expanded: Record<string, boolean> = {};
  let ready = false;
  let menuSearch = '';

  const groupHasActive = (currentActiveHref: string, group: NavGroup) =>
    group.links.some((link) => isActive(currentActiveHref, link.href, link.inactivePlaceholder));

  const includesSearch = (value: string, search: string) => value.toLowerCase().includes(search);
  const linkMatchesSearch = (group: NavGroup, link: NavLink, search: string) =>
    includesSearch(link.label, search) || includesSearch(link.href.replace('/admin/', '').replace('/admin', 'dashboard'), search) || includesSearch(group.label, search);

  const persist = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(expanded));
    } catch {
      /* storage unavailable — ignore */
    }
  };

  const toggleGroup = (label: string) => {
    expanded = { ...expanded, [label]: !expanded[label] };
    persist();
  };

  onMount(() => {
    let saved: Record<string, boolean> = {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) saved = JSON.parse(raw) ?? {};
    } catch {
      saved = {};
    }

    const next: Record<string, boolean> = {};
    for (const group of groups) {
      if (group.links.length <= 1) continue;
      // Respect a saved choice; otherwise open only the group with the active route.
      next[group.label] = group.label in saved ? Boolean(saved[group.label]) : groupHasActive(activeHref, group);
    }
    expanded = next;
    ready = true;
  });

  // After navigation, always reveal the group that owns the current route.
  let lastPath = '';
  $: if (ready && path !== lastPath) {
    lastPath = path;
    for (const group of groups) {
      if (group.links.length > 1 && groupHasActive(activeHref, group) && !expanded[group.label]) {
        expanded = { ...expanded, [group.label]: true };
        persist();
      }
    }
  }

  const year = new Date().getFullYear();

  const handleNavigate = () => {
    onCloseMobile();
  };

  $: normalizedSearch = menuSearch.trim().toLowerCase();
  $: searching = normalizedSearch.length > 0;
  $: visibleGroups = searching
    ? groups
        .map((group) => {
          const groupMatch = includesSearch(group.label, normalizedSearch);
          return {
            ...group,
            links: groupMatch ? group.links : group.links.filter((link) => linkMatchesSearch(group, link, normalizedSearch))
          };
        })
        .filter((group) => group.links.length > 0)
    : groups;
</script>

{#if mobileOpen}
  <button class="fixed inset-0 z-40 bg-charcoal/60 backdrop-blur-sm lg:hidden" type="button" aria-label="Close sidebar" on:click={onCloseMobile}></button>
{/if}

<aside
  class={`fixed inset-y-0 left-0 z-50 flex h-screen flex-col overflow-hidden border-r border-white/10 bg-gradient-to-b from-deep-green via-forest to-deep-green text-white shadow-2xl transition-[transform,width] duration-300 ease-out dark:border-white/[0.06] dark:bg-none dark:bg-[#0b100e] lg:sticky lg:translate-x-0 ${
    collapsed ? 'lg:w-[78px]' : 'lg:w-[280px]'
  } ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} w-[min(88vw,304px)]`}
>
  <div class={`flex h-20 items-center gap-3 border-b border-white/10 px-4 ${collapsed ? 'lg:justify-center' : ''}`}>
    <a class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-goldfinch-gold text-base font-black text-heading shadow-lg shadow-black/10" href="/admin" title={brand.adminName} on:click={handleNavigate}>
      GA
    </a>
    <div class={`min-w-0 transition duration-200 ${collapsed ? 'lg:hidden lg:opacity-0' : 'opacity-100'}`}>
      <a class="block truncate text-base font-bold tracking-normal text-white" href="/admin" on:click={handleNavigate}>{brand.adminName}</a>
      <p class="truncate text-xs font-medium text-savanna/75">Goldfinch Travel Platform</p>
    </div>
    <button class={`ml-auto hidden h-9 w-9 place-items-center rounded-lg border border-white/10 text-savanna transition hover:bg-surface/10 hover:text-white lg:grid ${collapsed ? 'lg:hidden' : ''}`} type="button" aria-label="Collapse sidebar" on:click={onToggleDesktop}>
      <ChevronLeft size={17} />
    </button>
  </div>

  <div class={`border-b border-white/10 px-3 py-3 ${collapsed ? 'lg:hidden' : ''}`}>
    <label class="group/search relative block">
      <span class="sr-only">Search CMS menu</span>
      <Search class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-savanna/45 transition group-focus-within/search:text-goldfinch-gold" size={16} strokeWidth={2.4} />
      <input
        class="h-10 w-full rounded-[8px] border border-white/10 bg-white/[0.08] pl-9 pr-9 text-sm font-medium text-white outline-none transition placeholder:text-savanna/40 focus:border-goldfinch-gold/60 focus:bg-white/[0.12] focus:ring-2 focus:ring-goldfinch-gold/20"
        type="search"
        autocomplete="off"
        placeholder="Search CMS menu..."
        bind:value={menuSearch}
      />
      {#if menuSearch}
        <button class="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-savanna/55 transition hover:bg-white/10 hover:text-white" type="button" aria-label="Clear menu search" on:click={() => (menuSearch = '')}>
          <X size={14} strokeWidth={2.6} />
        </button>
      {/if}
    </label>
  </div>

  <nav class="min-h-0 flex-1 overflow-y-auto px-3 py-4 [scrollbar-width:thin] [scrollbar-color:rgba(233,216,166,0.35)_transparent]">
    <div class="grid gap-1">
      {#if visibleGroups.length === 0}
        <div class="rounded-[8px] border border-white/10 bg-white/[0.06] px-3 py-4 text-center text-sm text-savanna/65">
          No CMS menu matches “{menuSearch.trim()}”.
        </div>
      {/if}

      {#each visibleGroups as group}
        {@const single = group.links.length <= 1}
        {@const groupActive = groupHasActive(activeHref, group)}
        {@const open = searching || collapsed || single || (ready ? Boolean(expanded[group.label]) : groupActive)}
        <section>
          {#if single}
            <!-- top-level single link: no category header -->
          {:else if collapsed}
            <div class="my-1 flex justify-center">
              <span class="h-px w-6 rounded bg-surface/10"></span>
            </div>
          {:else}
            <button
              class="group/header flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left transition hover:bg-surface/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-goldfinch-gold/60"
              type="button"
              aria-expanded={open}
              on:click={() => toggleGroup(group.label)}
            >
              <span class={`text-[10px] font-bold uppercase tracking-[0.16em] transition ${groupActive ? 'text-savanna/80' : 'text-savanna/45 group-hover/header:text-savanna/70'}`}>{group.label}</span>
              {#if groupActive && !open}
                <span class="h-1.5 w-1.5 rounded-full bg-goldfinch-gold"></span>
              {/if}
              <ChevronDown size={14} class={`ml-auto shrink-0 text-savanna/40 transition-transform duration-200 group-hover/header:text-savanna/70 ${open ? 'rotate-180' : ''}`} />
            </button>
          {/if}

          {#if open}
            <div class={`grid gap-1 ${single || collapsed ? '' : 'mb-1 mt-1'}`} transition:slide={{ duration: 200 }}>
              {#each group.links as link}
                {@const Icon = link.icon}
                {@const active = isActive(activeHref, link.href, link.inactivePlaceholder)}
                <a
                  class={`group relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium outline-none transition focus-visible:ring-2 focus-visible:ring-goldfinch-gold/70 ${
                    collapsed ? 'lg:justify-center lg:px-0' : ''
                  } ${
                    active
                      ? 'bg-goldfinch-gold/20 text-white shadow-inner ring-1 ring-goldfinch-gold/25'
                      : 'text-savanna/75 hover:bg-surface/10 hover:text-white'
                  }`}
                  href={link.href}
                  title={collapsed ? link.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  on:click={handleNavigate}
                >
                  <span class={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition ${active ? 'bg-goldfinch-gold text-heading' : 'bg-surface/10 text-savanna/80 group-hover:bg-surface/10 group-hover:text-white'}`}>
                    <Icon size={17} strokeWidth={2} />
                  </span>
                  <span class={`min-w-0 truncate transition ${collapsed ? 'lg:hidden lg:opacity-0' : 'opacity-100'}`}>{link.label}</span>
                  {#if active && !collapsed}
                    <span class="ml-auto h-1.5 w-1.5 rounded-full bg-goldfinch-gold"></span>
                  {/if}
                </a>
              {/each}
            </div>
          {/if}
        </section>
      {/each}
    </div>
  </nav>

  <!-- Copyright (hidden when the sidebar is collapsed). Profile + Logout live in
       the top-bar account menu. -->
  <div class={`border-t border-white/10 px-4 py-3 ${collapsed ? 'lg:hidden' : ''}`}>
    <p class="text-[11px] leading-5 text-savanna/45">© {year} Goldfinch Adventures.<br />All rights reserved.</p>
  </div>
</aside>
