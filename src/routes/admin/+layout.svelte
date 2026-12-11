<script lang="ts">
  import { browser } from '$app/environment';
  import { afterNavigate, goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { activeNavigation, navigationLinks } from '$lib/admin-navigation';
  import { adminSession, can, roleLabel } from '$lib/admin-session';
  import { clearStoredAuth } from '$lib/admin-sign-in';
  import { api, ApiRequestError } from '$lib/api/client';
  import AdminButton from '$lib/components/admin/AdminButton.svelte';
  import AdminLayout from '$lib/components/admin/AdminLayout.svelte';

  const titles: Record<string, string> = {
    '/admin': 'Dashboard',
    '/admin/analytics': 'Analytics',
    '/admin/tours': 'Tours',
    '/admin/safari-packages': 'Safari Packages',
    '/admin/tours/new': 'New Tour',
    '/admin/itineraries': 'Itineraries',
    '/admin/available-dates': 'Available Dates',
    '/admin/pricing-options': 'Pricing Options',
    '/admin/exchange-rates': 'Exchange Rates',
    '/admin/lodge-rates': 'Hotel Rates',
    '/admin/categories': 'Tour Categories',
    '/admin/destinations': 'Destinations',
    '/admin/bookings': 'Bookings',
    '/admin/payments': 'Payments',
    '/admin/blog': 'Blog',
    '/admin/blog/categories': 'Blog Categories',
    '/admin/gallery': 'Gallery',
    '/admin/media': 'Media Library',
    '/admin/testimonials': 'Testimonials',
    '/admin/faqs': 'FAQs',
    '/admin/homepage': 'Homepage',
    '/admin/messages': 'Messages',
    '/admin/branding': 'Branding',
    '/admin/settings': 'Settings',
    '/admin/settings/integrations': 'Integrations',
    '/admin/users': 'Admin Users',
    '/admin/security': 'Sign-in Security',
    '/admin/roles': 'Roles and Permissions',
    '/admin/audit-logs': 'Audit Logs',
    '/admin/ai-conversations': 'AI Conversations',
    '/admin/whatsapp': 'WhatsApp Inbox',
    '/admin/page-seo': 'Page SEO',
    '/admin/redirects': 'Redirects',
    '/admin/error-logs': 'Error Logs'
  };

  $: path = $page.url.pathname;
  // Signing in and accepting an invitation happen before there is a session,
  // and the previews open on their own, without the menu around them.
  $: beforeSession = path === '/admin/login' || path === '/admin/invite';
  $: isPreview = path === '/admin/safari-packages/preview' || path === '/admin/blog/preview';
  $: title = titles[path] ?? (/^\/admin\/seo(\/|$)/.test(path) ? 'SEO' : (activeNavigation(path)?.label ?? 'Admin'));

  /** The page's menu entry decides who may open it; pages off the menu are open to everyone signed in. */
  $: allowed = $can(activeNavigation(path)?.permission);
  $: firstPage = navigationLinks.find((link) => $can(link.permission));
  // Overview needs dashboard.view: anyone without it starts on their first page.
  $: if (browser && $adminSession && path === '/admin' && !allowed && firstPage) goto(firstPage.href, { replaceState: true });

  /** How long an answer from /auth/me is trusted while moving around, so a new role reaches the menu without signing in again. */
  const RECHECK_MS = 60_000;
  let checkedToken: string | null = null;
  let checkedAt = 0;
  let checking: string | null = null;
  let problem = '';

  const signOut = async () => {
    clearStoredAuth();
    adminSession.set(null);
    await goto('/admin/login');
  };

  const checkSession = async () => {
    const token = localStorage.getItem('admin_token');
    if (!token) return signOut();
    if (checking === token || (token === checkedToken && $adminSession && Date.now() - checkedAt < RECHECK_MS)) return;
    checking = token;
    problem = '';
    try {
      const { data } = await api.auth.me();
      // Signed out, or in as someone else, while this was on its way.
      if (localStorage.getItem('admin_token') !== token) return;
      localStorage.setItem('admin_user', JSON.stringify(data));
      adminSession.set(data);
      checkedToken = token;
      checkedAt = Date.now();
    } catch (error) {
      if (localStorage.getItem('admin_token') !== token) return;
      if (error instanceof ApiRequestError && error.status === 401) await signOut();
      // With a session already open a missed check changes nothing: the API still decides.
      else if (token !== checkedToken) problem = 'The CMS could not be reached. Check your connection and try again.';
    } finally {
      if (checking === token) checking = null;
    }
  };

  afterNavigate(() => {
    if (beforeSession) {
      adminSession.set(null);
      checkedToken = null;
    } else if (isPreview) {
      if (!localStorage.getItem('admin_token')) goto('/admin/login');
    } else checkSession();
  });
</script>

{#if beforeSession || isPreview}
  <slot />
{:else if $adminSession}
  <AdminLayout {title} currentPath={path}>
    {#if allowed}
      <slot />
    {:else}
      <div class="grid min-h-[55vh] place-items-center p-4">
        <div class="max-w-sm text-center">
          <h2 class="text-lg font-semibold text-ink">{firstPage ? `You don't have access to ${title}` : 'No pages yet'}</h2>
          <p class="mt-2 text-sm leading-6 text-ink/65">
            Your role, {roleLabel($adminSession)}, {firstPage ? 'does not include this page' : 'does not include any page'}. Ask an admin if you need it.
          </p>
          {#if firstPage}
            <a class="mt-5 inline-flex text-sm font-medium text-forest underline-offset-4 hover:underline" href={firstPage.href}>Go to {firstPage.label}</a>
          {/if}
        </div>
      </div>
    {/if}
  </AdminLayout>
{:else}
  <div class="grid min-h-screen place-items-center bg-[#f5f6f8] p-6 font-admin dark:bg-[#0b100e]">
    <div class="max-w-sm text-center">
      <p class="text-sm leading-6 text-ink/65" role="status">{problem || 'Opening the CMS…'}</p>
      {#if problem}<div class="mt-5"><AdminButton on:click={checkSession}>Try again</AdminButton></div>{/if}
    </div>
  </div>
{/if}
