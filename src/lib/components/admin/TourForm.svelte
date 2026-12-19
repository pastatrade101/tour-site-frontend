<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import {
    ArrowLeft,
    Compass,
    FileText,
    Images,
    Languages,
    ListChecks,
    Plus,
    Save,
    Search,
    Trash2,
    X
  } from '@lucide/svelte';
  import { can } from '$lib/admin-session';
  import { api } from '$lib/api/client';
  import AdminButton from '$lib/components/admin/AdminButton.svelte';
  import AdminFormInput from '$lib/components/admin/AdminFormInput.svelte';
  import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
  import AdminRichText from '$lib/components/admin/AdminRichText.svelte';
  import AdminSelect from '$lib/components/admin/AdminSelect.svelte';
  import AdminTextArea from '$lib/components/admin/AdminTextArea.svelte';
  import AdminTranslationTabs from './AdminTranslationTabs.svelte';
  import { hasRichContent, toPlainText } from '$lib/richText';
  import AiAssistButton from '$lib/components/admin/AiAssistButton.svelte';
  import AdminToolbar from '$lib/components/admin/AdminToolbar.svelte';
  import MediaPicker from '$lib/components/admin/MediaPicker.svelte';
  import SeoPanel from '$lib/components/admin/SeoPanel.svelte';
  import SeoDrawer from '$lib/components/admin/seo/SeoDrawer.svelte';
  import ErrorState from '$lib/components/public/ErrorState.svelte';
  import LoadingState from '$lib/components/public/LoadingState.svelte';
  import ToastStack from '$lib/components/admin/ToastStack.svelte';
  import type { TravelStyle } from '$lib/types';

  type Option = {
    label: string;
    value: string;
  };

  type MediaItem = {
    file_name: string;
    file_url: string;
    thumbnail_url?: string | null;
    id: string;
  };

  type PublishStatus = 'draft' | 'published' | 'archived';

  type Toast = {
    id: string;
    message: string;
    type: 'error' | 'success';
  };

  export let mode: 'create' | 'edit' = 'create';
  export let tourId = '';

  type TabKey = 'basics' | 'trip' | 'highlights' | 'media' | 'seo' | 'translations';

  /**
   * Seven stacked sections were one long scroll with Save at the far bottom.
   * Translations is listed here but only rendered once the tour has an id.
   */
  const TABS = [
    ['basics', FileText, 'Basics'],
    ['trip', Compass, 'Trip details'],
    ['highlights', ListChecks, 'Highlights'],
    ['media', Images, 'Media'],
    ['seo', Search, 'SEO'],
    ['translations', Languages, 'Translations']
  ] as const;

  let activeTab: TabKey = 'basics';
  /** The required fields only go red once someone has tried to save. */
  let attemptedSave = false;

  const statusOptions = [
    { label: 'Draft', value: 'draft' },
    { label: 'Published', value: 'published' },
    { label: 'Archived', value: 'archived' }
  ];

  const budgetTierOptions = [
    { label: 'Not set', value: '' },
    { label: 'Budget', value: 'budget' },
    { label: 'Mid-range', value: 'mid_range' },
    { label: 'Luxury', value: 'luxury' },
    { label: 'Ultra luxury', value: 'ultra_luxury' }
  ];

  let loading = mode === 'edit';
  let loadingOptions = true;
  let saving = false;
  let error = '';
  let slugManuallyEdited = false;
  let toasts: Toast[] = [];

  let destinationOptions: Option[] = [{ label: 'No destination', value: '' }];
  let categoryOptions: Option[] = [{ label: 'No category', value: '' }];
  let specialistOptions: Option[] = [{ label: 'No specialist', value: '' }];
  let travelStyleOptions: Option[] = [];
  let mediaItems: MediaItem[] = [];
  /** The tour as loaded, for the SEO preview's fallbacks (meta_title, translations). */
  let loadedTour: Record<string, unknown> = {};
  /** Address and status as last saved: what is live right now. */
  let savedSlug = '';
  let savedStatus = '';

  let form = {
    banner_image_url: '',
    budget_tier: '',
    category_id: '',
    currency: 'USD',
    customization_intro: '',
    customization_options: [''] as string[],
    destination_ids: [] as string[],
    difficulty_level: '',
    duration_days: '1',
    duration_nights: '0',
    end_location: '',
    experience_type: '',
    full_description: '',
    group_size_max: '',
    group_size_min: '',
    highlights: [''] as string[],
    is_available: true,
    is_featured: false,
    is_popular: false,
    main_image_url: '',
    meta_description: '',
    minimum_age: '',
    og_image_url: '',
    persona_tags: '',
    price_from: '0',
    seo_title: '',
    short_description: '',
    slug: '',
    specialist_id: '',
    start_location: '',
    status: 'draft' as PublishStatus,
    title: ''
  };

  // Live context handed to the AI co-pilot so its drafts fit the trip.
  const aiContext = () => ({
    title: form.title || undefined,
    destination: selectedDestinationLabels().join(', ') || undefined,
    duration_days: Number(form.duration_days) || undefined,
    budget_tier: form.budget_tier || undefined,
    highlights: highlightPlainList().join('\n') || undefined,
    short_description: form.short_description || undefined,
    // The co-pilot reads and writes prose, not markup — full_description is
    // rich text now, so it is flattened on the way out and re-paragraphed on
    // the way back in by the editor itself.
    full_description: toPlainText(form.full_description) || undefined
  });

  const showToast = (message: string, type: Toast['type'] = 'success') => {
    const id = crypto.randomUUID();
    toasts = [{ id, message, type }, ...toasts].slice(0, 4);
    setTimeout(() => {
      toasts = toasts.filter((toast) => toast.id !== id);
    }, 3500);
  };

  const dismissToast = (event: CustomEvent<string>) => {
    toasts = toasts.filter((toast) => toast.id !== event.detail);
  };

  // Coerce to string first — number <input>s bind as numbers in Svelte, so these
  // helpers must tolerate non-string values (otherwise .trim() throws on save).
  const slugify = (value: unknown) =>
    String(value ?? '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

  const stringList = (value: unknown) =>
    String(value ?? '')
      .split(/[\n,]/)
      .map((item) => item.trim())
      .filter(Boolean);

  const highlightPlainList = () =>
    form.highlights
      .map((item) => toPlainText(item).trim())
      .filter(Boolean);

  const cleanHighlights = () =>
    form.highlights
      .map((item) => String(item ?? '').trim())
      .filter((item) => hasRichContent(item));

  const selectedDestinationLabels = () =>
    form.destination_ids
      .map((id) => destinationOptions.find((option) => option.value === id)?.label)
      .filter(Boolean) as string[];

  const isDestinationSelected = (id: string) => form.destination_ids.includes(id);

  const toggleDestination = (id: string) => {
    if (!id) return;
    form.destination_ids = isDestinationSelected(id)
      ? form.destination_ids.filter((current) => current !== id)
      : [...form.destination_ids, id];
  };

  const removeDestination = (id: string) => {
    form.destination_ids = form.destination_ids.filter((current) => current !== id);
  };

  const selectedPersonaKeys = () => stringList(form.persona_tags);
  const isTravelStyleSelected = (key: string) => selectedPersonaKeys().includes(key);
  const toggleTravelStyle = (key: string) => {
    const current = selectedPersonaKeys();
    form.persona_tags = (current.includes(key)
      ? current.filter((value) => value !== key)
      : [...current, key]
    ).join(', ');
  };

  const addHighlight = () => {
    form.highlights = [...form.highlights, ''];
  };

  const removeHighlight = (index: number) => {
    const next = form.highlights.filter((_, currentIndex) => currentIndex !== index);
    form.highlights = next.length ? next : [''];
  };

  const addCustomizationOption = () => {
    form.customization_options = [...form.customization_options, ''];
  };

  const removeCustomizationOption = (index: number) => {
    const next = form.customization_options.filter((_, currentIndex) => currentIndex !== index);
    form.customization_options = next.length ? next : [''];
  };

  const nullableNumber = (value: unknown) => {
    const text = String(value ?? '').trim();
    return text === '' ? null : Number(text);
  };

  $: if (!slugManuallyEdited) {
    form.slug = slugify(form.title);
  }

  const loadOptions = async () => {
    loadingOptions = true;

    try {
      const [destinations, categories, specialists, media, travelStyles] = await Promise.all([
        api.destinations.list({ limit: 100, status: 'all' }),
        api.categories.list({ limit: 100, status: 'all' }),
        api.specialists.list({ limit: 100, status: 'all' }),
        $can('media.view') ? api.media.list({ file_type: 'image', limit: 100 }) : null,
        api.travelStyles.list({ limit: 100, status: 'all' })
      ]);

      destinationOptions = [
        ...destinations.data.items.map((destination) => ({
          label: String(destination.name ?? destination.slug ?? 'Untitled destination'),
          value: String(destination.id)
        }))
      ];

      categoryOptions = [
        { label: 'No category', value: '' },
        ...categories.data.items.map((category) => ({
          label: String(category.name ?? category.slug ?? 'Untitled category'),
          value: String(category.id)
        }))
      ];

      specialistOptions = [
        { label: 'No specialist', value: '' },
        ...specialists.data.items.filter((specialist) => specialist.id).map((specialist) => {
          const name = String(specialist.name ?? 'Untitled specialist');
          const role = String(specialist.role ?? '').trim();
          return {
            label: role ? `${name} - ${role}` : name,
            value: String(specialist.id)
          };
        })
      ];

      travelStyleOptions = (travelStyles.data.items as TravelStyle[])
        .filter((style) => style.persona?.trim() && style.status !== 'archived')
        .map((style) => ({
          label: style.name,
          value: slugify(style.persona)
        }))
        .filter((option, index, options) => option.value && options.findIndex((item) => item.value === option.value) === index);

      mediaItems = (media?.data.items ?? []) as MediaItem[];
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : 'Unable to load form options.', 'error');
    } finally {
      loadingOptions = false;
    }
  };

  const loadTour = async () => {
    if (mode !== 'edit' || !tourId) return;
    loading = true;
    error = '';

    try {
      const response = await api.tours.get(tourId);
      const tour = response.data as Record<string, unknown>;
      loadedTour = tour;
      savedSlug = String(tour.slug ?? '');
      savedStatus = String(tour.status ?? '');
      const tourDestinationIds = Array.isArray(tour.tour_destinations)
        ? (tour.tour_destinations as Array<Record<string, unknown>>)
            .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
            .map((row) => String(row.destination_id ?? ''))
            .filter(Boolean)
        : [];
      const primaryDestinationId = String(tour.destination_id ?? '');

      form = {
        banner_image_url: String(tour.banner_image_url ?? ''),
        budget_tier: String(tour.budget_tier ?? ''),
        category_id: String(tour.category_id ?? ''),
        currency: String(tour.currency ?? 'USD'),
        customization_intro: String(tour.customization_intro ?? ''),
        customization_options: Array.isArray(tour.customization_options) && tour.customization_options.length
          ? tour.customization_options.map(String)
          : [''],
        destination_ids: [...new Set([...tourDestinationIds, primaryDestinationId].filter(Boolean))],
        difficulty_level: String(tour.difficulty_level ?? ''),
        duration_days: String(tour.duration_days ?? '1'),
        duration_nights: String(tour.duration_nights ?? '0'),
        end_location: String(tour.end_location ?? ''),
        experience_type: String(tour.experience_type ?? ''),
        full_description: String(tour.full_description ?? ''),
        group_size_max: tour.group_size_max === null || tour.group_size_max === undefined ? '' : String(tour.group_size_max),
        group_size_min: tour.group_size_min === null || tour.group_size_min === undefined ? '' : String(tour.group_size_min),
        highlights: Array.isArray(tour.highlights) && tour.highlights.length ? tour.highlights.map(String) : [''],
        is_available: Boolean(tour.is_available ?? true),
        is_featured: Boolean(tour.is_featured),
        is_popular: Boolean(tour.is_popular),
        main_image_url: String(tour.main_image_url ?? ''),
        meta_description: String(tour.meta_description ?? ''),
        minimum_age: tour.minimum_age === null || tour.minimum_age === undefined ? '' : String(tour.minimum_age),
        og_image_url: String(tour.og_image_url ?? tour.og_image ?? ''),
        persona_tags: Array.isArray(tour.persona_tags) ? tour.persona_tags.join(', ') : '',
        price_from: String(tour.price_from ?? '0'),
        seo_title: String(tour.seo_title ?? tour.meta_title ?? ''),
        short_description: String(tour.short_description ?? ''),
        slug: String(tour.slug ?? ''),
        specialist_id: String(tour.specialist_id ?? (tour.specialist as Record<string, unknown> | null | undefined)?.id ?? ''),
        start_location: String(tour.start_location ?? ''),
        status: (tour.status ?? 'draft') as PublishStatus,
        title: String(tour.title ?? '')
      };

      slugManuallyEdited = true;
    } catch (requestError) {
      error = requestError instanceof Error ? requestError.message : 'Unable to load tour.';
    } finally {
      loading = false;
    }
  };

  const payload = () => ({
    banner_image_url: form.banner_image_url || null,
    budget_tier: form.budget_tier || null,
    category_id: form.category_id || null,
    currency: String(form.currency ?? '').trim().toUpperCase() || 'USD',
    customization_intro: form.customization_intro.trim() || null,
    customization_options: form.customization_options.map((option) => option.trim()).filter(Boolean),
    destination_id: form.destination_ids[0] || null,
    destination_ids: form.destination_ids,
    difficulty_level: form.difficulty_level || null,
    duration_days: Number(form.duration_days || 1),
    duration_nights: Number(form.duration_nights || 0),
    end_location: form.end_location || null,
    experience_type: form.experience_type || null,
    full_description: form.full_description || null,
    group_size_max: nullableNumber(form.group_size_max),
    group_size_min: nullableNumber(form.group_size_min),
    highlights: cleanHighlights(),
    is_available: form.is_available,
    is_featured: form.is_featured,
    is_popular: form.is_popular,
    main_image_url: form.main_image_url || null,
    meta_description: form.meta_description || null,
    minimum_age: nullableNumber(form.minimum_age),
    og_image_url: form.og_image_url || null,
    persona_tags: stringList(form.persona_tags),
    price_from: Number(form.price_from || 0),
    seo_title: form.seo_title || null,
    short_description: form.short_description || null,
    slug: String(form.slug ?? '').trim(),
    specialist_id: form.specialist_id || null,
    start_location: form.start_location || null,
    status: form.status,
    title: String(form.title ?? '').trim()
  });

  /**
   * Title, slug and duration used to be gated by the browser's own `required`.
   * That never covered both ways in: the page header's Save calls saveTour()
   * directly, which is not a form submit, so those checks simply did not run.
   * Splitting the form across tabs would have broken the other path too — a
   * `required` control on an inactive panel is present but unfocusable, and
   * Chrome then refuses to submit while reporting it only to the console.
   *
   * So the rules live here, in one place both paths go through, mirroring
   * backend/src/schemas/tours.schema.ts.
   */
  $: titleError = form.title.trim().length < 2 ? 'Title must be at least 2 characters.' : '';
  $: slugError = form.slug.trim().length < 2 ? 'Slug must be at least 2 characters.' : '';
  $: durationError =
    !Number.isInteger(Number(form.duration_days)) || Number(form.duration_days) < 1
      ? 'Duration must be a whole number of days, at least 1.'
      : '';
  $: currencyError =
    String(form.currency ?? '').trim().length !== 3 ? 'Currency must be a 3-letter code, e.g. USD.' : '';

  $: tabError = {
    basics: attemptedSave && Boolean(titleError || slugError),
    trip: attemptedSave && Boolean(durationError || currencyError),
    highlights: false,
    media: false,
    seo: false,
    translations: false
  } as Record<TabKey, boolean>;

  const selectTab = (tab: TabKey) => {
    activeTab = tab;
    // `main` is the admin layout's scroll container, so each tab starts at its
    // own top rather than inheriting the last one's scroll position.
    if (typeof document !== 'undefined') document.querySelector('main')?.scrollTo({ top: 0 });
  };

  /** Save blocked by a field on a panel the editor cannot see: go there, then say why. */
  const failOn = (tab: TabKey, message: string) => {
    selectTab(tab);
    showToast(message, 'error');
  };

  let seoDrawer: SeoDrawer | undefined;

  const saveTour = async () => {
    if (saving) return;
    attemptedSave = true;
    if (titleError) return failOn('basics', titleError);
    if (slugError) return failOn('basics', slugError);
    if (durationError) return failOn('trip', durationError);
    if (currencyError) return failOn('trip', currencyError);

    saving = true;

    try {
      if (mode === 'edit') {
        await api.tours.update(tourId, payload());
        showToast('Tour updated successfully.');
      } else {
        const created = await api.tours.create(payload());
        const newId = (created.data as { id?: string } | null)?.id;
        if (newId) await seoDrawer?.saveFor(newId);
        showToast('Tour created successfully.');
      }

      await goto('/admin/tours');
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : 'Unable to save tour.', 'error');
    } finally {
      saving = false;
    }
  };

  onMount(async () => {
    await loadOptions();
    await loadTour();
  });
</script>

<ToastStack {toasts} on:dismiss={dismissToast} />

<div class="mx-auto grid w-full max-w-[1500px] gap-6">
  <AdminPageHeader
    eyebrow="Tour Management"
    title={mode === 'edit' ? 'Edit Tour' : 'New Tour'}
    description={mode === 'edit'
      ? 'Update tour details, CMS publishing status, AI matching data, media, and SEO metadata.'
      : 'Create a CMS-ready tour package with publishing controls, AI matching data, image assets, and SEO metadata.'}
    secondaryLabel="Back to tours"
    actionLabel={mode === 'edit' ? 'Save Changes' : 'Create Tour'}
    actionIcon={Save}
    on:secondary={() => goto('/admin/tours')}
    on:action={saveTour}
  />

  {#if loading}
    <LoadingState message="Loading tour..." />
  {:else if error}
    <ErrorState message={error} />
  {:else}
    <!--
      Panels are CSS-hidden, never {#if}-unmounted. AdminTranslationTabs
      refetches and replaces its draft on mount, so unmounting it would discard
      a half-typed translation the moment someone clicked another tab.
      The toggle sits on a bare wrapper: `hidden` on an element that also
      carries a display utility would lose to it.
    -->
    <form class="grid gap-6" novalidate on:submit|preventDefault={saveTour}>
      <div class="flex flex-wrap items-center gap-3">
        <div class="flex min-w-0 flex-1 gap-1 overflow-x-auto rounded-2xl border border-ink/10 bg-surface p-1.5 shadow-sm" data-guide="tour-tabs">
          {#each TABS as [tab, Icon, label] (tab)}
            <!-- Translations needs a saved tour to attach to. -->
            {#if tab !== 'translations' || (mode === 'edit' && tourId)}
              <button
                class={`flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/20 ${
                  activeTab === tab ? 'bg-forest text-white shadow-sm' : 'text-ink/55 hover:bg-sand/50 hover:text-ink'
                }`}
                type="button"
                aria-current={activeTab === tab}
                on:click={() => selectTab(tab)}
              >
                <Icon size={15} />
                {label}
                {#if tabError[tab]}
                  <span class="h-1.5 w-1.5 rounded-full bg-clay" title="Something here is blocking the save"></span>
                {/if}
              </button>
            {/if}
          {/each}
        </div>
        <SeoDrawer
          bind:this={seoDrawer}
          type="tours"
          entityId={mode === 'edit' && tourId ? tourId : null}
          record={{ ...loadedTour, ...form }}
          saved={mode === 'edit' ? loadedTour : null}
          bind:title={form.seo_title}
          bind:description={form.meta_description}
          bind:shareImage={form.og_image_url}
          on:toast={(event) => showToast(event.detail.message, event.detail.type)}
        />
      </div>

      <!-- ── Basics ──────────────────────────────────────────────────────── -->
      <div class="grid gap-6" class:hidden={activeTab !== 'basics'}>
      <section class="rounded-[10px] border border-ink/10 bg-surface p-5 shadow-[0_18px_50px_rgba(57,61,50,0.06)]">
        <div class="mb-5 flex items-start justify-between gap-4">
          <div>
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-forest/70">Core details</p>
            <h2 class="mt-1 text-xl font-bold text-ink">Tour information</h2>
          </div>
          <AdminButton variant="secondary" type="button" on:click={() => goto('/admin/tours')}>
            <ArrowLeft size={16} />
            Back
          </AdminButton>
        </div>

        <div class="grid gap-4 md:grid-cols-2">
          <div class="grid gap-1.5">
            <AdminFormInput label="Title" name="title" bind:value={form.title} />
            {#if attemptedSave && titleError}
              <span class="text-[11px] font-semibold text-clay">{titleError}</span>
            {/if}
          </div>
          <label class="grid gap-2 text-sm font-medium text-ink">
            <span>Slug</span>
            <input
              class="h-11 rounded-2xl border border-ink/10 bg-surface px-3 text-sm outline-none shadow-sm transition focus:border-forest focus:ring-2 focus:ring-forest/15"
              name="slug"
              bind:value={form.slug}
              on:input={() => (slugManuallyEdited = true)}
            />
            {#if attemptedSave && slugError}
              <span class="text-[11px] font-semibold text-clay">{slugError}</span>
            {/if}
          </label>
        </div>

        <div class="mt-4 grid gap-4 md:grid-cols-3">
          <AdminSelect label="Status" name="status" bind:value={form.status} options={statusOptions} />
          <AdminSelect label="Category" name="category_id" bind:value={form.category_id} options={categoryOptions} />
          <AdminSelect label="Trip specialist" name="specialist_id" bind:value={form.specialist_id} options={specialistOptions} />
        </div>

        <div class="mt-4 grid gap-2">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span class="text-[13px] font-semibold text-ink/65">Destinations</span>
              <p class="mt-0.5 text-xs text-ink/45">Select every destination this tour visits. The first selected item is the primary destination used by older pages and reports.</p>
            </div>
            {#if form.destination_ids.length}
              <button class="inline-flex h-9 items-center gap-1.5 rounded-md border border-ink/10 bg-surface px-3 text-xs font-bold text-ink/60 transition hover:border-red-200 hover:text-red-700" type="button" on:click={() => (form.destination_ids = [])}>
                <X size={14} /> Clear
              </button>
            {/if}
          </div>

          {#if form.destination_ids.length}
            <div class="flex flex-wrap gap-2">
              {#each form.destination_ids as id, index (id)}
                {@const option = destinationOptions.find((item) => item.value === id)}
                {#if option}
                  <span class="inline-flex max-w-full items-center gap-2 rounded-md border border-forest/15 bg-forest/5 px-3 py-2 text-sm font-semibold text-forest">
                    {#if index === 0}
                      <span class="rounded bg-goldfinch-gold/25 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-heading">Primary</span>
                    {/if}
                    <span class="truncate">{option.label}</span>
                    <button class="text-forest/55 transition hover:text-red-700" type="button" aria-label={`Remove ${option.label}`} on:click={() => removeDestination(id)}>
                      <X size={14} />
                    </button>
                  </span>
                {/if}
              {/each}
            </div>
          {/if}

          <div class="grid max-h-56 gap-2 overflow-y-auto rounded-md border border-ink/10 bg-black/[0.02] p-2 sm:grid-cols-2 lg:grid-cols-3">
            {#each destinationOptions as option (option.value)}
              <button
                type="button"
                class={`flex min-h-11 items-center justify-between gap-3 rounded-md border px-3 py-2 text-left text-sm transition ${
                  isDestinationSelected(option.value)
                    ? 'border-forest/45 bg-forest/10 text-heading'
                    : 'border-transparent bg-surface text-ink/68 hover:border-ink/10 hover:bg-sand/55'
                }`}
                aria-pressed={isDestinationSelected(option.value)}
                on:click={() => toggleDestination(option.value)}
              >
                <span class="min-w-0 truncate font-semibold">{option.label}</span>
                <span class={`grid h-5 w-5 shrink-0 place-items-center rounded border text-[11px] font-black ${
                  isDestinationSelected(option.value) ? 'border-forest bg-forest text-white' : 'border-ink/15 text-transparent'
                }`}>✓</span>
              </button>
            {/each}
          </div>
        </div>

        <div class="mt-4 grid gap-4">
          <div class="grid gap-1.5">
            <div class="flex justify-end gap-1.5">
              <AiAssistButton task="write_short" label="Write" getContext={aiContext} on:apply={(e) => (form.short_description = e.detail.text ?? form.short_description)} />
              <AiAssistButton task="improve" label="Improve" getContext={aiContext} getText={() => form.short_description} on:apply={(e) => (form.short_description = e.detail.text ?? form.short_description)} />
            </div>
            <AdminTextArea label="Short description" name="short_description" bind:value={form.short_description} rows={3} />
          </div>
          <div class="grid gap-1.5">
            <div class="flex justify-end gap-1.5">
              <AiAssistButton task="write_description" label="Write" getContext={aiContext} on:apply={(e) => (form.full_description = e.detail.text ?? form.full_description)} />
              <AiAssistButton task="improve" label="Improve" getContext={aiContext} getText={() => toPlainText(form.full_description)} on:apply={(e) => (form.full_description = e.detail.text ?? form.full_description)} />
              <AiAssistButton task="shorten" label="Shorten" getContext={aiContext} getText={() => toPlainText(form.full_description)} on:apply={(e) => (form.full_description = e.detail.text ?? form.full_description)} />
            </div>
            <AdminRichText label="Full description" name="full_description" bind:value={form.full_description} rows={10} />
          </div>
        </div>
      </section>

      <!-- Publishing flags sit with the status they qualify, not behind a tab
           of their own — they are three checkboxes, not a section. -->
      <section class="rounded-[10px] border border-ink/10 bg-surface p-5 shadow-[0_18px_50px_rgba(57,61,50,0.06)]">
        <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-forest/70">Publishing flags</p>
        <div class="mt-5 grid gap-3 md:grid-cols-3">
          <label class="flex items-center gap-3 rounded-2xl border border-ink/10 bg-sand/20 px-4 py-3 text-sm font-semibold text-ink">
            <input class="h-4 w-4 rounded border-ink/20 text-forest focus:ring-forest" type="checkbox" bind:checked={form.is_available} />
            Available for booking
          </label>
          <label class="flex items-center gap-3 rounded-2xl border border-ink/10 bg-sand/20 px-4 py-3 text-sm font-semibold text-ink">
            <input class="h-4 w-4 rounded border-ink/20 text-forest focus:ring-forest" type="checkbox" bind:checked={form.is_featured} />
            Featured tour
          </label>
          <label class="flex items-center gap-3 rounded-2xl border border-ink/10 bg-sand/20 px-4 py-3 text-sm font-semibold text-ink">
            <input class="h-4 w-4 rounded border-ink/20 text-forest focus:ring-forest" type="checkbox" bind:checked={form.is_popular} />
            Popular tour
          </label>
        </div>
      </section>
      </div>

      <!-- ── Trip details ────────────────────────────────────────────────── -->
      <div class="grid gap-6" class:hidden={activeTab !== 'trip'}>
      <section class="rounded-[10px] border border-ink/10 bg-surface p-5 shadow-[0_18px_50px_rgba(57,61,50,0.06)]">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-forest/70">Trip customization</p>
            <h2 class="mt-1 text-lg font-bold text-ink">Ways travellers can customize this tour</h2>
          </div>
          <button class="inline-flex h-9 items-center gap-1.5 rounded-md border border-forest/25 bg-forest/5 px-3 text-xs font-bold text-forest transition hover:bg-forest hover:text-white" type="button" on:click={addCustomizationOption}>
            <Plus size={14} /> Add option
          </button>
        </div>

        <div class="mt-5">
          <AdminTextArea label="Introduction" name="customization_intro" bind:value={form.customization_intro} rows={3} placeholder="Explain how this specific tour can be adjusted." />
        </div>

        <div class="mt-4 grid gap-2.5 sm:grid-cols-2">
          {#each form.customization_options as _option, index}
            <div class="grid min-w-0 grid-cols-[minmax(0,1fr)_40px] items-end gap-2">
              <AdminFormInput label={`Option ${index + 1}`} name={`customization_option_${index}`} bind:value={form.customization_options[index]} placeholder="Add a Zanzibar extension" />
              <button
                class="grid h-11 w-10 place-items-center rounded-md border border-ink/10 bg-surface text-ink/45 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-35"
                type="button"
                aria-label={`Remove customization option ${index + 1}`}
                disabled={form.customization_options.length === 1}
                on:click={() => removeCustomizationOption(index)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          {/each}
        </div>
      </section>

      <section class="rounded-[10px] border border-ink/10 bg-surface p-5 shadow-[0_18px_50px_rgba(57,61,50,0.06)]">
        <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-forest/70">Pricing and logistics</p>
        <div class="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div class="grid gap-1.5">
            <AdminFormInput label="Duration days" name="duration_days" type="number" min={1} bind:value={form.duration_days} />
            {#if attemptedSave && durationError}
              <span class="text-[11px] font-semibold text-clay">{durationError}</span>
            {/if}
          </div>
          <AdminFormInput label="Duration nights" name="duration_nights" type="number" bind:value={form.duration_nights} />
          <AdminFormInput label="Price from" name="price_from" type="number" step={0.01} bind:value={form.price_from} />
          <div class="grid gap-1.5">
            <AdminFormInput label="Currency" name="currency" bind:value={form.currency} placeholder="USD" />
            {#if attemptedSave && currencyError}
              <span class="text-[11px] font-semibold text-clay">{currencyError}</span>
            {/if}
          </div>
        </div>

        <div class="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <AdminFormInput label="Group size min" name="group_size_min" type="number" bind:value={form.group_size_min} />
          <AdminFormInput label="Group size max" name="group_size_max" type="number" bind:value={form.group_size_max} />
          <AdminFormInput label="Minimum age" name="minimum_age" type="number" bind:value={form.minimum_age} />
          <AdminFormInput label="Difficulty level" name="difficulty_level" bind:value={form.difficulty_level} placeholder="Easy, Moderate, Challenging" />
        </div>

        <div class="mt-4 grid gap-4 md:grid-cols-2">
          <AdminFormInput label="Start location" name="start_location" bind:value={form.start_location} />
          <AdminFormInput label="End location" name="end_location" bind:value={form.end_location} />
        </div>
      </section>
      </div>

      <!-- ── Highlights ──────────────────────────────────────────────────── -->
      <div class="grid gap-6" class:hidden={activeTab !== 'highlights'}>
      <section class="rounded-[10px] border border-ink/10 bg-surface p-5 shadow-[0_18px_50px_rgba(57,61,50,0.06)]">
        <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-forest/70">AI matching</p>
        <div class="mt-5 grid gap-4 md:grid-cols-2">
          <AdminFormInput label="Experience type" name="experience_type" bind:value={form.experience_type} placeholder="safari, beach, trekking" />
          <AdminSelect label="Budget tier" name="budget_tier" bind:value={form.budget_tier} options={budgetTierOptions} />
        </div>

        <div class="mt-4 grid gap-2">
          <div>
            <span class="text-[13px] font-semibold text-ink/65">Travel styles</span>
            <p class="mt-0.5 text-xs text-ink/45">Attach this tour to one or more persona-enabled Travel Styles.</p>
          </div>
          {#if loadingOptions}
            <div class="h-11 animate-pulse rounded-md bg-sand/70"></div>
          {:else if travelStyleOptions.length}
            <div class="flex flex-wrap gap-2" role="group" aria-label="Travel styles">
              {#each travelStyleOptions as style}
                <button
                  type="button"
                  aria-pressed={isTravelStyleSelected(style.value)}
                  class={`inline-flex min-h-10 items-center rounded-md border px-3.5 py-2 text-sm font-semibold transition ${isTravelStyleSelected(style.value) ? 'border-forest bg-forest text-white shadow-sm' : 'border-ink/15 bg-black/[0.02] text-ink hover:border-forest/40 hover:bg-sand/60'}`}
                  on:click={() => toggleTravelStyle(style.value)}
                >
                  {style.label}
                </button>
              {/each}
            </div>
          {:else}
            <p class="rounded-md border border-dashed border-ink/15 bg-sand/35 px-3.5 py-3 text-sm text-ink/55">
              No persona-enabled Travel Styles are available. Add a Persona key on the Travel Styles page first.
            </p>
          {/if}
          {#if selectedPersonaKeys().some((key) => !travelStyleOptions.some((style) => style.value === key))}
            <p class="text-xs leading-5 text-amber-700">
              Existing unmatched keys are preserved: {selectedPersonaKeys().filter((key) => !travelStyleOptions.some((style) => style.value === key)).join(', ')}
            </p>
          {/if}
        </div>

        <div class="mt-4 grid gap-1.5">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span class="text-[13px] font-semibold text-ink/65">Highlights</span>
              <p class="mt-0.5 text-xs text-ink/45">Each item renders as a bullet. Use light formatting only when it improves scanning.</p>
            </div>
            <div class="flex gap-2">
              <AiAssistButton task="suggest_highlights" label="Suggest highlights" getContext={aiContext} on:apply={(e) => (form.highlights = (e.detail.items ?? []).length ? (e.detail.items ?? []).map(String) : form.highlights)} />
              <button class="inline-flex h-9 items-center gap-1.5 rounded-md border border-ink/10 bg-surface px-3 text-xs font-bold text-ink transition hover:border-forest/25 hover:bg-sand/55" type="button" on:click={addHighlight}>
                <Plus size={14} /> Add
              </button>
            </div>
          </div>

          <div class="grid gap-3">
            {#each form.highlights as _highlight, index}
              <div class="grid gap-2 rounded-[8px] border border-ink/10 bg-sand/20 p-3 sm:grid-cols-[1fr_auto] sm:items-start">
                <AdminRichText label={`Bullet ${index + 1}`} name={`highlight_${index}`} bind:value={form.highlights[index]} rows={3} headings="none" placeholder="e.g. Private game drives in Serengeti" />
                <button
                  class="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-red-200 bg-surface px-3 text-xs font-bold text-red-700 transition hover:bg-red-50 sm:mt-6"
                  type="button"
                  on:click={() => removeHighlight(index)}
                >
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            {/each}
          </div>
        </div>
      </section>
      </div>

      <!-- ── Media ───────────────────────────────────────────────────────── -->
      <div class="grid gap-6" class:hidden={activeTab !== 'media'}>
      <section class="rounded-[10px] border border-ink/10 bg-surface p-5 shadow-[0_18px_50px_rgba(57,61,50,0.06)]">
        <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-forest/70">Media</p>
        <p class="mt-1 text-sm text-ink/60">Choose images from the Media Library or paste a URL manually.</p>

        {#if loadingOptions}
          <p class="mt-4 rounded-2xl bg-sand/45 px-4 py-3 text-sm text-ink/60">Loading image options...</p>
        {/if}

        <div class="mt-5 grid gap-4 lg:grid-cols-2">
          <div class="rounded-[8px] border border-ink/10 bg-sand/20 p-4">
            <MediaPicker label="Main image" media={mediaItems} bind:value={form.main_image_url} />
          </div>
          <div class="rounded-[8px] border border-ink/10 bg-sand/20 p-4">
            <MediaPicker label="Banner image" media={mediaItems} bind:value={form.banner_image_url} />
          </div>
        </div>
        <p class="mt-3 text-[13px] text-ink/55">The image shown when this tour is shared is set on the SEO tab.</p>
      </section>

      </div>

      <!-- ── SEO ─────────────────────────────────────────────────────────── -->
      <div class="grid gap-6" class:hidden={activeTab !== 'seo'}>
      <SeoPanel
        record={{ ...loadedTour, ...form }}
        bind:seoTitle={form.seo_title}
        bind:metaDescription={form.meta_description}
        bind:shareImage={form.og_image_url}
        slug={form.slug}
        status={form.status}
        {savedSlug}
        {savedStatus}
        entityId={mode === 'edit' && tourId ? tourId : null}
        {mediaItems}
      >
        <AiAssistButton slot="actions" task="seo_meta" label="Generate SEO" getContext={aiContext} on:apply={(e) => { form.seo_title = e.detail.seo_title || form.seo_title; form.meta_description = e.detail.meta_description || form.meta_description; }} />
      </SeoPanel>
      </div>

      <!-- ── Translations (saved tours only — needs an id) ────────────────── -->
      {#if mode === 'edit' && tourId}
        <div class:hidden={activeTab !== 'translations'}>
          <AdminTranslationTabs entityType="tours" entityId={tourId} on:toast={(event) => showToast(event.detail.message, event.detail.type ?? 'success')} />
        </div>
      {/if}

      <!--
        Sticky rather than pinned to a flex column: this is a page, and the
        admin layout's <main> is the scroll container, so bottom-0 holds the
        bar against the bottom of the visible area whichever tab is open.
      -->
      <AdminToolbar className="sticky bottom-0 z-20 flex flex-col gap-3 shadow-[0_-8px_24px_rgba(57,61,50,0.06)] sm:flex-row sm:items-center sm:justify-between">
        <p class="text-sm text-ink/60">Save changes to make this tour available in the CMS.</p>
        <div class="flex gap-3">
          <AdminButton variant="secondary" type="button" on:click={() => goto('/admin/tours')}>Cancel</AdminButton>
          <AdminButton type="submit" disabled={saving}>
            <Save size={16} />
            {saving ? 'Saving...' : mode === 'edit' ? 'Save Changes' : 'Create Tour'}
          </AdminButton>
        </div>
      </AdminToolbar>
    </form>
  {/if}
</div>
