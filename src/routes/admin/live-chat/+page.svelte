<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import {
    ArrowDown,
    ArrowUp,
    Check,
    CircleCheck,
    ExternalLink,
    Monitor,
    MonitorSmartphone,
    Pencil,
    Plus,
    Smartphone,
    Trash2,
    X
  } from '@lucide/svelte';
  import { can } from '$lib/admin-session';
  import { api } from '$lib/api/client';
  import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
  import ConfirmModal from '$lib/components/admin/ConfirmModal.svelte';
  import ToastStack from '$lib/components/admin/ToastStack.svelte';
  import ErrorState from '$lib/components/public/ErrorState.svelte';
  import LoadingState from '$lib/components/public/LoadingState.svelte';
  import {
    CHAT_PAGE_PRESETS,
    LIVE_CHAT_KEY,
    MAX_CHAT_LIFT,
    MAX_CHAT_WIDGETS,
    readTawkCode,
    validWidgetIds,
    type LiveChatWidget
  } from '$lib/liveChat';

  type Toast = { id: string; message: string; type: 'error' | 'success' };
  /** The widget being edited, plus what is being typed in the panel. */
  type Draft = LiveChatWidget & { code: string; replacing: boolean; newPath: string };

  const TAWK_DASHBOARD = 'https://dashboard.tawk.to/';

  let loading = true;
  let error = '';
  let busy = false;
  let toasts: Toast[] = [];
  let widgets: LiveChatWidget[] = [];

  let sheet: HTMLDialogElement;
  let draft: Draft | null = null;
  let editIndex = -1;
  let removeIndex: number | null = null;
  /** Problems with the open editor, shown inside it (toasts sit under a modal sheet). */
  let formError = '';
  let downOnBackdrop = false;

  $: editable = $can('settings.update');

  const showToast = (message: string, type: Toast['type'] = 'success') => {
    const id = crypto.randomUUID();
    toasts = [{ id, message, type }, ...toasts].slice(0, 4);
    setTimeout(() => (toasts = toasts.filter((t) => t.id !== id)), 4000);
  };
  const dismissToast = (e: CustomEvent<string>) => (toasts = toasts.filter((t) => t.id !== e.detail));

  const tidy = (w: Partial<LiveChatWidget>): LiveChatWidget => ({
    id: w.id || crypto.randomUUID(),
    name: (w.name ?? '').trim(),
    provider: 'tawk',
    property_id: w.property_id ?? '',
    widget_id: w.widget_id ?? '',
    active: w.active !== false,
    pages: w.pages ?? 'all',
    paths: w.pages === 'all' ? [] : [...(w.paths ?? [])],
    devices: w.devices ?? 'all',
    placement: w.placement === 'above_whatsapp' ? 'above_whatsapp' : 'under_whatsapp',
    lift: Math.min(MAX_CHAT_LIFT, Math.max(0, Math.round(Number(w.lift) || 0)))
  });

  const load = async () => {
    loading = true;
    error = '';
    try {
      const res = await api.settings.get(LIVE_CHAT_KEY);
      const value = (res.data?.setting_value ?? null) as { widgets?: LiveChatWidget[] } | null;
      widgets = (value?.widgets ?? []).map(tidy);
    } catch (err) {
      // Not set up yet: the setting is created on the first save.
      if (err instanceof Error && /not found|404/i.test(err.message)) widgets = [];
      else error = err instanceof Error ? err.message : 'Unable to load live chat.';
    } finally {
      loading = false;
    }
  };

  /** Saves the whole list. Every change on this page saves at once — there is no separate Save. */
  const persist = async (next: LiveChatWidget[], message: string): Promise<boolean> => {
    busy = true;
    try {
      const res = await api.settings.update(LIVE_CHAT_KEY, {
        setting_value: { widgets: next.map(tidy) },
        setting_type: 'json',
        setting_group: 'integrations',
        is_public: true,
        description: 'Live chat widgets (tawk.to), edited in CMS → Live chat.'
      });
      const stored = (res.data as Record<string, unknown> | undefined)?.setting_value as { widgets?: LiveChatWidget[] } | undefined;
      widgets = (stored?.widgets ?? next).map(tidy);
      showToast(message);
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to save live chat.';
      if (draft) formError = message;
      else showToast(message, 'error');
      return false;
    } finally {
      busy = false;
    }
  };

  // --- List actions -----------------------------------------------------------

  const toggleActive = (index: number) =>
    persist(
      widgets.map((w, i) => (i === index ? { ...w, active: !w.active } : w)),
      widgets[index].active ? 'Chat paused. It no longer shows on the website.' : 'Chat is live on the website.'
    );

  const move = (index: number, step: -1 | 1) => {
    const target = index + step;
    if (target < 0 || target >= widgets.length) return;
    const next = [...widgets];
    [next[index], next[target]] = [next[target], next[index]];
    persist(next, 'Order saved.');
  };

  const confirmRemove = async () => {
    if (removeIndex === null) return;
    const index = removeIndex;
    removeIndex = null;
    await persist(widgets.filter((_, i) => i !== index), 'Chat widget removed.');
  };

  // --- Editor panel -------------------------------------------------------------

  const openEditor = async (index: number) => {
    if (!editable || busy) return;
    formError = '';
    const base = index >= 0 ? widgets[index] : tidy({ name: widgets.length ? '' : 'Main chat' });
    editIndex = index;
    draft = { ...base, paths: [...base.paths], code: '', replacing: !validWidgetIds(base), newPath: '' };
    await tick();
    sheet?.showModal();
    document.documentElement.style.overflow = 'hidden';
  };

  const closeEditor = () => {
    if (sheet?.open) sheet.close();
    draft = null;
    formError = '';
    document.documentElement.style.overflow = '';
  };

  $: detected = draft && draft.code.trim() ? readTawkCode(draft.code) : null;
  $: codeState = !draft || !draft.code.trim() ? 'empty' : detected ? 'found' : 'invalid';
  // The ids follow the pasted code as it is typed; the text itself is never saved.
  $: if (draft && detected && (draft.property_id !== detected.property_id || draft.widget_id !== detected.widget_id)) {
    draft.property_id = detected.property_id;
    draft.widget_id = detected.widget_id;
  }

  const cleanPath = (value: string): string | null => {
    let path = value.trim().toLowerCase().replace(/^https?:\/\/[^/]+/, '').split(/[?#]/)[0];
    if (!path) return null;
    if (!path.startsWith('/')) path = `/${path}`;
    // Rules apply in every language, so a copied /de/… address is kept without its prefix.
    path = path.replace(/\/{2,}/g, '/').replace(/^\/(en|sw|de|fr|es|it)(?=\/|$)/, '') || '/';
    if (path.length > 1) path = path.replace(/\/+$/, '');
    return /^\/[a-z0-9\-_/]*$/.test(path) && path.length <= 120 ? path : null;
  };

  const togglePath = (path: string) => {
    if (!draft) return;
    draft.paths = draft.paths.includes(path) ? draft.paths.filter((p) => p !== path) : [...draft.paths, path];
  };

  const addPath = () => {
    if (!draft) return;
    const path = cleanPath(draft.newPath);
    if (!path) {
      formError = 'Type a page address from this site, e.g. /tours/serengeti-migration-safari';
      return;
    }
    formError = '';
    if (!draft.paths.includes(path)) draft.paths = [...draft.paths, path];
    draft.newPath = '';
  };

  const saveDraft = async () => {
    if (!draft || busy) return;
    if (draft.code.trim() && !detected) {
      formError = 'The Widget Code box does not hold a tawk.to widget. Copy the whole Widget Code again, or clear the box.';
      return;
    }
    if (!validWidgetIds(draft)) {
      formError = 'Paste the Widget Code from tawk.to first.';
      return;
    }
    if (draft.pages === 'only' && draft.paths.length === 0) {
      formError = 'Choose at least one page, or show the chat on all pages.';
      return;
    }
    formError = '';
    const saving = draft;
    const widget = tidy(saving);
    // Matched by id, not position: the list may have changed since the editor opened.
    const at = widgets.findIndex((w) => w.id === widget.id);
    const next = at >= 0 ? widgets.map((w, i) => (i === at ? { ...widget, active: w.active } : w)) : [...widgets, widget];
    const ok = await persist(next, at >= 0 ? 'Chat widget saved. Visitors see it from their next page load.' : 'Chat widget added. Visitors see it from their next page load.');
    if (ok && draft === saving) closeEditor();
  };

  // --- Wording --------------------------------------------------------------------

  const presetLabel = (path: string) => CHAT_PAGE_PRESETS.find((p) => p.path === path)?.label ?? path;

  const pagesSummary = (w: LiveChatWidget) => {
    if (w.pages === 'all' || !w.paths.length) return 'All pages';
    const names = w.paths.map(presetLabel);
    const list = names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ');
    return w.pages === 'only' ? `Only ${list}` : `All pages except ${list}`;
  };

  const DEVICE_OPTIONS = [
    { value: 'all', label: 'Phones & computers', icon: MonitorSmartphone },
    { value: 'desktop', label: 'Computers', icon: Monitor },
    { value: 'mobile', label: 'Phones', icon: Smartphone }
  ] as const;
  const deviceLabel = (value: LiveChatWidget['devices']) => DEVICE_OPTIONS.find((d) => d.value === value)?.label ?? '';

  const PLACEMENTS = [
    { value: 'under_whatsapp', label: 'Under WhatsApp', hint: 'Chat in the corner, WhatsApp button above it' },
    { value: 'above_whatsapp', label: 'Above WhatsApp', hint: 'WhatsApp in the corner, chat button above it' }
  ] as const;
  const placementLabel = (w: LiveChatWidget) =>
    `${PLACEMENTS.find((p) => p.value === w.placement)?.label ?? ''}${w.lift ? ` · +${w.lift} px` : ''}`;

  const PAGE_MODES = [
    { value: 'all', label: 'All pages' },
    { value: 'only', label: 'Only these' },
    { value: 'except', label: 'All except' }
  ] as const;

  onMount(load);
  onDestroy(() => {
    if (typeof document !== 'undefined') document.documentElement.style.overflow = '';
  });
</script>

{#snippet placementFigure(placement: LiveChatWidget['placement'], lift: number, large: boolean)}
  <!-- A small screen with the two buttons in their corner: green WhatsApp, dark chat. -->
  <span class={`figure ${large ? 'figure-lg' : ''}`} aria-hidden="true">
    <span class="figure-bar"></span>
    <span class="figure-stack" style={`margin-bottom:${Math.round((lift / MAX_CHAT_LIFT) * (large ? 22 : 12))}px`}>
      {#if placement === 'above_whatsapp'}
        <span class="dot dot-chat"></span><span class="dot dot-wa"></span>
      {:else}
        <span class="dot dot-wa"></span><span class="dot dot-chat"></span>
      {/if}
    </span>
  </span>
{/snippet}

<ToastStack {toasts} on:dismiss={dismissToast} />

<div class="mx-auto grid w-full max-w-[1100px] gap-6">
  <AdminPageHeader
    eyebrow="Administration"
    title="Live chat"
    description="Your tawk.to chat on the website: which pages show it, on which devices, and where the bubble sits."
    actionLabel={editable && !loading && !error && widgets.length > 0 && widgets.length < MAX_CHAT_WIDGETS ? 'Add chat widget' : ''}
    actionIcon={Plus}
    on:action={() => !busy && openEditor(-1)}
  />

  {#if loading}
    <LoadingState message="Loading live chat..." />
  {:else if error}
    <ErrorState message={error} />
  {:else if widgets.length === 0}
    <section class="grid gap-6 rounded-[12px] border border-ink/10 bg-surface px-6 py-10 text-center shadow-card sm:px-10">
      <div class="grid gap-1.5">
        <h2 class="text-lg font-semibold text-ink">No live chat yet</h2>
        <p class="text-sm text-ink/60">Connect your tawk.to widget in three steps.</p>
      </div>
      <ol class="mx-auto grid w-full max-w-3xl gap-4 text-left sm:grid-cols-3 sm:gap-0">
        {#each ['Copy the Widget Code from your tawk.to dashboard', 'Paste it here', 'Choose the pages and where the bubble sits'] as step, i}
          <li class="flex items-start gap-3 sm:flex-col sm:gap-2 sm:border-l sm:border-ink/10 sm:px-5 sm:first:border-l-0">
            <span class="font-serif text-2xl leading-none text-goldfinch-gold">0{i + 1}</span>
            <span class="text-sm text-ink/70">{step}</span>
          </li>
        {/each}
      </ol>
      {#if editable}
        <div class="flex flex-wrap items-center justify-center gap-3">
          <button type="button" class="inline-flex h-10 items-center gap-2 rounded-xl bg-forest px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-deep-green" on:click={() => openEditor(-1)}>
            <Plus size={16} /> Add chat widget
          </button>
          <a class="inline-flex h-10 items-center gap-1.5 px-2 text-sm font-medium text-forest hover:underline dark:text-goldfinch-gold" href={TAWK_DASHBOARD} target="_blank" rel="noopener noreferrer">
            Open tawk.to <ExternalLink size={14} />
          </a>
        </div>
      {/if}
    </section>
  {:else}
    <section class="grid gap-3">
      {#if widgets.length > 1}
        <p class="text-xs text-ink/55">When two widgets match the same page, the higher one shows.</p>
      {/if}
      {#each widgets as widget, index (widget.id)}
        <article class={`flex flex-wrap items-center gap-4 rounded-[12px] border border-ink/10 bg-surface p-4 shadow-card transition sm:flex-nowrap sm:p-5 ${widget.active ? '' : 'opacity-75'}`}>
          {@render placementFigure(widget.placement, widget.lift, false)}

          <div class="grid min-w-0 flex-1 gap-1.5">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="truncate text-[15px] font-semibold text-ink">{widget.name || 'Chat widget'}</h3>
              {#if widget.active}
                <span class="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400"><span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>Live</span>
              {:else}
                <span class="rounded-full bg-ink/5 px-2 py-0.5 text-[11px] font-semibold text-ink/55">Paused</span>
              {/if}
            </div>
            <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink/60">
              <span>{pagesSummary(widget)}</span>
              <span class="text-ink/25" aria-hidden="true">•</span>
              <span>{deviceLabel(widget.devices)}</span>
              <span class="text-ink/25" aria-hidden="true">•</span>
              <span>{placementLabel(widget)}</span>
            </p>
          </div>

          {#if editable}
            <div class="ml-auto flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                role="switch"
                aria-checked={widget.active}
                aria-label={widget.active ? 'Pause this chat' : 'Make this chat live'}
                class={`relative h-6 w-11 rounded-full transition disabled:opacity-50 ${widget.active ? 'bg-forest' : 'bg-ink/20'}`}
                disabled={busy}
                on:click={() => toggleActive(index)}
              >
                <span class={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${widget.active ? 'translate-x-5' : ''}`}></span>
              </button>
              <button type="button" class="ml-2 inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink/10 bg-surface px-3 text-xs font-semibold text-ink shadow-sm transition hover:bg-sand/70 disabled:opacity-50" disabled={busy} on:click={() => openEditor(index)}>
                <Pencil size={14} /> Edit
              </button>
              {#if widgets.length > 1}
                <button type="button" class="grid h-9 w-8 place-items-center rounded-lg text-ink/50 transition hover:bg-sand/70 hover:text-ink disabled:opacity-25" aria-label="Move up" disabled={busy || index === 0} on:click={() => move(index, -1)}><ArrowUp size={15} /></button>
                <button type="button" class="grid h-9 w-8 place-items-center rounded-lg text-ink/50 transition hover:bg-sand/70 hover:text-ink disabled:opacity-25" aria-label="Move down" disabled={busy || index === widgets.length - 1} on:click={() => move(index, 1)}><ArrowDown size={15} /></button>
              {/if}
              <button type="button" class="grid h-9 w-8 place-items-center rounded-lg text-ink/40 transition hover:bg-red-50 hover:text-red-600" aria-label="Remove chat widget" disabled={busy} on:click={() => (removeIndex = index)}><Trash2 size={15} /></button>
            </div>
          {/if}
        </article>
      {/each}
      <p class="mt-1 text-xs text-ink/50">
        Colours, greeting and bubble style come from tawk.to (Widget Appearance).
        <a class="font-medium text-forest hover:underline dark:text-goldfinch-gold" href={TAWK_DASHBOARD} target="_blank" rel="noopener noreferrer">Open tawk.to</a>
      </p>
    </section>
  {/if}
</div>

<ConfirmModal
  open={removeIndex !== null}
  title="Remove this chat widget?"
  message="The chat stops showing on the website. You can add it again later with the same tawk.to code."
  on:cancel={() => (removeIndex = null)}
  on:confirm={confirmRemove}
/>

<!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={sheet}
  class="sheet"
  aria-labelledby="chat-sheet-title"
  on:cancel|preventDefault={closeEditor}
  on:pointerdown={(event) => (downOnBackdrop = event.target === sheet)}
  on:click={(event) => {
    if (downOnBackdrop && event.target === sheet) closeEditor();
    downOnBackdrop = false;
  }}
>
  {#if draft}
    <form class="flex h-full flex-col" on:submit|preventDefault={saveDraft}>
      <header class="flex items-start justify-between gap-4 border-b border-ink/10 px-6 py-5">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-forest/70 dark:text-goldfinch-gold/80">Live chat</p>
          <h2 id="chat-sheet-title" class="mt-1 text-xl font-semibold text-ink">{editIndex >= 0 ? 'Edit chat widget' : 'Add chat widget'}</h2>
        </div>
        <button type="button" class="grid h-9 w-9 place-items-center rounded-full text-ink/55 transition hover:bg-sand/70 hover:text-ink" aria-label="Close" on:click={closeEditor}><X size={18} /></button>
      </header>

      <div class="grid flex-1 content-start gap-8 overflow-y-auto px-6 py-6">
        <!-- 1 · Connect -->
        <section class="grid gap-3">
          <h3 class="step"><span>1</span>Connect tawk.to</h3>
          <label class="grid gap-1.5 text-sm">
            <span class="text-ink/70">Name <span class="text-ink/40">(only the team sees it)</span></span>
            <input class="field" maxlength="80" placeholder="e.g. Main chat" bind:value={draft.name} />
          </label>

          {#if !draft.replacing && validWidgetIds(draft)}
            <div class="flex flex-wrap items-center gap-3 rounded-[10px] bg-emerald-500/[0.07] px-4 py-3 ring-1 ring-emerald-500/20">
              <CircleCheck size={18} class="shrink-0 text-emerald-600" />
              <div class="min-w-0 flex-1 text-sm">
                <p class="font-medium text-ink">Connected to tawk.to</p>
                <p class="truncate font-mono text-[11px] text-ink/55">{draft.property_id} / {draft.widget_id}</p>
              </div>
              <button type="button" class="text-xs font-semibold text-forest hover:underline dark:text-goldfinch-gold" on:click={() => draft && (draft.replacing = true)}>Replace code</button>
            </div>
          {:else}
            <label class="grid gap-1.5 text-sm">
              <span class="text-ink/70">Widget Code</span>
              <textarea
                class={`field min-h-[112px] py-2.5 font-mono text-xs leading-relaxed ${codeState === 'invalid' ? 'field-bad' : codeState === 'found' ? 'field-good' : ''}`}
                placeholder="<!--Start of Tawk.to Script--> …"
                spellcheck="false"
                bind:value={draft.code}
              ></textarea>
            </label>
            {#if codeState === 'found' && detected}
              <p class="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"><Check size={14} /> Widget found · <span class="font-mono">{detected.widget_id}</span></p>
            {:else if codeState === 'invalid'}
              <p class="text-xs font-medium text-red-600">No tawk.to widget in this text. Copy the whole Widget Code again.</p>
            {:else}
              <p class="text-xs text-ink/55">
                In tawk.to, open your chat widget settings and copy the Widget Code.
                <a class="font-medium text-forest hover:underline dark:text-goldfinch-gold" href={TAWK_DASHBOARD} target="_blank" rel="noopener noreferrer">Open tawk.to</a>
              </p>
            {/if}
            <p class="text-[11px] text-ink/45">Only the widget's ID is kept. The website builds the tawk.to script itself.</p>
          {/if}
        </section>

        <!-- 2 · Pages -->
        <section class="grid gap-3">
          <h3 class="step"><span>2</span>Pages</h3>
          <div class="segmented" role="radiogroup" aria-label="Pages">
            {#each PAGE_MODES as mode}
              <button type="button" role="radio" aria-checked={draft.pages === mode.value} class:on={draft.pages === mode.value} on:click={() => draft && (draft.pages = mode.value)}>{mode.label}</button>
            {/each}
          </div>
          {#if draft.pages !== 'all'}
            <div class="flex flex-wrap gap-2">
              {#each CHAT_PAGE_PRESETS as preset}
                {@const on = draft.paths.includes(preset.path)}
                <button type="button" class={`chip ${on ? 'chip-on' : ''}`} aria-pressed={on} on:click={() => togglePath(preset.path)}>
                  {#if on}<Check size={13} />{/if}{preset.label}
                </button>
              {/each}
              {#each draft.paths.filter((p) => !CHAT_PAGE_PRESETS.some((x) => x.path === p)) as path}
                <button type="button" class="chip chip-on" aria-label={`Remove ${path}`} on:click={() => togglePath(path)}>
                  <span class="font-mono">{path}</span><X size={12} />
                </button>
              {/each}
            </div>
            <div class="flex gap-2">
              <input
                class="field"
                placeholder="Another page, e.g. /tours/serengeti-migration-safari"
                aria-label="Page address"
                bind:value={draft.newPath}
                on:keydown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addPath();
                  }
                }}
              />
              <button type="button" class="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-ink/10 bg-surface px-3 text-xs font-semibold text-ink shadow-sm transition hover:bg-sand/70" on:click={addPath}><Plus size={14} /> Add</button>
            </div>
            <p class="text-[11px] text-ink/45">A section includes the pages under it, in every language. "Safaris & tours" covers each tour page.</p>
          {/if}
        </section>

        <!-- 3 · Devices -->
        <section class="grid gap-3">
          <h3 class="step"><span>3</span>Devices</h3>
          <div class="segmented" role="radiogroup" aria-label="Devices">
            {#each DEVICE_OPTIONS as option}
              {@const Icon = option.icon}
              <button type="button" role="radio" aria-checked={draft.devices === option.value} class:on={draft.devices === option.value} on:click={() => draft && (draft.devices = option.value)}>
                <Icon size={15} />{option.label}
              </button>
            {/each}
          </div>
        </section>

        <!-- 4 · Placement -->
        <section class="grid gap-3">
          <h3 class="step"><span>4</span>Placement</h3>
          <div class="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Placement">
            {#each PLACEMENTS as option}
              {@const on = draft.placement === option.value}
              <button type="button" role="radio" aria-checked={on} class={`tile ${on ? 'tile-on' : ''}`} on:click={() => draft && (draft.placement = option.value)}>
                {@render placementFigure(option.value, draft.lift, true)}
                <span class="grid gap-0.5 text-left">
                  <span class="text-sm font-semibold text-ink">{option.label}</span>
                  <span class="text-xs text-ink/55">{option.hint}</span>
                </span>
              </button>
            {/each}
          </div>
          <label class="mt-1 grid gap-2 text-sm">
            <span class="flex items-center justify-between text-ink/70">Extra height <span class="font-mono text-xs text-ink">{draft.lift ? `+${draft.lift} px` : 'None'}</span></span>
            <input type="range" min="0" max={MAX_CHAT_LIFT} step="4" class="w-full accent-forest" bind:value={draft.lift} />
          </label>
          <p class="text-[11px] text-ink/45">The chat always stays above bars at the foot of the screen, such as the booking bar on tour pages.</p>
        </section>
      </div>

      {#if formError}
        <p class="mx-6 mb-3 rounded-[10px] bg-red-500/[0.07] px-4 py-2.5 text-sm font-medium text-red-700 ring-1 ring-red-500/20 dark:text-red-300" role="alert">{formError}</p>
      {/if}
      <footer class="flex items-center justify-end gap-2 border-t border-ink/10 bg-surface px-6 py-4">
        <button type="button" class="h-10 rounded-xl px-4 text-sm font-semibold text-ink/70 transition hover:bg-sand/70 hover:text-ink" on:click={closeEditor}>Cancel</button>
        <button type="submit" class="inline-flex h-10 items-center gap-2 rounded-xl bg-forest px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-deep-green disabled:opacity-50" disabled={busy}>
          {busy ? 'Saving...' : editIndex >= 0 ? 'Save widget' : 'Add widget'}
        </button>
      </footer>
    </form>
  {/if}
</dialog>

<style>
  .sheet {
    margin: 0 0 0 auto;
    height: 100dvh;
    max-height: 100dvh;
    width: min(560px, 100vw);
    max-width: 100vw;
    padding: 0;
    border: 0;
    background: rgb(var(--c-surface));
    color: inherit;
    box-shadow: -24px 0 60px -30px rgb(15 23 20 / 0.45);
  }
  .sheet[open] {
    animation: sheet-in 280ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .sheet::backdrop {
    background: rgb(15 23 20 / 0.35);
    backdrop-filter: blur(2px);
  }
  @keyframes sheet-in {
    from {
      transform: translateX(40px);
      opacity: 0;
    }
  }

  .field {
    height: 2.5rem;
    width: 100%;
    min-width: 0;
    border-radius: 10px;
    border: 1px solid rgb(var(--c-ink) / 0.12);
    background: rgb(var(--c-surface));
    padding-inline: 0.75rem;
    font-size: 0.875rem;
    outline: none;
    transition: border-color 150ms, box-shadow 150ms;
  }
  textarea.field {
    height: auto;
  }
  .field:focus {
    border-color: rgb(var(--c-forest));
    box-shadow: 0 0 0 3px rgb(var(--c-forest) / 0.15);
  }
  .field-good,
  .field-good:focus {
    border-color: rgb(16 185 129 / 0.7);
    box-shadow: 0 0 0 3px rgb(16 185 129 / 0.12);
  }
  .field-bad,
  .field-bad:focus {
    border-color: rgb(239 68 68 / 0.6);
    box-shadow: 0 0 0 3px rgb(239 68 68 / 0.1);
  }

  .step {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    font-size: 0.95rem;
    font-weight: 600;
    color: rgb(var(--c-ink));
  }
  .step span {
    display: grid;
    height: 1.4rem;
    width: 1.4rem;
    place-items: center;
    border-radius: 999px;
    background: rgb(var(--c-ink) / 0.06);
    font-size: 0.72rem;
    font-weight: 600;
    color: rgb(var(--c-ink) / 0.7);
  }

  .segmented {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px;
    justify-self: start;
    border-radius: 12px;
    background: rgb(var(--c-ink) / 0.05);
    padding: 4px;
  }
  .segmented button {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    border-radius: 9px;
    padding: 0.45rem 0.85rem;
    font-size: 0.8rem;
    font-weight: 500;
    color: rgb(var(--c-ink) / 0.65);
    transition: background 150ms, color 150ms, box-shadow 150ms;
  }
  .segmented button:hover {
    color: rgb(var(--c-ink));
  }
  .segmented button.on {
    background: rgb(var(--c-surface));
    color: rgb(var(--c-ink));
    font-weight: 600;
    box-shadow: 0 1px 3px rgb(15 23 20 / 0.12);
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    border-radius: 999px;
    border: 1px solid rgb(var(--c-ink) / 0.14);
    background: rgb(var(--c-surface));
    padding: 0.35rem 0.75rem;
    font-size: 0.75rem;
    font-weight: 500;
    color: rgb(var(--c-ink) / 0.7);
    transition: border-color 150ms, background 150ms, color 150ms;
  }
  .chip:hover {
    border-color: rgb(var(--c-forest) / 0.45);
  }
  .chip-on {
    border-color: rgb(var(--c-forest));
    background: rgb(var(--c-forest) / 0.08);
    color: rgb(var(--c-forest));
    font-weight: 600;
  }

  .tile {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    border-radius: 12px;
    border: 1px solid rgb(var(--c-ink) / 0.12);
    background: rgb(var(--c-surface));
    padding: 0.75rem;
    transition: border-color 150ms, box-shadow 150ms;
  }
  .tile:hover {
    border-color: rgb(var(--c-forest) / 0.4);
  }
  .tile-on {
    border-color: rgb(var(--c-forest));
    box-shadow: 0 0 0 3px rgb(var(--c-forest) / 0.12);
  }

  /* The placement figure: a small screen, the WhatsApp and chat buttons in its corner. */
  .figure {
    position: relative;
    display: block;
    flex-shrink: 0;
    width: 56px;
    height: 64px;
    border-radius: 9px;
    border: 1px solid rgb(var(--c-ink) / 0.12);
    background: linear-gradient(180deg, rgb(var(--c-sand) / 0.55), rgb(var(--c-sand) / 0.2));
    overflow: hidden;
  }
  .figure-lg {
    width: 64px;
    height: 88px;
  }
  .figure-bar {
    position: absolute;
    inset: 7px 9px auto 9px;
    height: 4px;
    border-radius: 4px;
    background: rgb(var(--c-ink) / 0.12);
    box-shadow: 0 9px 0 rgb(var(--c-ink) / 0.07), 0 18px 0 rgb(var(--c-ink) / 0.07);
  }
  .figure-stack {
    position: absolute;
    right: 7px;
    bottom: 6px;
    display: grid;
    gap: 4px;
    transition: margin 200ms ease;
  }
  .dot {
    display: block;
    width: 12px;
    height: 12px;
    border-radius: 999px;
  }
  .figure-lg .dot {
    width: 15px;
    height: 15px;
  }
  .dot-wa {
    background: #25d366;
  }
  .dot-chat {
    background: rgb(var(--c-ink) / 0.85);
  }
</style>
