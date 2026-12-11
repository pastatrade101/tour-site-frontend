<script lang="ts">
  import TripDatePicker from '../TripDatePicker.svelte';
  import { locale, t } from '$lib/i18n/ui';
  import { localizeUrl } from '$lib/i18n';
  import { onDestroy, onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { ChevronDown } from '@lucide/svelte';
  import { trackEvent } from '$lib/analytics';
  import { resolvePlanHref } from '$lib/planHref';
  import Img from '../Img.svelte';
  import type { ImageVariantMap } from '$lib/img';

  type Cta = { label: string; href: string };
  type QuickLink = { label: string; href: string };
  /**
   * How a photograph meets the hero frame.
   *
   * 'contain' shows the whole photograph at any viewport — the default.
   * 'scale-down' is contain that never enlarges a small image beyond its real
   * pixels. 'cover' fills the frame and crops whatever does not fit, which is
   * what makes a picture look slightly enlarged.
   */
  type HeroImageFit = 'cover' | 'contain' | 'scale-down';
  type HeroSlide = {
    imageUrl: string;
    label?: string;
    href?: string;
    eyebrow?: string;
    title?: string;
    highlight?: string;
    description?: string;
    primaryLabel?: string;
    primaryHref?: string;
    secondaryLabel?: string;
    secondaryHref?: string;
    /** Overrides the section-wide fit for this slide only. */
    fit?: HeroImageFit | '';
  };

  const FIT_CLASS: Record<HeroImageFit, string> = {
    cover: 'object-cover',
    contain: 'object-contain',
    'scale-down': 'object-scale-down'
  };

  // Copy props default to undefined and fall back to translated text below, so
  // an omitted prop follows the visitor's language while an explicit '' from the
  // parent still hides that line, exactly as before.
  export let eyebrow = '';
  export let title: string | undefined = undefined;
  export let highlight: string | undefined = undefined;
  export let description = '';
  export let primaryCta: Cta | undefined = undefined;
  export let secondaryCta: Cta | undefined = undefined;
  export let imageUrl = '';
  export let imageVariants: ImageVariantMap = {};
  export let slides: HeroSlide[] = [];
  /**
   * Section-wide default; a slide may override it.
   *
   * 'contain' rather than 'cover': a hero that crops decides for the client
   * which half of their photograph a visitor sees, and on a tall phone that
   * is most of it. The whole picture is shown, and the blurred backdrop below
   * fills whatever the frame has left over.
   */
  export let imageFit: HeroImageFit = 'contain';
  /** Which part of a cropped photograph to keep. Empty keeps the stylesheet default. */
  export let imagePosition = '';
  export let trustPoints: string[] = [];
  export let quickLinks: QuickLink[] = [];
  // Quick planner. `experiences` are REAL published tour categories, so the
  // Experience select filters the tours page by an actual category slug.
  export let experiences: { label: string; slug: string }[] = [];
  export let travellerOptions: { label: string; value: string }[] | undefined = undefined;

  let traveller = '';
  let focus = '';
  let travelDate = '';
  let activeSlide = 0;
  let slideTimer: ReturnType<typeof setInterval> | undefined;
  let mounted = false;
  let visiblePrimaryCta: Cta = { label: '', href: '' };
  let visibleSecondaryCta: Cta = { label: '', href: '' };
  const today = new Date().toISOString().slice(0, 10);

  $: resolvedTitle = title ?? $t('home_hero.title');
  $: resolvedHighlight = highlight ?? $t('home_hero.your_way');
  // The planner page is where planning starts; an old '#lead-form' target from the CMS is sent there too.
  $: resolvedPrimaryCta = primaryCta
    ? { ...primaryCta, href: resolvePlanHref(primaryCta.href) }
    : { label: $t('home_hero.find_my_best_options'), href: '/plan-my-trip' };
  $: resolvedSecondaryCta = secondaryCta ?? { label: $t('home_hero.explore_tanzania'), href: '#experiences' };
  $: resolvedTravellerOptions = travellerOptions ?? [
    { label: $t('home_hero.solo_traveller'), value: 'solo' },
    { label: $t('home_hero.couple'), value: 'couple' },
    { label: $t('home_hero.family'), value: 'family' },
    { label: $t('home_hero.friends_group'), value: 'group' },
    { label: $t('home_hero.honeymoon'), value: 'honeymoon' }
  ];
  $: displaySlides = (slides.length ? slides : [{ imageUrl }]).filter((slide) => slide.imageUrl).slice(0, 5);
  $: slideKey = displaySlides.map((slide) => slide.imageUrl).join('|');
  $: if (displaySlides.length && activeSlide >= displaySlides.length) activeSlide = 0;
  $: if (mounted && slideKey) restartSlider();
  $: activeSlideContent = displaySlides[activeSlide];
  $: visibleEyebrow = activeSlideContent?.eyebrow || eyebrow;
  $: visibleTitle = activeSlideContent?.title || resolvedTitle;
  $: visibleHighlight = activeSlideContent?.highlight || resolvedHighlight;
  $: visibleDescription = activeSlideContent?.description || description;
  $: visiblePrimaryCta = {
    label: activeSlideContent?.primaryLabel || resolvedPrimaryCta.label,
    href: activeSlideContent?.primaryHref || resolvedPrimaryCta.href
  };
  $: visibleSecondaryCta = {
    label: activeSlideContent?.secondaryLabel || resolvedSecondaryCta.label,
    href: activeSlideContent?.secondaryHref || resolvedSecondaryCta.href
  };

  const selectSlide = (index: number) => {
    activeSlide = index;
    restartSlider();
  };

  const restartSlider = () => {
    if (slideTimer) clearInterval(slideTimer);
    if (displaySlides.length < 2 || (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    slideTimer = setInterval(() => (activeSlide = (activeSlide + 1) % displaySlides.length), 6500);
  };

  const scrollToExplore = (event: MouseEvent) => {
    event.preventDefault();
    const target = document.getElementById('experiences');
    if (!target) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = window.scrollY;
    const navbarOffset = window.innerWidth < 1024 ? 70 : 56;
    const destination = target.getBoundingClientRect().top + start - navbarOffset;
    const distance = destination - start;
    const duration = 950;
    const startedAt = performance.now();
    const easeInOutCubic = (progress: number) =>
      progress < 0.5 ? 4 * progress ** 3 : 1 - Math.pow(-2 * progress + 2, 3) / 2;

    if (reduceMotion) {
      window.scrollTo(0, destination);
      return;
    }

    const frame = (now: number) => {
      const progress = Math.min((now - startedAt) / duration, 1);
      window.scrollTo(0, start + distance * easeInOutCubic(progress));
      if (progress < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  };

  // The hero fills exactly the screen below the top bar and header, on every
  // device. Their combined height varies (the nav wraps between breakpoints,
  // the top bar can hide), so it is measured rather than guessed. Only while
  // the page is at the top: the header collapses on scroll, and measuring then
  // would make the hero jump.
  let heroEl: HTMLElement;
  let heroOffset = '';
  const measureOffset = () => {
    if (!heroEl || window.scrollY > 2) return;
    heroOffset = `${Math.max(0, Math.round(heroEl.getBoundingClientRect().top + window.scrollY))}px`;
  };

  onMount(() => {
    mounted = true;
    restartSlider();
    measureOffset();
    requestAnimationFrame(measureOffset);
    void document.fonts?.ready.then(measureOffset);
    window.addEventListener('resize', measureOffset, { passive: true });
    return () => window.removeEventListener('resize', measureOffset);
  });
  onDestroy(() => slideTimer && clearInterval(slideTimer));

  // Every quick-planner value is carried into the complete planning form.
  const findOptions = () => {
    trackEvent('cta_click', {
      cta_name: visiblePrimaryCta.label || 'Plan My Trip',
      cta_location: 'hero_quick_planner',
      traveller_type: traveller,
      experience_type: focus
    });
    // The default action carries the planner answers into the full form. A
    // slide editor can deliberately set a different destination instead.
    if (visiblePrimaryCta.href && visiblePrimaryCta.href !== '/plan-my-trip') {
      void goto(localizeUrl(visiblePrimaryCta.href, $locale));
      return;
    }
    const params = new URLSearchParams();
    if (traveller) params.set('persona', traveller);
    if (focus) params.set('experience', focus);
    if (travelDate) params.set('date', travelDate);
    void goto(localizeUrl(params.toString() ? `/plan-my-trip?${params}` : '/plan-my-trip', $locale));
  };
  export let note: string | undefined = undefined;

  $: resolvedNote = note ?? $t('home_hero.note');
  $: hasPrimary = Boolean(visiblePrimaryCta?.label && visiblePrimaryCta?.href);
  $: hasSecondary = Boolean(visibleSecondaryCta?.label && visibleSecondaryCta?.href);
  $: showPanel = quickLinks.length > 0 || hasPrimary || experiences.length > 0;
</script>

<section data-hero bind:this={heroEl} class="home-hero relative isolate overflow-hidden" style={heroOffset ? `--hero-offset: ${heroOffset}` : undefined}>
  <div class="absolute inset-0 bg-deep-green" aria-hidden="true">
    {#each displaySlides as slide, index (slide.imageUrl)}
      {@const fit = (slide.fit || imageFit) as HeroImageFit}
      <div
        class:active={index === activeSlide}
        class:is-fitted={fit !== 'cover'}
        class="hero-slide absolute inset-0"
        style={imagePosition ? `--hero-focus: ${imagePosition}` : undefined}
      >
        {#if fit !== 'cover'}
          <!-- The whole photograph is shown, which leaves the frame wider or
               taller than the picture. A blurred copy of the same file fills
               that remainder, so the hero still covers the viewport without a
               second image to load or a bar of flat colour. -->
          <Img
            src={slide.imageUrl}
            variantsMap={imageVariants}
            alt=""
            width={960}
            sizes="100vw"
            eager={index === 0}
            className="hero-slide-backdrop absolute inset-0 h-full w-full object-cover"
          />
        {/if}
        <Img
          src={slide.imageUrl}
          variantsMap={imageVariants}
          alt={slide.title || slide.label || $t('ui.tanzania_safari')}
          width={1920}
          height={1200}
          sizes="100vw"
          eager={index === 0}
          className={`hero-slide-image absolute inset-0 h-full w-full ${FIT_CLASS[fit] ?? FIT_CLASS.cover}`}
        />
      </div>
    {/each}
  </div>
  <div
    aria-hidden="true"
    class="hero-main-overlay absolute inset-0"
    style="background: linear-gradient(100deg, rgb(var(--c-deep-green) / 0.80) 0%, rgb(var(--c-deep-green) / 0.48) 32%, rgb(var(--c-deep-green) / 0.12) 58%, rgb(var(--c-deep-green) / 0) 72%)"
  ></div>
  <div
    aria-hidden="true"
    class="hero-bottom-overlay absolute inset-x-0 bottom-0 h-40"
    style="background: linear-gradient(to top, rgb(var(--c-deep-green) / 0.62), transparent)"
  ></div>

  <div class="hero-copy relative container-shell pt-20 pb-8 md:pt-28 md:pb-10 lg:pt-32">
    <div class="max-w-2xl text-white">
      {#if visibleEyebrow}
        <span
          class="inline-flex items-center rounded-md bg-black/30 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white ring-1 ring-white/25"
        >
          {visibleEyebrow}
        </span>
      {/if}
      <h1 class="font-serif mt-5 text-4xl leading-[1.05] tracking-tight sm:text-5xl md:text-6xl lg:text-[64px]">
        {visibleTitle}{' '}
        {#if visibleHighlight}<span class="italic text-goldfinch-gold">{visibleHighlight}</span>{/if}
      </h1>
      {#if visibleDescription}
        <p class="mt-5 max-w-xl text-base leading-relaxed text-white/90 md:text-lg">
          {visibleDescription}
        </p>
      {/if}
    </div>

    {#if trustPoints.length}
      <div
        class="mt-6 inline-flex items-center gap-2 rounded-md bg-black/40 px-3 py-2 text-[12px] font-medium text-white/90 ring-1 ring-white/15 md:absolute md:bottom-8 md:left-6 md:mt-0"
      >
        {#each trustPoints as point, i}
          {#if i === 0}
            <span>{point}</span>
          {:else}
            <span class="hidden text-white/50 sm:inline">·</span>
            <span class="hidden sm:inline">{point}</span>
          {/if}
        {/each}
      </div>
    {/if}
  </div>

  {#if showPanel || resolvedNote || hasSecondary}
    <div class="hero-planner-shell relative container-shell pb-10 md:pb-14">
      {#if showPanel}
        <div
          class="hero-planner-card rounded-[14px] p-4 md:p-3"
          style="background: rgba(39,43,34,0.94); border: 1px solid rgba(255,255,255,0.15)"
        >
          <div class="hero-planner-grid grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end md:gap-3">
            <label class="hero-planner-field hero-planner-field-origin block">
              <span class="hero-planner-label mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-white/70">{$t('hero.who_travelling')}</span>
              <select
                bind:value={traveller}
                class="gf-select hero-planner-select h-11 w-full rounded-[8px] border border-white/20 bg-surface/95 px-3 text-[14px] text-heading focus:outline-none focus:ring-2 focus:ring-goldfinch-gold"
              >
                <option value="">{$t('hero.select_travellers')}</option>
                {#each resolvedTravellerOptions as option}<option value={option.value}>{option.label}</option>{/each}
              </select>
            </label>

            <label class="hero-planner-field hero-planner-field-focus block">
              <span class="hero-planner-label mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-white/70">{$t('hero.experience')}</span>
              <select
                bind:value={focus}
                class="gf-select hero-planner-select h-11 w-full rounded-[8px] border border-white/20 bg-surface/95 px-3 text-[14px] text-heading focus:outline-none focus:ring-2 focus:ring-goldfinch-gold"
              >
                <option value="">{$t('hero.pick_focus')}</option>
                {#each experiences as e}<option value={e.label}>{e.label}</option>{/each}
              </select>
            </label>

            <!-- A div, not a label: a click on a calendar day inside a <label> would
                 also "click" the date button and shut the calendar again. -->
            <div class="hero-planner-field hero-planner-field-duration block">
              <span class="hero-planner-label mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-white/70" aria-hidden="true">{$t('hero.when')}</span>
              <!-- The same calendar as the trip forms; it opens upwards because the
                   hero crops anything that spills out below it. -->
              <TripDatePicker
                bind:value={travelDate}
                min={today}
                label={$t('hero.when')}
                placeholder={$t('hero.choose_date')}
                placement="above"
                triggerClass="hero-planner-select hero-date h-11 w-full rounded-[8px] border border-white/20 bg-surface/95 px-3 text-[14px] text-heading focus:outline-none focus:ring-2 focus:ring-goldfinch-gold"
              />
            </div>

            <button
              type="button"
              data-cta="hero-quick-planner"
              on:click={findOptions}
              class="hero-planner-submit h-11 w-full rounded-[8px] bg-goldfinch-gold px-5 text-[14px] font-bold text-heading transition hover:brightness-105 md:w-auto md:whitespace-nowrap"
            >
              {visiblePrimaryCta.label}
            </button>
          </div>
        </div>
      {/if}
      {#if resolvedNote || hasSecondary}
        <p class="hero-note mt-3 text-[13px] text-white/75">
          {resolvedNote}{' '}
          {#if hasSecondary}
            <a href={visibleSecondaryCta.href} class="font-semibold text-goldfinch-gold hover:underline">
              {visibleSecondaryCta.label}
            </a>
          {/if}
        </p>
      {/if}
    </div>
  {/if}

  <div class="hero-controls absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2 md:bottom-5">
    {#if displaySlides.length > 1}
      <div class="flex items-center gap-2" aria-label={$t('ui.hero_slides')}>
        {#each displaySlides as slide, index}
          <button
            type="button"
            class:active={index === activeSlide}
            class="hero-slide-dot"
            aria-label={$t('home_hero.show_slide').replace('{label}', slide.label || $t('home_hero.slide_n').replace('{n}', String(index + 1)))}
            aria-current={index === activeSlide ? 'true' : undefined}
            on:click={() => selectSlide(index)}
          ></button>
        {/each}
      </div>
    {/if}
    <a href="#experiences" class="hero-scroll-cue" aria-label={$t('ui.scroll_to_explore')} on:click={scrollToExplore}>
      <span>{$t('cta.explore')}</span>
      <ChevronDown size={18} strokeWidth={2.2} />
    </a>
  </div>
</section>

<style>
  .hero-copy h1 { max-width:18ch; text-wrap:balance; }
  .hero-copy p { text-wrap:pretty; line-height:1.7; }
  .hero-planner-card { box-shadow:0 12px 32px rgb(0 0 0/.12); }
  .hero-planner-select { transition:border-color 180ms ease, box-shadow 180ms ease; }
  .hero-planner-field :global(.hero-date) { transition:border-color 180ms ease, box-shadow 180ms ease; }
  .hero-planner-field :global(.hero-date:hover) { border-color:rgb(var(--c-goldfinch-gold)/.65); }
  .hero-planner-select:hover { border-color:rgb(var(--c-goldfinch-gold)/.65); }

  .home-hero {
    display: flex;
    /* Fallback until measured (and without JS): the usual desktop header. */
    min-height: calc(100svh - var(--hero-offset, 134px));
    flex-direction: column;
    justify-content: flex-end;
    background: rgb(var(--c-deep-green));
  }

  .hero-slide {
    opacity: 0;
    transition: opacity 1.35s cubic-bezier(0.4, 0, 0.2, 1);
  }

  .hero-slide.active {
    opacity: 1;
  }

  .hero-slide :global(.hero-slide-image) {
    object-position: var(--hero-focus, 50% 50%);
    transform: scale(1.035);
    transition: transform 8s cubic-bezier(0.2, 0.65, 0.3, 1);
  }

  .hero-slide.active :global(.hero-slide-image) {
    transform: scale(1);
  }

  /* A slide asked to show the whole photograph must not be enlarged into the
     frame on the way in — the slow push is a crop effect, and it is exactly
     the "slightly zoomed" look that fitting is chosen to avoid. */
  .hero-slide.is-fitted :global(.hero-slide-image),
  .hero-slide.is-fitted.active :global(.hero-slide-image) {
    transform: none;
  }

  /* Blurred far enough that it reads as atmosphere rather than a second,
     badly cropped photograph. */
  .hero-slide :global(.hero-slide-backdrop) {
    transform: scale(1.12);
    filter: blur(28px) saturate(0.85) brightness(0.72);
  }

  .hero-slide-dot {
    width: 1.65rem;
    height: 2px;
    overflow: hidden;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.38);
    transition: width 300ms ease, background-color 300ms ease;
  }

  .hero-slide-dot.active {
    width: 2.75rem;
    background: rgb(var(--c-goldfinch-gold));
  }

  .hero-scroll-cue {
    display: flex;
    flex-direction: column;
    align-items: center;
    color: rgb(255 255 255 / 0.82);
    gap: 0.1rem;
    font-size: 0.625rem;
    font-weight: 700;
    letter-spacing: 0.16em;
    line-height: 1;
    text-transform: uppercase;
    text-shadow: 0 1px 10px rgb(0 0 0 / 0.45);
    transition: color 350ms cubic-bezier(0.22, 1, 0.36, 1), transform 350ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .hero-scroll-cue:hover,
  .hero-scroll-cue:focus-visible {
    color: white;
    transform: translateY(2px);
  }

  .hero-scroll-cue :global(svg) {
    animation: scroll-cue 2.4s cubic-bezier(0.45, 0, 0.25, 1) infinite;
    color: rgb(var(--c-goldfinch-gold));
  }

  @keyframes scroll-cue {
    0%, 100% { opacity: 0.6; transform: translateY(0); }
    45% { opacity: 1; transform: translateY(5px); }
    70% { opacity: 0.8; transform: translateY(2px); }
  }

  @media (max-width: 767px) {
    .home-hero {
      min-height: calc(100svh - var(--hero-offset, 70px));
      max-width: 100vw;
      overflow-x: clip;
      background: rgb(var(--c-deep-green));
    }

    /* Both overlays were a hardcoded #1A3630 — a teal-green that is not one of
       the brand colours, sitting directly on top of a .home-hero painted in
       --c-deep-green. On a tall phone hero the difference showed as a cast
       over the bottom half of the picture. Same token as everything else now,
       so it also follows a recolour from the Branding page instead of staying
       frozen at whatever the hex was. */
    .hero-main-overlay {
      background: linear-gradient(180deg, rgb(var(--c-deep-green) / 0.24) 0%, rgb(var(--c-deep-green) / 0.46) 43%, rgb(var(--c-deep-green) / 0.9) 100%) !important;
    }

    .hero-bottom-overlay {
      height: 58%;
      background: linear-gradient(to top, rgb(var(--c-deep-green) / 0.82), transparent) !important;
    }

    .hero-slide :global(.hero-slide-image) {
      object-position: var(--hero-focus, center center);
    }

    /* A landscape photograph shown whole inside a portrait screen leaves the
       frame taller than the picture. Sitting it at the top keeps it above the
       copy and the planner, which occupy the lower half on a phone — centred,
       the picture ends up behind them. */
    .hero-slide.is-fitted :global(.hero-slide-image) {
      object-position: var(--hero-focus, center top);
    }

    .home-hero :global(*) {
      min-width: 0;
    }

    .hero-copy {
      padding-top: clamp(2.8rem, 8svh, 4rem);
      padding-bottom: 0.65rem;
    }

    .home-hero h1 {
      margin-top: 0.9rem;
      width: 100%;
      max-width: 100%;
      font-size: clamp(2.15rem, 9.8vw, 3rem);
      line-height: 0.98;
      text-wrap: balance;
    }

    .home-hero p {
      margin-top: 0.8rem;
      max-width: 100%;
      white-space: normal;
      overflow-wrap: break-word;
      text-wrap: pretty;
    }

    .hero-planner-shell {
      padding-bottom: 4.5rem;
    }

    .hero-planner-card {
      border-radius: 16px;
      padding: 0.6rem;
      box-shadow: 0 18px 50px rgb(0 0 0 / 0.2);
    }

    .hero-planner-grid {
      display: grid;
      align-items: end;
      gap: 0.5rem;
    }

    .hero-planner-field {
      min-width: 0;
    }

    .hero-planner-label {
      margin-bottom: 0.35rem;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 0.58rem;
      letter-spacing: 0.11em;
    }

    .hero-planner-select,
    .hero-planner-field :global(.hero-date) {
      display: block;
      width: 100%;
      min-width: 0;
      max-width: 100%;
      box-sizing: border-box;
      height: 2.625rem;
      border-radius: 0.65rem;
      padding-inline: 0.65rem 1.85rem;
      --select-inset: 0.55rem;
      font-size: 0.8125rem;
      line-height: 1.1;
    }

    /* The date button keeps its icon and date on one line. */
    .hero-planner-field :global(.hero-date) {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding-inline: 0.65rem;
      white-space: nowrap;
      overflow: hidden;
    }

    .hero-planner-submit {
      height: 2.625rem;
      border-radius: 0.65rem;
      padding-inline: 0.75rem;
      font-size: 0.8125rem;
      white-space: nowrap;
    }

    .hero-note {
      margin-top: 0.65rem;
      font-size: 0.78rem;
      line-height: 1.45;
      text-shadow: 0 1px 12px rgb(0 0 0 / 0.35);
    }

    .hero-controls {
      width: min(100%, 18rem);
    }
  }

  @media (max-width: 479px) {
    .home-hero :global(.container-shell) {
      width: min(430px, calc(100vw - 32px));
    }

    .hero-planner-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .hero-planner-field-origin {
      order: 1;
    }

    .hero-planner-field-focus {
      order: 2;
    }

    .hero-planner-field-duration {
      order: 3;
      grid-column: 1 / -1;
    }

    .hero-planner-submit {
      order: 4;
      grid-column: 1 / -1;
    }
  }

  @media (min-width: 480px) and (max-width: 767px) {
    .home-hero {
      min-height: calc(100svh - var(--hero-offset, 70px));
    }

    .home-hero :global(.container-shell) {
      width: calc(100vw - 48px);
      max-width: none;
    }

    .hero-copy {
      padding-top: clamp(3.5rem, 8svh, 4.75rem);
      padding-bottom: 0.85rem;
    }

    .home-hero h1 {
      width: 100%;
      max-width: 100%;
      font-size: clamp(2.7rem, 7.6vw, 3.6rem);
      line-height: 0.98;
    }

    .hero-planner-shell {
      padding-bottom: 4.5rem;
    }

    .hero-planner-card {
      padding: 0.7rem;
    }

    .hero-planner-select,
    .hero-planner-field :global(.hero-date),
    .hero-planner-submit {
      height: 2.5rem;
      font-size: 0.8125rem;
    }
  }

  @media (min-width: 480px) and (max-width: 599px) {
    .hero-planner-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .hero-planner-field-origin {
      order: 1;
    }

    .hero-planner-field-focus {
      order: 2;
    }

    .hero-planner-field-duration {
      order: 3;
      grid-column: 1 / -1;
    }

    .hero-planner-submit {
      order: 4;
      grid-column: 1 / -1;
    }
  }

  @media (min-width: 600px) and (max-width: 767px) {
    .hero-planner-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .hero-planner-field-origin {
      order: 1;
    }

    .hero-planner-field-focus {
      order: 2;
    }

    .hero-planner-field-duration {
      order: 3;
      grid-column: 1 / -1;
    }

    .hero-planner-submit {
      order: 4;
      grid-column: 1 / -1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .hero-slide,
    .hero-slide :global(.hero-slide-image) {
      transition: none;
    }

    .hero-scroll-cue :global(svg) {
      animation: none;
    }
  }

  /* Fit one screen on short displays too. The content already sits at the
     bottom of the hero, so the space above it can shrink with the screen's
     height instead of pushing the planner and the scroll cue below the fold. */
  @media (min-width: 768px) {
    .hero-copy {
      padding-top: clamp(2rem, 6svh, 8rem);
    }
  }

  @media (min-width: 768px) and (max-height: 780px) {
    .hero-copy {
      padding-bottom: 1.75rem;
    }

    .home-hero h1 {
      font-size: clamp(2.5rem, 7.2svh, 3.5rem);
    }

    .hero-copy p {
      margin-top: 0.9rem;
    }

    .hero-planner-shell {
      padding-bottom: 3rem;
    }
  }

  @media (max-width: 767px) and (max-height: 720px) {
    .hero-copy {
      padding-top: 1.25rem;
    }

    .home-hero h1 {
      font-size: clamp(2rem, 8.6vw, 2.6rem);
    }

    .hero-copy p {
      margin-top: 0.7rem;
      font-size: 0.94rem;
      line-height: 1.55;
    }

    .hero-planner-shell {
      padding-bottom: 3.5rem;
    }
  }

  @media (max-width: 767px) and (max-height: 660px) {
    .hero-planner-shell {
      padding-bottom: 3rem;
    }
  }
</style>
