<script lang="ts">
  import WhatsAppIcon from '$lib/components/public/WhatsAppIcon.svelte';
  import { t } from '$lib/i18n/ui';
  import {
    ArrowRight,
    CalendarRange,
    Check,
    MapPinned,
    Route,
    Wallet
  } from '@lucide/svelte';
  import { page } from '$app/stores';
  import FAQAccordion from '$lib/components/public/FAQAccordion.svelte';
  import StylePlannerBand from '$lib/components/public/StylePlannerBand.svelte';
  import HeroFacts from '$lib/components/public/HeroFacts.svelte';
  import { planTripHref, resolvePlanHref } from '$lib/planHref';
  import { onDestroy } from 'svelte';
  import { trackCta } from '$lib/analytics';
  import { plannerHref, resetPlannerHref } from '$lib/plannerContext';
  import HomeAdvisorNote from '$lib/components/public/home/HomeAdvisorNote.svelte';
  import HomeTravellerStories from '$lib/components/public/home/HomeTravellerStories.svelte';
  import { advisorNoteEnabled, advisorNoteFromBlock } from '$lib/advisorNote';
  import Img from '$lib/components/public/Img.svelte';
  import JsonLd from '$lib/components/public/JsonLd.svelte';
  import RichText from '$lib/components/public/RichText.svelte';
  import TravellerMomentsMarquee from '$lib/components/public/TravellerMomentsMarquee.svelte';
  import TourCard from '$lib/components/public/TourCard.svelte';
  import { currency, formatUsd } from '$lib/currency';
  import { cdnUrl, imgUrl, srcsetFor, variantSrc, variantsOf } from '$lib/img';
  import { publicSettings, settingText } from '$lib/settings';
  import { defaultStyleLandingContent, stayPhotosWithChoices } from '$lib/safariStyleLanding';
  import { breadcrumbLd, faqLd } from '$lib/seo';
  import { getTourDestinations } from '$lib/tourDestinations';
  import { toMetaText, toPlainText } from '$lib/richText';
  import type { FAQ, Review, ReviewSummary, Tour, TourCategory } from '$lib/types';
  import type { PageData } from './$types';

  export let data: PageData;

  type HomeSection = {
    section_key?: string;
    title?: string | null;
    subtitle?: string | null;
    extra_data?: Record<string, unknown> | null;
  };
  type PlanningStep = { title: string; body: string };

  /*
   * The filter buckets. Ranges are data; the words around them come from the
   * dictionary, so all three lists are reactive — a filter bar built once would
   * keep whichever language it first rendered in.
   *
   * The day labels are composed rather than written out, because "Days" is the
   * only translatable part of "3–4 Days".
   */
  const DAY_RANGES = [
    { key: '3-4', range: '3–4', test: (days: number) => days >= 3 && days <= 4 },
    { key: '5-6', range: '5–6', test: (days: number) => days >= 5 && days <= 6 },
    { key: '7-8', range: '7–8', test: (days: number) => days >= 7 && days <= 8 },
    { key: '9-10', range: '9–10', test: (days: number) => days >= 9 && days <= 10 },
    { key: '11+', range: '11+', test: (days: number) => days >= 11 }
  ];
  $: DAY_BUCKETS = DAY_RANGES.map((bucket) => ({ ...bucket, label: `${bucket.range} ${$t('label.days_cap')}` }));

  /*
   * Prices are authored in USD because that is how the team quotes, and the
   * label is formatted into the visitor's selected currency at render time —
   * these used to read "Under $1,500" whatever currency the site was showing.
   * The thresholds themselves stay USD so the filter keeps matching the USD
   * price_from it is filtering on.
   */
  const PRICE_RANGES = [
    { key: 'u1500', from: 0, to: 1500, test: (price: number) => price > 0 && price < 1500 },
    { key: '1500-3000', from: 1500, to: 3000, test: (price: number) => price >= 1500 && price < 3000 },
    { key: '3000-5000', from: 3000, to: 5000, test: (price: number) => price >= 3000 && price < 5000 },
    { key: '5000+', from: 5000, to: 0, test: (price: number) => price >= 5000 }
  ];
  $: PRICE_BUCKETS = PRICE_RANGES.map((bucket) => ({
    ...bucket,
    label: !bucket.from
      ? `${$t('label.under')} ${formatUsd(bucket.to, $currency)}`
      : bucket.to
        ? `${formatUsd(bucket.from, $currency)}–${formatUsd(bucket.to, $currency)}`
        : `${formatUsd(bucket.from, $currency)}+`
  }));

  $: TIER_LABELS = {
    budget: $t('tier.budget'),
    mid_range: $t('tier.mid_range'),
    'mid-range': $t('tier.mid_range'),
    comfort: $t('tier.comfort'),
    luxury: $t('tier.luxury'),
    premium_luxury: $t('tier.premium_luxury')
  } as Record<string, string>;
  const GUIDE_ICONS = [CalendarRange, MapPinned, Wallet, Route];

  $: category = data.category as TourCategory | null;
  $: tours = (data.tours ?? []) as Tour[];
  $: otherStyles = (data.otherStyles ?? []) as TourCategory[];
  $: faqs = (data.faqs ?? []) as FAQ[];
  $: reviews = (data.reviews ?? []) as Review[];
  $: galleryItems = (data.galleryItems ?? []) as Array<Record<string, unknown>>;
  $: reviewSummary = (data.reviewSummary ?? null) as ReviewSummary | null;
  $: homeSections = (data.homeSections ?? []) as HomeSection[];
  $: homeByKey = Object.fromEntries(homeSections.map((section) => [section.section_key, section]));

  $: origin = $page.url.origin;
  $: title = category?.meta_title?.trim() || (category ? `${category.name} | Goldfinch Adventures` : 'Safari Style');
  $: description = toMetaText(
    category?.meta_description || category?.short_description || category?.description || 'Explore this Goldfinch safari style.',
    170
  );
  $: standfirst = category?.short_description?.trim() || toMetaText(toPlainText(category?.description), 240);
  $: highlights = (category?.highlights ?? []).map((item) => toPlainText(item).trim()).filter(Boolean);
  $: landing = category?.landing_page_content ?? defaultStyleLandingContent(category ?? {});
  $: trustChips = landing.trustChips;
  // A photo the admin chose for a level in this style's page editor wins over the automatic one.
  $: stayPhotos = stayPhotosWithChoices(data.stayPhotos, landing.planner?.stayPhotos);
  /**
   * The hero's trust line, back into the items it was joined from.
   *
   * It arrives as one string because an editor types it as one — but set as a
   * paragraph it breaks wherever the line happens to run out, so "Local
   * Tanzania support" lands half on one line and half on the next. Split, each
   * item wraps as a whole or not at all. The separators an editor might
   * plausibly type are all accepted; a comma is not, because plenty of these
   * phrases contain one.
   */
  $: trustItems = String(landing.hero.trustLine ?? '')
    .split(/[·•|]/)
    .map((item) => item.trim())
    .filter(Boolean);
  // The hero lists points, it does not carry prose: a trust line written as a
  // sentence or two is left to the introduction above it, which says the same.
  $: trustPoints = trustItems.filter((item) => item.length <= 60);
  $: heroVariants = variantsOf(category, 'image_url');
  $: heroPreloadType = heroVariants?.avif ? 'image/avif' : heroVariants ? 'image/webp' : undefined;
  $: heroPreloadSrcset = heroVariants ? srcsetFor(heroVariants, heroVariants.avif ? 'avif' : 'webp') : '';
  $: heroPreloadHref = variantSrc(heroVariants, 1800, heroVariants?.avif ? 'avif' : 'webp') || imgUrl(category?.image_url, 1600, 72);

  $: destinations = [...new Map(tours.flatMap((tour) => getTourDestinations(tour)).map((place) => [place.slug, place])).values()];
  $: destinationNames = destinations.map((place) => place.name);
  $: planningNotes = category?.planning_notes ?? {};
  $: bestMonths = (category?.best_months ?? []).map(Number).filter((month) => month >= 1 && month <= 12);
  $: prices = tours.map((tour) => Number(tour.price_from ?? 0)).filter((price) => price > 0);
  $: featuredTour = tours.find((tour) => tour.is_popular) || tours.find((tour) => tour.is_featured) || tours[0] || null;
  $: derivedPlanningBlocks = [
    {
      title: 'Best time to go',
      body: bestMonths.length
        ? `${bestMonths.map((month) => ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][month - 1]).join(', ')} are highlighted in the CMS for this safari style. We refine the timing around wildlife, weather and availability.`
        : `The best season depends on the wildlife, pace and places you want. We match your dates to the strongest version of ${category?.name ?? 'this trip'}.`,
      links: [{ label: 'Read our Tanzania travel advice', href: '/expert-advice' }]
    },
    {
      title: 'Best safari parks',
      body: destinationNames.length
        ? `${destinationNames.slice(0, 6).join(', ')}${destinationNames.length > 6 ? ' and more' : ''} appear across the published trips for this safari style.`
        : 'We recommend the right parks after checking your dates, starting point and preferred pace.',
      links: destinations.length
        ? destinations.slice(0, 6).map((place) => ({ label: place.name, href: `/destinations/${place.slug}` }))
        : [{ label: 'Explore safari destinations', href: '/destinations' }]
    },
    {
      title: 'Travel costs',
      body: planningNotes.costs?.trim() || (prices.length
        ? `Published ideas currently start between ${formatUsd(Math.min(...prices), $currency)} and ${formatUsd(Math.max(...prices), $currency)} per person. Dates, group size and lodge standard shape the final quote.`
        : 'Pricing is tailored to your dates, group size, route and preferred comfort level.'),
      links: [{ label: 'Read our safari planning advice', href: '/expert-advice' }]
    },
    {
      title: 'Route planning',
      body: planningNotes.route?.trim() || (destinationNames.length
        ? `A strong starting route connects ${destinationNames.slice(0, 4).join(', ')}. We adjust the order, travel time and number of nights around your trip.`
        : 'Your route is built around your dates, starting point, available time and priorities.'),
      links: [{ label: `Request a ${(category?.name ?? 'safari').toLowerCase()} plan`, href: '#lead-form' }]
    }
  ];
  $: planningBlocks = category?.landing_page_content?.planningGuide?.blocks ?? derivedPlanningBlocks;

  $: planningSection = homeByKey.planning_process;
  $: planningExtra = (planningSection?.extra_data ?? {}) as Record<string, unknown>;
  $: cmsPlanningSteps = Array.isArray(planningExtra.steps) ? planningExtra.steps as Array<Record<string, unknown>> : [];
  $: planningSteps = (category?.landing_page_content?.howItsPlanned?.steps
    ? category.landing_page_content.howItsPlanned.steps.map((step) => ({ title: step.title, body: step.text }))
    : cmsPlanningSteps.length
      ? cmsPlanningSteps.map((step) => ({ title: String(step.title ?? ''), body: String(step.body ?? step.text ?? '') }))
      : landing.howItsPlanned.steps.map((step) => ({ title: step.title, body: step.text }))) as PlanningStep[];

  let duration = 'all';
  let comfort = 'all';
  let price = 'all';
  let appliedDuration = 'all';
  let appliedComfort = 'all';
  let appliedPrice = 'all';
  let visibleCount = 6;

  $: filteredTours = tours.filter((tour) => {
    const days = Number(tour.duration_days ?? 0);
    const cost = Number(tour.price_from ?? 0);
    const durationMatch = appliedDuration === 'all' || DAY_BUCKETS.find((bucket) => bucket.key === appliedDuration)?.test(days);
    const comfortMatch = appliedComfort === 'all' || String(tour.budget_tier ?? '') === appliedComfort;
    const priceMatch = appliedPrice === 'all' || PRICE_BUCKETS.find((bucket) => bucket.key === appliedPrice)?.test(cost);
    return durationMatch && comfortMatch && priceMatch;
  });
  $: visibleTours = filteredTours.slice(0, visibleCount);
  $: comfortOptions = [...new Set(tours.map((tour) => String(tour.budget_tier ?? '')).filter(Boolean))];

  const applyFilters = () => {
    appliedDuration = duration;
    appliedComfort = comfort;
    appliedPrice = price;
    visibleCount = 6;
  };
  const resetFilters = () => {
    duration = comfort = price = appliedDuration = appliedComfort = appliedPrice = 'all';
    visibleCount = 6;
  };

  // Page CTAs stay with this enquiry; the global planner keeps its own context.
  const planHref = '#lead-form';
  // Where the form's empty "safari days" count begins: the middle length of this style's own published trips.
  $: tripLengths = tours.map((tour) => Number(tour.duration_days ?? 0)).filter((days) => Number.isInteger(days) && days > 0).sort((a, b) => a - b);
  $: typicalDays = tripLengths.length ? tripLengths[Math.floor((tripLengths.length - 1) / 2)] : undefined;

  /*
   * The hero's figures, each read from this style's published trips and left
   * out when it cannot be stood behind: a count of one is not a figure, and a
   * shortest trip, a longest or a lowest price is only stated when every trip
   * of the style was loaded — over part of the list it could be wrong. With
   * fewer than two there is no row to speak of, so none is drawn.
   */
  $: tourTotal = Math.max(Number(data.tourTotal ?? 0) || 0, tours.length);
  $: everyTrip = tours.length > 0 && tours.length >= tourTotal;
  $: shortest = tripLengths[0];
  $: longest = tripLengths[tripLengths.length - 1];
  $: figures = [
    tourTotal > 1 ? { value: String(tourTotal), label: $t('pg_tours.stat_itineraries') } : null,
    everyTrip && destinations.length > 1 ? { value: String(destinations.length), label: $t('pg_tours.stat_destinations') } : null,
    everyTrip && tripLengths.length
      ? { value: shortest === longest ? `${shortest} ${$t(shortest === 1 ? 'label.day' : 'label.days')}` : `${shortest}–${longest} ${$t('label.days')}`, label: $t('ui.trip_duration') }
      : null,
    everyTrip && prices.length ? { value: formatUsd(Math.min(...prices), $currency), label: `${$t('label.from')} · ${$t('label.per_person')}` } : null
  ].filter((figure): figure is NonNullable<typeof figure> => Boolean(figure?.value));
  $: heroFacts = figures.length > 1 ? figures : [];
  $: fullPlannerHref = planTripHref({ name: category?.name, slug: category?.slug, from: `safari style: ${category?.slug ?? ''}` });
  // The top bar's and footer's "Plan My Trip" open the planner for this style too.
  $: plannerHref.set(fullPlannerHref);
  onDestroy(resetPlannerHref);

  // Every way into the planner from this page records which button it was, so
  // the lead (and its Google Ads conversion) says where the visitor started.
  const planClick = (location: string, label: string) =>
    trackCta({ cta_name: label || 'Plan My Trip', cta_location: location });

  // This is a real editorial collection, not a thin filter page: expose the
  // category and the published trips it curates to search engines in one
  // compact, truthful graph.
  $: categorySchema = category
    ? {
        '@type': 'CollectionPage',
        name: category.name,
        description: toMetaText(category.meta_description || category.short_description || category.description || '', 160),
        url: `${origin}/safari-styles/${category.slug}`,
        ...(category.image_url ? { image: cdnUrl(category.image_url) } : {}),
        ...(tours.length
          ? {
              mainEntity: {
                '@type': 'ItemList',
                itemListElement: tours.slice(0, 24).map((tour, index) => ({
                  '@type': 'ListItem',
                  position: index + 1,
                  name: tour.title,
                  url: `${origin}/tours/${tour.slug}`
                }))
              }
            }
          : {})
      }
    : null;

  $: waDigits = (settingText($publicSettings, 'whatsapp_number') || settingText($publicSettings, 'contact_phone') || '255754600905').replace(/[^0-9]/g, '');
  $: whatsappHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(`Hello Goldfinch Adventures, I would like help planning ${category?.name ?? 'my safari'}.`)}`;
</script>

<svelte:head>
  {#if category?.image_url}
    <link rel="preload" as="image" href={heroPreloadHref} imagesrcset={heroPreloadSrcset || undefined} imagesizes="100vw" type={heroPreloadType} fetchpriority="high" />
  {/if}
</svelte:head>

{#if category}
  <JsonLd data={breadcrumbLd(origin, [
    { name: 'Home', path: '/' },
    { name: 'Safari Styles', path: '/safari-styles' },
    { name: category.name, path: `/safari-styles/${category.slug}` }
  ])} />
  {#if categorySchema}<JsonLd data={categorySchema} />{/if}

  <!-- 2 · Hero -->
  <!-- The headline and the enquiry form share the hero, so a visitor can
       start planning without scrolling: side by side from a laptop up, the
       headline first and the form straight under it on anything narrower.
       The section itself does not clip — the form's calendar may open past
       its bottom edge — so the photograph is clipped in its own box, and
       z-10 keeps whatever opens out of the form above the sections below.
       The minimum height is the form's tallest step plus the padding, so
       moving between steps does not push the rest of the page down. -->
  <section data-hero class="relative isolate z-10 bg-deep-green">
    <!-- On a phone the photograph sits behind the headline only and fades
         into the green the form stands on; stretched down the whole stacked
         hero it would be an enlarged sliver of itself. -->
    <div class="absolute inset-x-0 top-0 h-[520px] overflow-hidden lg:inset-0 lg:h-auto">
      {#if category.image_url}
        <!-- Anchored to the top, so a landscape photo in a shorter frame loses
             ground rather than the faces in the upper half of it. -->
        <Img record={category} fields={['image_url']} alt="" width={1920} sizes="100vw" eager className="absolute inset-0 h-full w-full object-cover object-top" />
      {/if}
      <div class="absolute inset-0 bg-gradient-to-t from-deep-green via-black/50 to-black/25 lg:from-black/80 lg:via-black/45 lg:to-black/15"></div>
      <!-- Beside the form the words sit mid-height, so they get their own shade from the left. -->
      <div class="absolute inset-0 hidden bg-gradient-to-r from-black/55 via-black/20 to-transparent lg:block"></div>
    </div>
    <div class="container-shell relative grid gap-8 py-10 md:py-12 lg:min-h-[700px] lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:items-center lg:gap-14 lg:py-14">
      <!-- One column beside the form on a wide screen. Below that it dissolves
           into the grid, so on a phone the figures come straight after the
           headline and the form follows them. -->
      <div class="contents text-white lg:block">
        <div class="order-1 max-w-2xl">
          <span class="inline-flex items-center rounded-md bg-white/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white ring-1 ring-white/25 backdrop-blur">{landing.hero.eyebrow}</span>
          <h1 class="mt-5 font-serif text-4xl font-semibold leading-[1.05] tracking-tight text-white sm:text-5xl xl:text-6xl">{landing.hero.headline}</h1>
          <p class="mt-5 max-w-xl text-base leading-relaxed text-white/90 md:text-lg">{landing.hero.subheadline}</p>
        </div>
        <!-- With nothing to show above the form, the block steps out of the
             stacked layout instead of leaving its gap behind. -->
        <div class="order-2 max-w-2xl lg:mt-7 {heroFacts.length || trustPoints.length ? '' : 'hidden lg:block'}">
          <!-- The form is the hero's own way to ask for a plan, so the only
               button left here is the one that leads somewhere else. Beside
               the form it has a place; stacked on a phone or tablet it would
               be a second button ahead of the one that matters, so it is
               left out there — the trip ideas are the next thing down the
               page anyway. -->
          <a href="#trip-ideas" class="hidden items-center justify-center rounded-md border border-white/35 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20 lg:inline-flex">{landing.hero.secondaryCtaLabel}</a>
          {#if heroFacts.length}
            <!-- What this style actually holds — how many trips, where they go,
                 how long they run, what they start from — as figures. -->
            <div class="lg:mt-7">
              <HeroFacts facts={heroFacts} label={$t('ui.tour_collection_details')} />
            </div>
          {/if}
          {#if trustPoints.length}
            <!-- Each item carries its own leading dot rather than sitting between
                 shared separators. Separators belong to the gaps, and a gap that
                 lands at a line break leaves a mark dangling off the end of one
                 line — this way every line starts on a dot and ends on a word,
                 at any width.

                 Nothing here forbids wrapping. A short item still moves to
                 the next line whole, because that is how a wrapping row lays
                 its items out; one that is wider than the column folds inside
                 it rather than running on behind the form and off the page.
                 The dot is set against the first line for the same reason. -->
            <ul class="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] leading-5 text-white/80 sm:gap-x-5 sm:text-sm {heroFacts.length ? 'mt-5' : ''} lg:mt-6">
              {#each trustPoints as item, index (index)}
                <li class="flex min-w-0 items-start gap-2">
                  <span class="mt-[7.5px] h-[5px] w-[5px] shrink-0 rounded-full bg-goldfinch-gold" aria-hidden="true"></span>
                  {item}
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      </div>
      <!-- Every "request a plan" link on the page still points here. -->
      <div id="lead-form" class="order-3 w-full max-w-[520px] scroll-mt-28 lg:order-none lg:max-w-none">
        <StylePlannerBand
          layout="hero"
          eyebrow={landing.planner.label}
          title={landing.planner.headline}
          description={landing.planner.intro}
          categoryName={category.name}
          categorySlug={category.slug}
          daysStart={typicalDays}
          {stayPhotos}
          visual={category.image_url ? category : null}
        />
      </div>
    </div>
  </section>

  <!-- 3 · Trust chips -->
  <section class="hidden bg-deep-green md:block">
    <div class="container-shell">
      <ul class="grid grid-cols-4 divide-x divide-white/10">
        {#each trustChips as chip}
          <li class="group flex items-center gap-3 px-4 py-4 transition-transform hover:-translate-y-0.5">
            <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-goldfinch-gold text-heading"><Check size={14} strokeWidth={3} /></span>
            <span class="min-w-0 text-[15px] font-normal leading-snug text-white md:text-base">{chip}</span>
          </li>
        {/each}
      </ul>
    </div>
  </section>

  <!-- 4 · Overview -->
  <section class="bg-surface py-14 md:py-20">
    <div class="container-shell grid items-center gap-10 md:grid-cols-2 md:gap-14">
      <div>
        <div class="inline-flex items-center gap-2"><span class="h-px w-6 bg-clay"></span><span class="text-xs font-semibold uppercase tracking-[0.15em] text-clay">{landing.overview.label}</span></div>
        <h2 class="mt-3 font-serif text-3xl font-semibold leading-[1.1] tracking-tight text-heading sm:text-4xl md:text-[40px]">{landing.overview.headline}</h2>
        <div class="mt-5 space-y-4 text-[15px] leading-relaxed text-ink/85 md:text-base">{#each landing.overview.paragraphs as paragraph}<RichText value={paragraph} />{/each}</div>
      </div>
      <div class="relative overflow-hidden rounded-[12px] border border-ink/10 bg-surface">
        {#if landing.overview.imageUrl || category.image_url}
          <Img src={(landing.overview.imageUrl || category.image_url) ?? undefined} alt={category.name} width={1100} sizes="(max-width: 768px) 92vw, 50vw" className="h-[320px] w-full object-cover object-top md:h-[440px]" />
        {/if}
      </div>
    </div>
  </section>

  <!-- 6 · Tour collection / itinerary fallback -->
  <section id="trip-ideas" class="scroll-mt-24 bg-surface py-14 md:py-16">
    <div class="container-shell">
      <div class="max-w-[1180px]">
        <div class="inline-flex items-center gap-2"><span class="h-px w-6 bg-clay"></span><span class="text-xs font-semibold uppercase tracking-[0.15em] text-clay">{landing.tourCollection.label}</span></div>
        <h2 class="mt-3 font-serif text-3xl font-semibold leading-[1.1] tracking-tight text-heading sm:text-4xl md:text-[40px]">{landing.tourCollection.headline}</h2>
        <p class="mt-3 max-w-[720px] text-[15px] leading-relaxed text-ink/65">{landing.tourCollection.subheadline}</p>
      </div>

      {#if tours.length}
        <div class="mt-8 rounded-[12px] border border-ink/10 bg-surface p-4 shadow-[0_8px_24px_rgba(57,61,50,0.04)] md:p-5">
          <div class="flex flex-col gap-3 md:flex-row md:items-end md:gap-4">
            <span class="shrink-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/65 md:pb-3">{$t('label.filter_by')}:</span>
            <div class="grid flex-1 grid-cols-1 gap-3 md:grid-cols-3">
              <label class="flex flex-col gap-1"><span class="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/65">{$t('filter.number_of_days')}</span><select bind:value={duration} class="gf-select h-11 w-full rounded-md border border-ink/20 bg-surface px-3 text-[13px] text-heading outline-none focus:border-clay"><option value="all">{$t('filter.all_durations')}</option>{#each DAY_BUCKETS as option}<option value={option.key}>{option.label}</option>{/each}</select></label>
              <label class="flex flex-col gap-1"><span class="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/65">{$t('filter.comfort_level')}</span><select bind:value={comfort} class="gf-select h-11 w-full rounded-md border border-ink/20 bg-surface px-3 text-[13px] text-heading outline-none focus:border-clay"><option value="all">{$t('filter.all_comfort_levels')}</option>{#each comfortOptions as option}<option value={option}>{TIER_LABELS[option] ?? option}</option>{/each}</select></label>
              <label class="flex flex-col gap-1"><span class="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/65">{$t('filter.price')}</span><select bind:value={price} class="gf-select h-11 w-full rounded-md border border-ink/20 bg-surface px-3 text-[13px] text-heading outline-none focus:border-clay"><option value="all">{$t('filter.all_prices')}</option>{#each PRICE_BUCKETS as option}<option value={option.key}>{option.label}</option>{/each}</select></label>
            </div>
            <div class="flex gap-2">
              <button type="button" on:click={applyFilters} class="inline-flex h-11 items-center justify-center rounded-md bg-deep-green px-5 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-forest">{$t('filter.apply')}</button>
              <button type="button" on:click={resetFilters} class="inline-flex h-11 items-center justify-center rounded-md border border-ink/20 bg-surface px-5 text-xs font-semibold uppercase tracking-[0.14em] text-heading hover:bg-canvas">{$t('label.reset')}</button>
            </div>
          </div>
        </div>

        {#if filteredTours.length}
          <div class="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {#each visibleTours as tour (tour.slug)}
              <TourCard {tour} />
            {/each}
          </div>
          <div class="mt-10 flex flex-col items-center gap-4 text-center">
            <p class="text-[13px] text-ink/65">{$t('ui.showing_n_of_total').replace('{n}', String(visibleTours.length)).replace('{total}', String(filteredTours.length)).replace('{noun}', landing.tourCollection.resultsNoun)}</p>
            {#if visibleCount < filteredTours.length}<button type="button" on:click={() => (visibleCount += 6)} class="inline-flex h-12 items-center justify-center rounded-md bg-deep-green px-7 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-forest">{landing.tourCollection.loadMoreLabel}</button>{/if}
            <a href={planHref} on:click={() => planClick('style_trip_list', 'Not sure which one fits')} class="text-[13px] font-semibold text-clay hover:text-goldfinch-gold">{$t('ui.not_sure_which_one_fits')}</a>
          </div>
        {:else}
          <div class="mt-8 rounded-[12px] border border-ink/10 bg-canvas p-8 text-center text-sm text-heading">{$t('ui.no_safari_options_match_these')}<button type="button" on:click={resetFilters} class="font-semibold text-clay underline underline-offset-4">{$t('ui.reset_the_filters')}</button>.</div>
        {/if}
      {:else}
        <article class="mt-8 grid overflow-hidden rounded-[10px] border border-ink/10 bg-surface shadow-sm md:grid-cols-2">
          <div class="relative min-h-[260px] bg-canvas">{#if category.image_url}<Img record={category} fields={['image_url']} alt={category.name} width={1000} sizes="(max-width: 768px) 100vw, 50vw" className="absolute inset-0 h-full w-full object-cover object-top" />{/if}<span class="absolute left-4 top-4 rounded-md bg-clay px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white">{$t('ui.custom_safari')}</span></div>
          <div class="flex flex-col justify-center p-6 md:p-9"><h3 class="font-serif text-2xl font-semibold text-heading">Custom {category.name}</h3><p class="mt-3 text-[15px] leading-7 text-ink/75">{$t('ui.a_route_designed_around_your')}</p><p class="mt-5 font-semibold text-heading">{$t('label.tailored_quote')}</p><a href={planHref} on:click={() => planClick('style_custom_card', 'Request a plan')} class="mt-5 inline-flex w-fit items-center gap-2 rounded-md bg-goldfinch-gold px-4 py-2.5 text-sm font-semibold text-heading">{$t('ui.request_a_plan')}<ArrowRight size={15} /></a></div>
        </article>
      {/if}
    </div>
  </section>

  <!-- 7 · Planning guide -->
  <section class="bg-surface py-14 md:py-20">
    <div class="container-shell">
      <div class="grid gap-10 lg:grid-cols-12 lg:gap-14">
        <div class="lg:col-span-7">
          <div class="inline-flex items-center gap-2"><span class="h-px w-6 bg-clay"></span><span class="text-xs font-semibold uppercase tracking-[0.15em] text-clay">{landing.planningGuide.label}</span></div>
          <h2 class="mt-3 font-serif text-3xl font-semibold leading-[1.1] tracking-tight text-heading sm:text-4xl md:text-[40px]">{landing.planningGuide.title}</h2>
          <p class="mt-5 max-w-[640px] text-[15px] leading-relaxed text-ink/85 md:text-base">{landing.planningGuide.intro}</p>
        </div>
        <aside class="lg:col-span-5">
          <div class="rounded-[12px] border border-ink/10 bg-canvas p-5 md:p-6">
            <div class="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/65">{$t('ui.in_this_guide')}</div>
            <ul class="mt-4 divide-y divide-ink/10">{#each planningBlocks as block, index}<li><a href={`#planning-${index + 1}`} class="group flex items-center gap-3 py-3"><span class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-ink/10 bg-surface text-clay"><svelte:component this={GUIDE_ICONS[index]} size={16} /></span><span class="text-[15px] font-medium text-heading group-hover:text-clay">{block.title}</span></a></li>{/each}</ul>
          </div>
        </aside>
      </div>
      <div class="mt-14 grid gap-x-14 gap-y-12 lg:grid-cols-2">
        {#each planningBlocks as block, index}
          <article id={`planning-${index + 1}`} class="scroll-mt-24 border-t border-ink/10 pt-8">
            <div class="flex items-center gap-4"><span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-ink/10 bg-surface text-clay"><svelte:component this={GUIDE_ICONS[index]} size={20} /></span><h3 class="font-sans text-xl font-semibold leading-snug text-heading md:text-2xl">{block.title}</h3></div>
            <RichText value={block.body} className="mt-3 max-w-[900px] text-[15px] leading-relaxed text-ink/85 md:text-base" />
            {#if 'links' in block && Array.isArray(block.links) && block.links.length}
              <p class="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-clay"><span aria-hidden="true">➔</span>{#each block.links as link, linkIndex}<span class="inline-flex items-center gap-2"><a href={resolvePlanHref(link.href, planHref)} on:click={() => resolvePlanHref(link.href, planHref) === planHref && planClick('style_planning_guide', link.label)} class="underline decoration-transparent underline-offset-4 hover:text-goldfinch-gold hover:decoration-goldfinch-gold">{link.label}</a>{#if linkIndex < block.links.length - 1}<span class="text-ink/55">|</span>{/if}</span>{/each}</p>
            {/if}
          </article>
        {/each}
      </div>
    </div>
  </section>

  <!-- 8 · Advisor — the shared card, with this safari style's own copy. -->
  {#if advisorNoteEnabled(homeByKey)}
    <div class="bg-surface">
      <HomeAdvisorNote {...advisorNoteFromBlock(landing.advisor, homeByKey)} />
    </div>
  {/if}

  <!-- 9 · How it is planned -->
  <section class="bg-surface py-14 md:py-20">
    <div class="container-shell">
      <div class="max-w-[1180px]"><div class="inline-flex items-center gap-2"><span class="h-px w-6 bg-clay"></span><span class="text-xs font-semibold uppercase tracking-[0.15em] text-clay">{category.landing_page_content?.howItsPlanned.label || String(planningExtra.eyebrow || landing.howItsPlanned.label)}</span></div><h2 class="mt-3 font-serif text-3xl font-semibold leading-[1.1] tracking-tight text-heading sm:text-4xl md:text-[44px]">{category.landing_page_content?.howItsPlanned.title || planningSection?.title || landing.howItsPlanned.title}</h2><p class="mt-4 max-w-[820px] text-base leading-relaxed text-ink/65">{category.landing_page_content?.howItsPlanned.intro || planningSection?.subtitle || landing.howItsPlanned.intro}</p></div>
      <div class="mt-10 grid gap-8 md:grid-cols-4 md:gap-6">{#each planningSteps as step, index}<article class="border-t border-ink/10 pt-5"><div class="font-serif text-4xl text-clay">{String(index + 1).padStart(2, '0')}</div><h3 class="mt-3 text-lg font-semibold text-heading">{step.title}</h3><p class="mt-2 text-sm leading-relaxed text-ink/65">{step.body}</p></article>{/each}</div>
    </div>
  </section>

  <!-- 10 · Homepage review slider -->
  <HomeTravellerStories
    eyebrow={landing.reviews.label}
    title={landing.reviews.title}
    subtitle={landing.reviews.intro}
    {reviews}
    summary={reviewSummary}
  />

  <TravellerMomentsMarquee images={galleryItems} />

  <!-- 11 · FAQ -->
  {#if faqs.length}
    <JsonLd data={faqLd(faqs.map((faq) => ({ q: faq.question, a: faq.answer })))} />
    <section class="border-t border-ink/10 bg-surface py-16 md:py-24">
      <div class="mx-auto max-w-[1040px] px-4 md:px-6">
        <div class="inline-flex items-center gap-2"><span class="h-px w-6 bg-clay"></span><span class="text-xs font-semibold uppercase tracking-[0.15em] text-clay">{$t('ui.faq')}</span></div>
        <h2 class="mt-3 font-serif text-3xl font-semibold leading-[1.1] tracking-tight text-heading sm:text-4xl md:text-[44px]">{landing.faq.title}</h2>
        <div class="mt-5 flex items-center gap-3"><span class="inline-flex h-9 w-9 items-center justify-center rounded-full bg-clay font-serif text-[15px] font-semibold text-white ring-1 ring-ink/20">G</span><div class="text-[13px] leading-tight"><div class="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/65">{$t('ui.answered_by')}</div><div class="mt-0.5 font-semibold text-heading">{landing.faq.answeredBy}</div></div></div>
        <div class="mt-12 md:mt-14"><FAQAccordion {faqs} /></div>
      </div>
    </section>
  {/if}

  <!-- 12 · Final CTA -->
  <section id="start-planning" class="scroll-mt-20 bg-deep-green py-14 text-white md:py-20">
    <div class="mx-auto max-w-4xl px-4 text-center md:px-6">
      <div class="inline-flex items-center gap-2"><span class="h-px w-6 bg-goldfinch-gold"></span><span class="text-xs font-semibold uppercase tracking-[0.15em] text-goldfinch-gold">{landing.finalCta.label}</span></div>
      <h2 class="mt-3 font-serif text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl md:text-5xl">{landing.finalCta.headline}</h2>
      <p class="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-white/70">{landing.finalCta.subheadline}</p>
      <ul class="mx-auto mt-7 grid max-w-2xl gap-3 sm:grid-cols-2">{#each landing.finalCta.proofs as proof}<li class="flex items-start gap-3 text-left text-sm text-white/90"><span class="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-goldfinch-gold text-heading"><Check size={12} /></span>{proof}</li>{/each}</ul>
      <div class="mt-8 flex flex-col items-center gap-4"><a href={planHref} on:click={() => planClick('style_final_cta', landing.finalCta.buttonLabel)} class="inline-flex items-center justify-center rounded-md bg-goldfinch-gold px-6 py-3 text-sm font-semibold text-heading hover:brightness-95">{landing.finalCta.buttonLabel}</a><a href={whatsappHref} target="_blank" rel="noopener noreferrer" data-track-location="safari_style_page" class="inline-flex items-center gap-2 text-sm text-white/70 underline decoration-white/25 underline-offset-4 hover:text-white"><WhatsAppIcon size={15} brand />{landing.finalCta.whatsappLabel}</a></div>
    </div>
  </section>

{:else}
  <section class="container-shell py-20 text-center"><h1 class="text-2xl font-bold text-heading">{$t('ui.safari_style_not_found')}</h1><a class="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-forest" href="/safari-styles">{$t('ui.all_safari_styles')}<ArrowRight size={16} /></a></section>
{/if}
