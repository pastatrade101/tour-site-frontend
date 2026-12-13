<script lang="ts">
  import WhatsAppIcon from './WhatsAppIcon.svelte';
  import { plannerHref } from '$lib/plannerContext';
  import { trackCta } from '$lib/analytics';
  import { onMount } from 'svelte';
  import { afterNavigate, goto, preloadData } from '$app/navigation';
  import { page } from '$app/stores';
  import { ArrowDownToLine, ArrowRight, ChevronDown, ChevronRight, Compass, Globe, MapPin, Menu, Search, TicketsPlane, X, BedDouble } from '@lucide/svelte';
  import { fade, fly } from 'svelte/transition';
  import { api } from '$lib/api/client';
  import { navbarEntrance } from '$lib/animations';
  import { brand, brandKeys } from '$lib/brand';
  import { toMetaText } from '$lib/richText';
  import { publicSettings, settingOrTranslated, settingText } from '$lib/settings';
  import { canInstall, promptInstall } from '$lib/pwa';
  import CurrencySelector from './CurrencySelector.svelte';
  import LanguageSwitcher from './LanguageSwitcher.svelte';
  import UtilityBar from './UtilityBar.svelte';
  import { locale, t } from '$lib/i18n/ui';
  import { localizeUrl } from '$lib/i18n';
  import Img from './Img.svelte';

  type NavLink = { href: string; label: string; image?: string; description?: string; record?: Record<string, any>; fields?: string[] };
  type DropdownKey = 'destinations' | 'tours' | 'safariStyles' | 'accommodation';
  type NavItem = { dropdown?: DropdownKey; href: string; label: string };

  // Featured image panel + copy for each mega menu. The copy fields hold
  // dictionary keys, translated with $t where they render.
  const FEATURE: Record<DropdownKey, { eyebrow: string; title: string; blurb: string; cta: string; href: string }> = {
    destinations: {
      eyebrow: 'nav_menu.destinations_eyebrow',
      title: 'nav_menu.destinations_feature_title',
      blurb: 'nav_menu.destinations_blurb',
      cta: 'nav_menu.destinations_cta',
      href: '/destinations'
    },
    tours: {
      eyebrow: 'nav_menu.tours_eyebrow',
      title: 'nav_menu.tours_feature_title',
      blurb: 'nav_menu.tours_blurb',
      cta: 'nav_menu.tours_cta',
      href: '/tours'
    },
    accommodation: {
      eyebrow: 'ui.where_to_stay',
      title: 'nav_menu.accommodation_feature_title',
      blurb: 'nav_menu.accommodation_blurb',
      cta: 'ui.browse_all_stays',
      href: '/accommodation'
    },
    safariStyles: {
      eyebrow: 'nav_menu.safari_styles_eyebrow',
      title: 'nav_menu.safari_styles_feature_title',
      blurb: 'nav_menu.safari_styles_blurb',
      cta: 'nav_menu.safari_styles_cta',
      href: '/safari-styles'
    }
  };

  // Left-panel header (icon + title + subtitle) and the "view all" pill label,
  // also as dictionary keys.
  const MENU_META: Record<DropdownKey, { icon: typeof Globe; title: string; subtitle: string; viewAll: string }> = {
    destinations: { icon: Globe, title: 'label.all_destinations', subtitle: 'nav_menu.destinations_subtitle', viewAll: 'ui.view_all_destinations' },
    tours: { icon: TicketsPlane, title: 'nav_menu.tours_heading', subtitle: 'nav_menu.tours_subtitle', viewAll: 'cta.view_all_tours' },
    safariStyles: { icon: Compass, title: 'nav.safari_styles', subtitle: 'nav_menu.safari_styles_subtitle', viewAll: 'nav_menu.safari_styles_view_all' },
    accommodation: { icon: BedDouble, title: 'nav.accommodation', subtitle: 'nav_menu.accommodation_subtitle', viewAll: 'nav_menu.accommodation_view_all' }
  };

  // Reactive so the primary navigation follows the active locale.
  $: NAV = [
    { href: '/', label: $t('nav.home') },
    { href: '/destinations', label: $t('nav.destinations'), dropdown: 'destinations' },
    { href: '/tours', label: $t('nav.tours'), dropdown: 'tours' },
    { href: '/safari-styles', label: $t('nav.safari_styles'), dropdown: 'safariStyles' },
    { href: '/accommodation', label: $t('nav.accommodation'), dropdown: 'accommodation' },
    { href: '/experiences', label: $t('nav.experiences') },
    { href: '/about', label: $t('nav.about') },
    { href: '/contact', label: $t('nav.contact') }
  ] as NavItem[];

  // Real CMS content only — no fabricated fallbacks. When a list is empty the
  // nav item renders as a plain link (its mega-menu dropdown is not shown).
  let destinations: NavLink[] = [];
  let tours: NavLink[] = [];
  let categories: NavLink[] = [];
  let lodges: NavLink[] = [];
  let loadedDropdowns: Record<DropdownKey, boolean> = {
    destinations: false,
    tours: false,
    safariStyles: false,
    accommodation: false
  };
  let loadingDropdowns: Record<DropdownKey, boolean> = {
    destinations: false,
    tours: false,
    safariStyles: false,
    accommodation: false
  };

  let menuOpen = false;
  let openDropdown: '' | DropdownKey = '';
  let mobileAccordion: '' | DropdownKey = '';
  let searchQuery = '';
  let searchOpen = false;
  let scrolled = false;
  let headerEl: HTMLElement;
  let menuButton: HTMLButtonElement;

  // The mega-menu is `fixed` (to escape the collapsing header's overflow), so we
  // position it under the hovered nav item by measuring that item's rect, and
  // clamp it so a wide menu never spills off the right edge.
  const MEGA_W = 1000;
  let ddLeft = 16;
  let ddTop = 120;
  const openDropdownAt = (key: DropdownKey | undefined, el: EventTarget | null) => {
    openDropdown = key ?? '';
    if (key) {
      preloadRoute(FEATURE[key].href);
      void loadDropdown(key);
    }
    if (el instanceof HTMLElement && typeof window !== 'undefined') {
      const rect = el.getBoundingClientRect();
      const w = Math.min(MEGA_W, window.innerWidth - 32);
      ddLeft = Math.max(16, Math.min(rect.left, window.innerWidth - w - 16));
      ddTop = rect.bottom;
    }
  };

  const submitSearch = () => {
    const query = searchQuery.trim();
    void goto(localizeUrl(query ? `/tours?search=${encodeURIComponent(query)}` : '/tours', $locale));
    menuOpen = false;
    openDropdown = '';
  };

  const DRAWER_FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  // Render the drawer directly on <body> and make the rest of the document
  // genuinely modal. `overflow: hidden` alone does not stop focus, keyboard
  // activation, or Safari's page-level touch scrolling from reaching content
  // underneath a fixed drawer.
  const modalDrawer = (node: HTMLElement) => {
    const body = document.body;
    const html = document.documentElement;
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousBodyStyle = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow
    };
    const previousHtmlStyle = {
      overflow: html.style.overflow,
      overscrollBehavior: html.style.overscrollBehavior,
      scrollBehavior: html.style.scrollBehavior
    };

    document.body.appendChild(node);
    node.focus({ preventScroll: true });

    const blockedSiblings = Array.from(body.children)
      .filter((child): child is HTMLElement => child instanceof HTMLElement && child !== node && child.tagName !== 'SCRIPT')
      .map((element) => ({
        element,
        inert: element.inert,
        ariaHidden: element.getAttribute('aria-hidden')
      }));

    blockedSiblings.forEach(({ element }) => {
      element.inert = true;
      element.setAttribute('aria-hidden', 'true');
    });

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = `-${scrollX}px`;
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overflow = 'hidden';

    const visibleFocusables = () =>
      Array.from(node.querySelectorAll<HTMLElement>(DRAWER_FOCUSABLE)).filter(
        (element) => !element.hasAttribute('disabled') && element.getAttribute('aria-hidden') !== 'true'
      );

    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        menuOpen = false;
        return;
      }
      if (event.key !== 'Tab') return;

      const items = visibleFocusables();
      if (!items.length) {
        event.preventDefault();
        node.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !node.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !node.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeydown);
    const focusFrame = requestAnimationFrame(() => {
      node.querySelector<HTMLElement>('[data-drawer-initial-focus]')?.focus();
    });

    return {
      destroy: () => {
        cancelAnimationFrame(focusFrame);
        document.removeEventListener('keydown', onKeydown);
        blockedSiblings.forEach(({ element, inert, ariaHidden }) => {
          element.inert = inert;
          if (ariaHidden === null) element.removeAttribute('aria-hidden');
          else element.setAttribute('aria-hidden', ariaHidden);
        });

        Object.assign(body.style, previousBodyStyle);
        html.style.overflow = previousHtmlStyle.overflow;
        html.style.overscrollBehavior = previousHtmlStyle.overscrollBehavior;
        html.style.scrollBehavior = 'auto';
        window.scrollTo(scrollX, scrollY);
        html.style.scrollBehavior = previousHtmlStyle.scrollBehavior;
        node.remove();
        (previousFocus?.isConnected ? previousFocus : menuButton)?.focus();
      }
    };
  };

  // ── active route ──────────────────────────────────────────────────────────
  $: path = $page.url.pathname;
  const isActive = (currentPath: string, href: string) => {
    if (href === '/') return currentPath === '/';
    return currentPath === href || currentPath.startsWith(`${href}/`);
  };

  // Close menus whenever the route changes.
  let lastPath = '';
  $: if (path !== lastPath) {
    lastPath = path;
    menuOpen = false;
    openDropdown = '';
    mobileAccordion = '';
  }

  // ── WhatsApp CTA (from public settings, with safe fallback) ─────────────────
  $: s = $publicSettings;
  $: waNumber = settingText(s, 'whatsapp_number') || '+255 700 000 000';
  $: waMessage = settingText(s, 'whatsapp_default_message') || 'Hello Goldfinch Adventures, I would like help planning an East Africa trip.';
  $: waDigits = waNumber.replace(/[^0-9]/g, '');
  $: waHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(waMessage)}`;
  $: waButtonText = settingOrTranslated(s, 'whatsapp_button_text', brandKeys.whatsappCta, $t);
  $: supportEmail = settingText(s, 'contact_email') || 'hello@goldfinch.local';
  $: supportPhone = settingText(s, 'contact_phone') || waNumber;

  const dropdownLinks = (key: DropdownKey) =>
    key === 'destinations' ? destinations : key === 'tours' ? tours : key === 'accommodation' ? lodges : categories;

  const preloaded = new Set<string>();
  const preloadRoute = (href: string | undefined) => {
    if (!href || !href.startsWith('/') || href.startsWith('//') || href.includes('#') || preloaded.has(href)) return;
    preloaded.add(href);
    void preloadData(href).catch(() => preloaded.delete(href));
  };

  const closeNavigationChrome = () => {
    menuOpen = false;
    openDropdown = '';
    mobileAccordion = '';
  };

  const activateLink = (href?: string) => {
    closeNavigationChrome();
    preloadRoute(href);
  };

  const toggleDropdown = (key: DropdownKey) => {
    const next = openDropdown === key ? '' : key;
    openDropdown = next;
    if (next) void loadDropdown(next);
  };

  const toggleMobileDropdown = (key: DropdownKey) => {
    const next = mobileAccordion === key ? '' : key;
    mobileAccordion = next;
    if (next) void loadDropdown(next);
  };

  // Always close the mobile drawer (and any open dropdowns) after a navigation,
  // so tapping any link reliably closes it.
  afterNavigate(() => {
    menuOpen = false;
    mobileAccordion = '';
    openDropdown = '';
  });

  const setDropdownLoading = (key: DropdownKey, value: boolean) => {
    loadingDropdowns = { ...loadingDropdowns, [key]: value };
  };

  const setDropdownLoaded = (key: DropdownKey) => {
    loadedDropdowns = { ...loadedDropdowns, [key]: true };
  };

  const loadDropdown = async (key: DropdownKey) => {
    if (loadedDropdowns[key] || loadingDropdowns[key]) return;
    setDropdownLoading(key, true);
    try {
      if (key === 'destinations') {
        const response = await api.destinations.list({ status: 'published', limit: 9 });
        destinations = (response.data.items ?? []).map((d) => ({
          label: String(d.name ?? d.slug),
          href: `/destinations/${d.slug}`,
          image: d.main_image_url || d.image_url || d.banner_image_url || undefined,
          description: toMetaText((d.short_description as string) || (d.description as string) || '', 120) || undefined,
          record: d as Record<string, any>,
          fields: ['main_image_url', 'image_url', 'banner_image_url']
        }));
      } else if (key === 'tours') {
        const response = await api.tours.list({ status: 'published', limit: 9 });
        tours = (response.data.items ?? []).map((t) => ({
          label: String(t.title ?? t.slug),
          href: `/tours/${t.slug}`,
          image: t.main_image_url || t.banner_image_url || undefined,
          description: toMetaText(t.short_description || t.full_description || '', 120) || undefined,
          record: t as Record<string, any>,
          fields: ['main_image_url', 'banner_image_url']
        }));
      } else if (key === 'accommodation') {
        const response = await api.lodges.list({ status: 'published', limit: 9 });
        lodges = (response.data.items ?? []).map((l) => ({
          label: String(l.name ?? l.slug),
          href: `/accommodation/${l.slug}`,
          image: l.hero_image_url || l.image_url || undefined,
          description: toMetaText(l.why_we_recommend || l.description || '', 120) || undefined,
          record: l as Record<string, any>,
          fields: ['hero_image_url', 'image_url', 'cover_image_url']
        }));
      } else {
        const response = await api.categories.list({ status: 'published', limit: 9 });
        categories = (response.data.items ?? []).map((c) => ({
          label: String(c.name ?? c.slug),
          href: `/safari-styles/${c.slug}`,
          image: c.image_url || c.icon_url || undefined,
          description: toMetaText(c.description || c.who_its_for || '', 120) || undefined,
          record: c as Record<string, any>,
          fields: ['image_url', 'icon_url']
        }));
      }
      setDropdownLoaded(key);
    } catch {
      // Leave it retryable; a transient nav fetch failure should not disable
      // the menu for the rest of the session.
    } finally {
      setDropdownLoading(key, false);
    }
  };

  onMount(() => {
    /**
     * Publish the header's real height so the sticky bars underneath it —
     * the accommodation filters, the tours results panel, the destination
     * tabs — can sit exactly below it.
     *
     * They each hardcoded 70px, which is only ever right when the nav fits on
     * one line. Between the lg breakpoint and roughly 1310px the labels wrap
     * and the header grows to 91px, so those bars stuck 21px too high and
     * disappeared under it. Measuring removes the guess at every width, and
     * covers the collapse animation too: the header shrinks by 80px on scroll
     * and the bars now follow it down rather than jumping at the end.
     */
    const publishHeight = () => {
      if (!headerEl) return;
      document.documentElement.style.setProperty(
        '--nav-h',
        `${Math.round(headerEl.getBoundingClientRect().height)}px`
      );
    };
    publishHeight();
    const sizeWatcher = new ResizeObserver(publishHeight);
    sizeWatcher.observe(headerEl);

    const onClick = (event: MouseEvent) => {
      if (!(event.target as HTMLElement)?.closest?.('.nav-dropdown')) openDropdown = '';
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        openDropdown = '';
        menuOpen = false;
      }
    };
    // Hysteresis: collapse the top row only once we're well past the header,
    // and only re-expand when scrolled back near the top. The wide dead zone
    // (40–120px) stops the sticky header shrinking from nudging scrollY back
    // across a single threshold, which caused the infinite on/off "vibration".
    const onScroll = () => {
      const y = window.scrollY;
      if (!scrolled && y > 120) scrolled = true;
      else if (scrolled && y < 40) scrolled = false;
    };
    onScroll();
    window.addEventListener('click', onClick);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      sizeWatcher.disconnect();
      window.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll);
    };
  });
</script>

<!--
  The white text belongs to the dark bars, not to the header. On the header it
  was inherited by everything inside it — including the mega menu and the mobile
  drawer, which are light panels — so any text in them without a colour of its
  own turned white on white.
-->
<header bind:this={headerEl} class={`mobile-nav-header sticky top-0 z-40 border-b bg-forest transition-[box-shadow,border-color] duration-[400ms] ease-out ${scrolled ? 'border-white/10 shadow-[0_4px_18px_rgba(0,0,0,0.22)]' : 'border-white/[0.08]'}`} use:navbarEntrance>
  <!-- ── utility strip (collapses smoothly on scroll) ────────────────────── -->
  <div
    class={`overflow-hidden bg-deep-green transition-[max-height,opacity] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${scrolled ? 'max-h-0 opacity-0' : 'max-h-10 opacity-100'}`}
    aria-hidden={scrolled}
  >
    <UtilityBar />
  </div>

  <!-- ── main row: logo · navigation · actions ───────────────────────────── -->
  <div class="mx-auto flex h-16 w-full max-w-[1500px] items-stretch justify-between gap-4 px-4 text-white">
    <a href="/" class="flex shrink-0 items-center gap-2.5" aria-label={$t('ui.goldfinch_adventures_home')} on:click={() => activateLink('/')}>
      <img src="/favicon1.png" alt="Goldfinch Adventures" width="100" height="100" class="h-9 w-9 shrink-0 object-contain" />
      <span class="text-lg font-extrabold tracking-normal text-white">Goldfinch</span>
    </a>

    <!--
      Shown from `xl`, not `lg`.

      Logo (134) + the eight links on one line (705) + the action cluster
      (263) + gaps and padding needs about 1166px. At `lg` it was appearing
      142px before it fitted, so between 1024 and 1166 the labels wrapped, the
      header grew from 65px to 97px and the items ran into each other. Below
      `xl` the side menu handles navigation instead, which is what the
      hamburger is for.

      min-w-0 stays so the nav shrinks rather than shoving the actions off the
      right edge if a translated label runs long.
    -->
    <nav class="hidden min-w-0 flex-1 items-stretch justify-center gap-0.5 xl:flex" aria-label={$t('a11y.primary_nav')} data-sveltekit-preload-code="hover" data-sveltekit-preload-data="hover">
        {#each NAV as item}
          {@const active = isActive(path, item.href)}
          {@const links = item.dropdown === 'destinations' ? destinations : item.dropdown === 'tours' ? tours : item.dropdown === 'accommodation' ? lodges : item.dropdown === 'safariStyles' ? categories : []}
          <!-- Keyed on item.dropdown, not on links.length: the links arrive from a
               client-side fetch, so gating the markup on them made every nav item
               swap from a plain link to a link+chevron after load. -->
          {#if item.dropdown}
            <!-- svelte-ignore a11y-no-static-element-interactions -->
            <div class="nav-dropdown relative flex items-stretch" on:mouseenter={(e) => openDropdownAt(item.dropdown, e.currentTarget)} on:mouseleave={() => (openDropdown = '')}>
              <div class="flex items-center">
                <a
                  class={`relative inline-flex h-16 items-center gap-1 rounded px-2.5 text-sm font-medium transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-goldfinch-gold/40 ${active ? 'text-white' : 'text-white/90'}`}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  on:click={() => activateLink(item.href)}
                  on:focus={() => preloadRoute(item.href)}
                >
                  {item.label}
                  <!-- Clay bar under the item that is open or current. -->
                  <span class={`absolute inset-x-1.5 bottom-0 h-[2px] bg-clay transition-opacity duration-200 ${active || openDropdown === item.dropdown ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true"></span>
                </a>
                <button
                  class="grid h-16 w-6 place-items-center rounded text-white/70 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-goldfinch-gold/40"
                  type="button"
                  aria-haspopup="true"
                  aria-expanded={openDropdown === item.dropdown}
                  aria-controls={`dd-${item.dropdown}`}
                  aria-label={$t('nav_menu.dropdown_label').replace('{name}', item.label)}
                  on:click|stopPropagation={() => item.dropdown && toggleDropdown(item.dropdown)}
                >
                  <ChevronDown size={15} strokeWidth={2.6} class={`transition-transform ${openDropdown === item.dropdown ? 'rotate-180' : ''}`} />
                </button>
              </div>

              {#if openDropdown === item.dropdown && links.length}
                {@const feat = FEATURE[item.dropdown]}
                {@const meta = MENU_META[item.dropdown]}
                <!-- derived from `links` so it updates when the fetch lands; a
                     featureImage(item.dropdown) call would only name `item`. -->
                {@const featureLink = links.find((l) => l.image)}
                {@const featureImg = featureLink?.image || ''}
                {@const previewLinks = links.slice(0, 6)}
                <!-- text-ink on the panel itself: it is a light card rendered
                     inside the white-text nav row, so it states its own colour
                     rather than depending on where it happens to be mounted. -->
                <div
                  id={`dd-${item.dropdown}`}
                  class="fixed z-50 grid w-[min(1000px,calc(100vw-2rem))] grid-cols-[minmax(0,1fr)_340px] overflow-hidden rounded-[8px] border border-ink/10 bg-surface text-ink shadow-[0_26px_76px_rgba(57,61,50,0.22)]"
                  style={`left:${ddLeft}px;top:${ddTop}px`}
                  role="menu"
                  transition:fly={{ y: 6, duration: 140 }}
                >
                  <!-- left: header + thumbnail card grid + view-all action -->
                  <div class="min-w-0 p-5">
                    <div class="flex items-center justify-between gap-4 border-b border-ink/[0.08] pb-4">
                      <div class="flex items-center gap-3">
                        <span class="grid h-12 w-12 shrink-0 place-items-center rounded-[8px] bg-goldfinch-gold/12 text-goldfinch-gold ring-1 ring-goldfinch-gold/25">
                          <svelte:component this={meta.icon} size={21} strokeWidth={2.2} />
                        </span>
                        <div class="min-w-0">
                          <p class="text-[13px] font-extrabold uppercase tracking-[0.12em] text-goldfinch-gold">{$t(meta.title)}</p>
                          <p class="mt-1 text-sm font-medium text-ink/60">{$t(meta.subtitle)}</p>
                        </div>
                      </div>
                      <a href={item.href} class="inline-flex h-10 shrink-0 items-center gap-2 rounded-[8px] border border-goldfinch-gold/35 px-4 text-sm font-bold text-clay transition hover:bg-goldfinch-gold hover:text-heading" role="menuitem" aria-label={$t(meta.viewAll)} on:click={() => activateLink(item.href)} on:pointerenter={() => preloadRoute(item.href)} on:focus={() => preloadRoute(item.href)}>
                        {$t(meta.viewAll)}
                        <ArrowRight size={15} strokeWidth={2.5} />
                      </a>
                    </div>

                    <div class="mt-4 grid grid-cols-2 gap-2.5">
                      {#each previewLinks as link (link.href)}
                        {@const alignThumbTop = item.dropdown === 'destinations' || item.dropdown === 'tours'}
                        <a class="group/li flex min-h-[88px] items-start gap-3 rounded-[8px] border border-transparent p-3 transition hover:border-goldfinch-gold/25 hover:bg-canvas" href={link.href} role="menuitem" on:click={() => activateLink(link.href)} on:pointerenter={() => preloadRoute(link.href)} on:focus={() => preloadRoute(link.href)}>
                          <span class={`${link.image ? 'block bg-deep-green' : 'grid place-items-center bg-canvas ring-1 ring-goldfinch-gold/20'} h-14 w-14 shrink-0 overflow-hidden rounded-[6px]`}>
                            {#if link.image}
                              <Img
                                record={link.record}
                                fields={link.fields ?? []}
                                src={link.record ? '' : link.image}
                                alt={link.label}
                                width={160}
                                sizes="56px"
                                pictureClass="block h-full w-full"
                                imgStyle={`width:100%;height:100%;object-fit:cover;object-position:${alignThumbTop ? 'top center' : 'center center'}`}
                                className="block h-full w-full transition duration-500 group-hover/li:scale-105"
                              />
                            {:else}
                              <svelte:component this={item.dropdown === 'destinations' ? MapPin : item.dropdown === 'tours' ? TicketsPlane : Compass} size={18} strokeWidth={2} class="text-forest/55 transition group-hover/li:text-forest" />
                            {/if}
                          </span>
                          <span class="min-w-0 flex-1">
                            <span class="block text-[14px] font-extrabold leading-5 text-heading transition group-hover/li:text-forest">{link.label}</span>
                            <!-- A rounded opacity step on purpose: this build only
                                 emits Tailwind's own scale, so an off-scale value
                                 produces no rule at all and the text is left
                                 inheriting whatever colour it happens to sit in. -->
                            {#if link.description}<span class="mega-menu-subtitle mt-1 block text-[12px] font-medium leading-[18px] text-ink/60" title={link.description}>{link.description}</span>{/if}
                          </span>
                        </a>
                      {/each}
                    </div>

                    <a href={item.href} class="mt-4 flex h-11 items-center justify-between gap-4 rounded-[8px] border border-ink/10 bg-canvas px-4 text-sm font-bold text-heading transition hover:border-goldfinch-gold/30 hover:brightness-95" role="menuitem" on:click={() => activateLink(item.href)} on:pointerenter={() => preloadRoute(item.href)} on:focus={() => preloadRoute(item.href)}>
                      <span class="inline-flex items-center gap-2">
                        <svelte:component this={meta.icon} size={16} strokeWidth={2.4} />
                        {$t(meta.viewAll)}
                      </span>
                      <span class="text-xs font-semibold text-ink/50">{$t(links.length === 1 ? 'nav_menu.option_count_one' : 'nav_menu.option_count_other').replace('{count}', String(links.length))}</span>
                    </a>
                  </div>

                  <!-- right: featured image panel with gold CTA -->
                  <a href={feat.href} class="group/feat relative m-3.5 block min-h-[370px] overflow-hidden rounded-[8px] bg-deep-green" role="menuitem" aria-label={$t(feat.cta)} on:click={() => activateLink(feat.href)} on:pointerenter={() => preloadRoute(feat.href)} on:focus={() => preloadRoute(feat.href)}>
                    {#if featureImg}
                      <Img
                        record={featureLink?.record}
                        fields={featureLink?.fields ?? []}
                        src={featureLink?.record ? '' : featureImg}
                        alt={$t(feat.title)}
                        width={720}
                        sizes="340px"
                        className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover/feat:scale-105"
                      />
                    {:else}
                      <div class="absolute inset-0 grid place-items-center bg-deep-green text-goldfinch-gold/45">
                        <svelte:component this={meta.icon} size={56} strokeWidth={1.7} />
                      </div>
                    {/if}
                    <div class="absolute inset-0 bg-gradient-to-t from-deep-green via-deep-green/58 to-deep-green/10"></div>
                    <div class="absolute inset-x-0 bottom-0 p-6 text-white">
                      <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-goldfinch-gold">{$t(feat.eyebrow)}</p>
                      <p class="mt-2 text-2xl font-extrabold leading-tight">{$t(feat.title)}</p>
                      <p class="mt-2.5 text-sm leading-6 text-white/80">{$t(feat.blurb)}</p>
                      <span class="mt-4 inline-flex h-11 items-center justify-center gap-2 rounded-[8px] bg-goldfinch-gold px-4 text-sm font-bold text-heading transition group-hover/feat:brightness-105">
                        {$t(feat.cta)} <ArrowRight size={15} strokeWidth={2.6} class="transition-transform group-hover/feat:translate-x-0.5" />
                      </span>
                    </div>
                  </a>
                </div>
              {/if}
            </div>
          {:else}
            <a
              class={`relative inline-flex h-16 items-center rounded px-2.5 text-sm font-medium transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-goldfinch-gold/40 ${active ? 'text-white' : 'text-white/90'}`}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              on:click={() => activateLink(item.href)}
              on:focus={() => preloadRoute(item.href)}
            >
              {item.label}
              <span class={`absolute inset-x-1.5 bottom-0 h-[2px] bg-clay transition-opacity duration-200 ${active ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true"></span>
            </a>
          {/if}
        {/each}

    </nav>

    <div class="flex shrink-0 items-center gap-2">
      <!-- Search keeps its own row rather than a 640px field in a 64px bar. -->
      <button
        type="button"
        class="hidden h-10 w-10 place-items-center rounded-md text-white/85 transition hover:bg-white/10 hover:text-white xl:grid"
        aria-label={$t('a11y.search_tours')}
        aria-expanded={searchOpen}
        on:click|stopPropagation={() => (searchOpen = !searchOpen)}
      >
        <Search size={19} strokeWidth={2.4} />
      </button>

      <!-- Staff sign-in lives in the footer. It is a door for the people who
           run the site, not a call to action for the people visiting it, and
           it was taking bar space from the one button that is. -->

      <a
        class={`hidden h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-md px-4 text-sm font-semibold transition sm:inline-flex ${isActive(path, '/plan-my-trip') ? 'bg-white/15 text-white' : 'bg-goldfinch-gold text-heading hover:brightness-105'}`}
        href={$plannerHref}
        aria-current={isActive(path, '/plan-my-trip') ? 'page' : undefined}
        on:click={() => {
          trackCta({ cta_name: 'Plan My Trip', cta_location: 'navbar' });
          activateLink('/plan-my-trip');
        }}
        on:focus={() => preloadRoute('/plan-my-trip')}
      >
        {$t('cta.plan_my_trip')}
      </a>

      <button
        bind:this={menuButton}
        class="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-white/30 text-white xl:hidden"
        type="button"
        aria-label={$t('a11y.toggle_menu')}
        aria-controls="mobile-navigation-drawer"
        aria-expanded={menuOpen}
        on:click={() => (menuOpen = !menuOpen)}
      >
        {#if menuOpen}<X size={20} strokeWidth={2.4} />{:else}<Menu size={20} strokeWidth={2.4} />{/if}
      </button>
    </div>
  </div>

  <!-- ── search row ──────────────────────────────────────────────────────── -->
  {#if searchOpen}
    <div class="hidden border-t border-white/10 bg-deep-green text-white xl:block" transition:fly={{ y: -6, duration: 160 }}>
      <form class="mx-auto flex h-14 w-full max-w-[1500px] items-center gap-2 px-4" on:submit|preventDefault={submitSearch} role="search">
        <Search size={18} strokeWidth={2.4} class="shrink-0 text-white/60" />
        <!-- svelte-ignore a11y-autofocus -->
        <input
          class="min-w-0 flex-1 bg-transparent text-sm font-medium text-white outline-none placeholder:text-white/45"
          aria-label={$t('placeholder.search_tours')}
          placeholder={$t('ui.search_safaris_kilimanjaro_zanzibar')}
          autofocus
          bind:value={searchQuery}
        />
        <button type="submit" class="h-9 shrink-0 rounded-md bg-goldfinch-gold px-4 text-sm font-bold text-heading transition hover:brightness-105">{$t('cta.search')}</button>
        <button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-md text-white/70 transition hover:bg-white/10 hover:text-white" aria-label={$t('a11y.close_search')} on:click={() => (searchOpen = false)}>
          <X size={17} strokeWidth={2.4} />
        </button>
      </form>
    </div>
  {/if}

  <!-- ── mobile drawer ──────────────────────────────────────────────────── -->
  {#if menuOpen}
    <div
      id="mobile-navigation-drawer"
      use:modalDrawer
      class="fixed inset-0 z-[120] isolate overscroll-none xl:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={$t('a11y.mobile_nav')}
      tabindex="-1"
      transition:fade={{ duration: 120 }}
    >
      <button class="absolute inset-0 touch-none bg-black/55 backdrop-blur-sm" type="button" aria-label={$t('a11y.close_menu')} on:click={() => (menuOpen = false)}></button>

      <!-- h-dvh (not min-h) so the panel is capped at the viewport and its content
           scrolls internally — with min-h it grew past the screen and the links
           below the fold (e.g. an open accordion) were unreachable. -->
      <aside class="absolute right-0 top-0 flex h-dvh w-[86vw] min-w-[300px] max-w-[380px] touch-pan-y flex-col overflow-y-auto overscroll-contain border-l border-ink/10 bg-surface px-5 py-5 shadow-[-20px_0_55px_rgba(0,0,0,0.12)]" transition:fly={{ x: 60, duration: 200 }}>
        <div class="flex items-center justify-between gap-4">
          <a href="/" class="flex shrink-0 items-center gap-2.5" on:click={() => activateLink('/')}>
            <img src="/favicon1.png" alt="Goldfinch Adventures" width="100" height="100" class="h-10 w-10 shrink-0 object-contain" />
            <div class="leading-none">
              <p class="text-xl font-extrabold tracking-normal text-heading">Goldfinch</p>
              <p class="mt-1 text-xs font-semibold text-ink/70">Adventures</p>
            </div>
          </a>
          <button data-drawer-initial-focus class="grid h-11 w-11 place-items-center rounded-xl border border-ink/15 bg-surface text-ink" type="button" aria-label={$t('a11y.close_menu')} on:click={() => (menuOpen = false)}>
            <X size={22} strokeWidth={2.4} />
          </button>
        </div>

        <form class="mt-5 flex h-11 items-center rounded-full bg-[#f1f1f1] px-2 transition focus-within:ring-2 focus-within:ring-goldfinch-gold/30" on:submit|preventDefault={submitSearch} role="search">
          <button class="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[#111]" type="submit" aria-label={$t('a11y.search_tours')}><Search size={17} strokeWidth={2.6} /></button>
          <input class="min-w-0 flex-1 bg-transparent px-1 text-sm font-medium outline-none placeholder:text-[#a9a9a9]" aria-label={$t('placeholder.search_tours')} placeholder={$t('ui.search_tours')} bind:value={searchQuery} />
        </form>

        <nav class="mt-5 grid gap-1" aria-label={$t('ui.mobile')} data-sveltekit-preload-code="tap" data-sveltekit-preload-data="tap">
          {#each NAV as item}
            {@const active = isActive(path, item.href)}
            {@const links = item.dropdown === 'destinations' ? destinations : item.dropdown === 'tours' ? tours : item.dropdown === 'accommodation' ? lodges : item.dropdown === 'safariStyles' ? categories : []}
            {#if item.dropdown}
              <div class="rounded-[8px]">
                <div class="flex items-center">
                  <a class={`flex-1 rounded-[8px] px-3 py-3 text-[17px] font-semibold transition ${active ? 'text-forest dark:text-goldfinch-gold' : 'text-ink'}`} href={item.href} on:click={() => activateLink(item.href)} on:focus={() => preloadRoute(item.href)}>{item.label}</a>
                  <button class="grid h-11 w-11 place-items-center rounded-[8px] text-ink/70 transition hover:bg-canvas" type="button" aria-expanded={mobileAccordion === item.dropdown} aria-label={$t('nav_menu.toggle_label').replace('{name}', item.label)} on:click={() => item.dropdown && toggleMobileDropdown(item.dropdown)}>
                    <ChevronDown size={18} strokeWidth={2.6} class={`transition-transform ${mobileAccordion === item.dropdown ? 'rotate-180' : ''}`} />
                  </button>
                </div>
                {#if mobileAccordion === item.dropdown && links.length}
                  {@const meta = MENU_META[item.dropdown]}
                  <div class="mb-2 grid gap-2 rounded-[8px] border border-ink/10 bg-canvas p-2" transition:fly={{ y: -4, duration: 150 }}>
                    {#each links as link (link.href)}
                      {@const alignThumbTop = item.dropdown === 'destinations' || item.dropdown === 'tours'}
                      <a class="group/mobile-link flex min-h-[70px] items-center gap-3 rounded-[6px] px-2 py-2 transition hover:bg-canvas" href={link.href} on:click={() => activateLink(link.href)} on:focus={() => preloadRoute(link.href)}>
                        <span class={`${link.image ? 'block bg-deep-green' : 'grid place-items-center bg-canvas ring-1 ring-goldfinch-gold/20'} h-12 w-12 shrink-0 overflow-hidden rounded-[6px]`}>
                          {#if link.image}
                            <Img
                              record={link.record}
                              fields={link.fields ?? []}
                              src={link.record ? '' : link.image}
                              alt={link.label}
                              width={120}
                              sizes="48px"
                              pictureClass="block h-full w-full"
                              imgStyle={`width:100%;height:100%;object-fit:cover;object-position:${alignThumbTop ? 'top center' : 'center center'}`}
                              className="block h-full w-full"
                            />
                          {:else}
                            <svelte:component this={item.dropdown === 'destinations' ? MapPin : item.dropdown === 'tours' ? TicketsPlane : Compass} size={17} strokeWidth={2} class="text-forest/60" />
                          {/if}
                        </span>
                        <span class="min-w-0 flex-1">
                          <span class="block text-[15px] font-bold leading-5 text-heading transition group-hover/mobile-link:text-forest">{link.label}</span>
                          {#if link.description}<span class="mega-menu-subtitle mt-0.5 text-[12px] leading-4 text-ink/55" title={link.description}>{link.description}</span>{/if}
                        </span>
                        <ChevronRight size={16} strokeWidth={2.5} class="shrink-0 text-ink/25" />
                      </a>
                    {/each}
                    <a href={item.href} class="flex h-10 items-center justify-between rounded-[6px] bg-canvas px-3 text-sm font-bold text-heading transition hover:brightness-95" on:click={() => activateLink(item.href)} on:focus={() => preloadRoute(item.href)}>
                      <span class="inline-flex items-center gap-2">
                        <svelte:component this={meta.icon} size={15} strokeWidth={2.4} />
                        {$t(meta.viewAll)}
                      </span>
                      <ArrowRight size={15} strokeWidth={2.5} />
                    </a>
                  </div>
                {/if}
              </div>
            {:else}
              <a class={`rounded-xl px-3 py-3 text-[17px] font-semibold transition ${active ? 'text-forest dark:text-goldfinch-gold' : 'text-ink'}`} href={item.href} on:click={() => activateLink(item.href)} on:focus={() => preloadRoute(item.href)}>{item.label}</a>
            {/if}
          {/each}

        </nav>

        <div class="mt-6 grid gap-2.5 border-t border-ink/10 pt-5">
          <div class="rounded-[10px] border border-ink/10 bg-canvas p-3">
            <CurrencySelector mobile />
          </div>
          {#if $canInstall}
            <button type="button" class="flex w-full items-center justify-center gap-2 rounded-2xl bg-forest px-4 py-3 text-sm font-bold text-white transition hover:bg-deep-green" on:click={() => { void promptInstall(); menuOpen = false; }}>
              <ArrowDownToLine size={18} strokeWidth={2.6} />{$t('ui.install_app')}</button>
          {/if}
          <a class="flex items-center gap-3 rounded-2xl bg-[#25D366]/10 px-4 py-3" href={waHref} target="_blank" rel="noopener noreferrer" data-track-location="navbar_menu" on:click={() => (menuOpen = false)}>
            <span class="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#25D366] text-white"><WhatsAppIcon size={22} /></span>
            <span class="grid leading-tight">
              <span class="text-xs font-medium text-ink/70">{waButtonText}</span>
              <span class="text-[15px] font-bold text-ink">{waNumber}</span>
            </span>
          </a>
        </div>
      </aside>
    </div>
  {/if}
</header>
<div class="h-[70px] xl:hidden" aria-hidden="true"></div>

<style>
  @media (max-width: 1279px) {
    .mobile-nav-header {
      position: fixed;
      inset: 0 0 auto;
      width: 100%;
      z-index: 100;
    }
  }

  .mega-menu-subtitle {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }
</style>
