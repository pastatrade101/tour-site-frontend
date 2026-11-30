<script lang="ts">
  import { t } from '$lib/i18n/ui';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { ArrowRight, Compass, Home, LifeBuoy, MapPin } from '@lucide/svelte';
  import { api } from '$lib/api/client';

  $: status = $page.status;
  $: isNotFound = status === 404;
  // $page.error.message is never shown: thrown errors carry English (and on a
  // 5xx possibly internal) text, so visitors get the translated copy instead.

  const links = [
    { href: '/', labelKey: 'nav.home', icon: Home },
    { href: '/tours', labelKey: 'ui.browse_tours', icon: Compass },
    { href: '/destinations', labelKey: 'nav.destinations', icon: MapPin },
    { href: '/contact', labelKey: 'pg_error.talk_to_us', icon: LifeBuoy }
  ];

  onMount(() => {
    // "Temporarily unavailable" (503): the content could not be loaded just now.
    // Try the page once more after a short pause, as the page used to do by
    // fetching in the browser. Once per address and minute, so it never loops.
    if (status === 503) {
      const key = `retried:${window.location.pathname}${window.location.search}`;
      let last = 0;
      try {
        last = Number(sessionStorage.getItem(key) ?? 0);
      } catch {
        last = Date.now(); // No storage: do not risk a loop.
      }
      if (Date.now() - last > 60_000) {
        const timer = setTimeout(() => {
          try {
            sessionStorage.setItem(key, String(Date.now()));
          } catch {
            return;
          }
          window.location.reload();
        }, 5_000);
        return () => clearTimeout(timer);
      }
    }
    // Report genuine 404s so broken links surface in Admin → Error logs. The hook
    // already tried a redirect before we got here; this records the miss.
    if (status !== 404) return;
    api.errors
      .report({
        url: window.location.pathname + window.location.search,
        error_type: '404',
        referrer: document.referrer || null
      })
      .catch(() => {
        /* best-effort; never block the page */
      });
  });
</script>

<section class="bg-canvas">
  <div class="container-shell flex min-h-[62vh] flex-col items-center justify-center py-20 text-center">
    <p class="font-serif text-6xl font-bold text-goldfinch-gold md:text-8xl">{status}</p>

    <h1 class="mt-4 text-2xl font-semibold text-heading md:text-3xl">
      {isNotFound ? $t('pg_error.not_found_title') : $t('pg_error.error_title')}
    </h1>

    <p class="mt-3 max-w-md text-[15px] leading-7 text-ink/70">
      {isNotFound ? $t('pg_error.not_found_body') : $t('pg_error.error_body')}
    </p>

    <div class="mt-9 flex flex-wrap items-center justify-center gap-3">
      {#each links as link}
        <a
          class="inline-flex items-center gap-2 rounded-full border border-ink/12 bg-surface px-5 py-2.5 text-sm font-bold text-heading shadow-sm transition hover:border-forest/30 hover:text-forest"
          href={link.href}
        >
          <svelte:component this={link.icon} size={16} />{$t(link.labelKey)}
        </a>
      {/each}
    </div>

    <a
      class="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-goldfinch-gold px-7 text-sm font-bold text-heading shadow-sm transition hover:brightness-105"
      href="/plan-my-trip"
    >{$t('ui.plan_my_trip')}<ArrowRight size={16} />
    </a>
  </div>
</section>
