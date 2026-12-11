<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { Eye, EyeOff } from '@lucide/svelte';
  import { clearStoredAuth, defaultSlides, loadLoginSlides, startedSignIn, storeSession } from '$lib/admin-sign-in';
  import { api, ApiRequestError, type InviteView } from '$lib/api/client';
  import { branding } from '$lib/branding';
  import LoginSlider from '$lib/components/admin/LoginSlider.svelte';

  /*
   * /admin/invite#<token>: someone invited to the CMS sets their name and
   * password here. The token sits after the #, which a browser never sends to a
   * server, so it is in no access log or referrer.
   */

  let token = $state('');
  let invite = $state<InviteView | null>(null);
  let loading = $state(true);
  // A link that does not work any more, or a connection that failed: only the second is worth trying again.
  let unreachable = $state(false);

  let fullName = $state('');
  let phone = $state('');
  let password = $state('');
  let again = $state('');
  let show = $state(false);
  let saving = $state(false);
  let error = $state('');
  let slides = $state(defaultSlides);

  const brandName = $derived($branding.site_name || 'Goldfinch Adventures');
  const expires = $derived(
    invite ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(invite.expires_at)) : ''
  );

  const open = async () => {
    token = location.hash.slice(1).trim();
    loading = true;
    unreachable = false;
    invite = null;
    error = '';
    try {
      const { data } = await api.auth.viewInvite(token);
      invite = data;
      fullName = data.full_name ?? '';
    } catch (e) {
      unreachable = !(e instanceof ApiRequestError) || e.status === 429 || e.status >= 500;
    } finally {
      loading = false;
    }
  };

  const accept = async (event: SubmitEvent) => {
    event.preventDefault();
    if (saving || !invite) return;
    if (password.length < 10) {
      error = 'Use at least 10 characters for your password.';
      return;
    }
    if (password !== again) {
      error = 'The two passwords are different.';
      return;
    }
    saving = true;
    error = '';
    const { email } = invite;
    try {
      const { data } = await api.auth.acceptInvite({ token, full_name: fullName.trim(), password, phone: phone.trim() || null });
      password = again = '';
      if ('token' in data) {
        storeSession(data);
        await goto('/admin', { replaceState: true });
        return;
      }
      // Someone else may still be signed in on this computer.
      clearStoredAuth();
      // Two-step sign-in comes next, at the sign-in page. Without it: sign in with the new password.
      if ('two_factor' in data) startedSignIn.leave({ email, due: data });
      await goto('/admin/login', { replaceState: true });
    } catch (e) {
      error = e instanceof Error ? e.message : 'Something went wrong. Please try again.';
    } finally {
      saving = false;
    }
  };

  onMount(() => {
    open();
    loadLoginSlides().then((next) => (slides = next));
  });

  const field = 'w-full rounded-xl border border-ink/15 bg-surface px-4 py-3 outline-none transition focus:border-forest focus:ring-2 focus:ring-forest/15';
  const label = 'grid gap-2 text-sm font-medium text-ink';
</script>

<!-- Another link pasted over this one changes only the part after the #, which does not load the page again. -->
<svelte:window onhashchange={open} />

<svelte:head>
  <title>Your invitation · {brandName} CMS</title>
  <meta name="referrer" content="no-referrer" />
</svelte:head>

<main class="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
  <div class="relative hidden lg:block">
    <LoginSlider {slides} {brandName} />
  </div>

  <div class="relative flex items-center justify-center bg-sand/40 px-6 py-10 md:px-10">
    <div class="w-full max-w-md">
      <p class="text-sm font-semibold uppercase tracking-[0.18em] text-clay">{brandName} · Admin</p>

      {#if loading}
        <p class="mt-4 text-ink/60" role="status">Opening your invitation…</p>
      {:else if !invite}
        <h1 class="mt-3 text-3xl font-extrabold tracking-tight text-heading md:text-4xl">{unreachable ? 'Could not open your invitation' : 'This link does not work any more'}</h1>
        <p class="mt-3 leading-7 text-ink/65">
          {unreachable
            ? 'The CMS could not be reached. Wait a moment, then try again.'
            : 'An invitation works once and lasts 7 days. Ask the person who invited you for a new link.'}
        </p>
        <div class="mt-7 flex flex-wrap items-center gap-5">
          {#if unreachable}
            <button type="button" class="inline-flex h-12 items-center justify-center rounded-xl bg-deep-green px-6 font-bold text-white shadow-sm transition hover:bg-forest" onclick={open}>Try again</button>
          {/if}
          <a class="text-sm font-semibold text-forest underline-offset-4 hover:underline" href="/admin/login">Go to sign in</a>
        </div>
      {:else}
        <h1 class="mt-3 text-3xl font-extrabold tracking-tight text-heading md:text-4xl">Set up your account</h1>
        <p class="mt-2 leading-7 text-ink/65">
          You have been invited as <span class="text-heading">{invite.role_name}</span>. This link works until {expires}.
        </p>

        <form class="mt-7 grid gap-4" onsubmit={accept}>
          <label class={label}>
            <span>Email</span>
            <input class="{field} bg-transparent text-ink/65" type="email" name="email" autocomplete="username" value={invite.email} readonly />
          </label>
          <label class={label}>
            <span>Your name</span>
            <input class={field} name="name" autocomplete="name" bind:value={fullName} required minlength="2" maxlength="120" />
          </label>
          <label class={label}>
            <span>Phone <span class="font-normal text-ink/55">(optional)</span></span>
            <input class={field} type="tel" name="phone" autocomplete="tel" bind:value={phone} maxlength="40" />
          </label>
          <label class={label}>
            <span>Password <span class="font-normal text-ink/55">(at least 10 characters)</span></span>
            <span class="relative block">
              <input class="{field} pr-12" type={show ? 'text' : 'password'} name="new-password" autocomplete="new-password" bind:value={password} required minlength="10" />
              <button
                type="button"
                class="absolute inset-y-0 right-0 grid w-11 place-items-center text-ink/45 transition hover:text-ink/70"
                aria-label={show ? 'Hide password' : 'Show password'}
                aria-pressed={show}
                onclick={() => (show = !show)}
              >
                {#if show}<EyeOff size={18} />{:else}<Eye size={18} />{/if}
              </button>
            </span>
          </label>
          <label class={label}>
            <span>Password again</span>
            <input class={field} type={show ? 'text' : 'password'} name="repeat-password" autocomplete="new-password" bind:value={again} required />
          </label>

          {#if error}<p class="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700" role="alert">{error}</p>{/if}

          <button
            type="submit"
            class="mt-2 inline-flex h-12 items-center justify-center rounded-xl bg-deep-green px-6 font-bold text-white shadow-sm transition hover:bg-forest disabled:cursor-not-allowed disabled:opacity-60"
            disabled={saving}
          >
            {saving ? 'Creating your account…' : 'Create my account'}
          </button>
        </form>
      {/if}

      <p class="mt-10 text-center text-xs text-ink/40">{brandName} · Content Management System</p>
    </div>
  </div>
</main>
