<script lang="ts">
  import { t } from '$lib/i18n/ui';
  import { ArrowRight } from '@lucide/svelte';
  import { revealHeading, staggeredCardReveal } from '$lib/animations';
  import { currency, formatUsd } from '$lib/currency';
  import { topDimension, type DestinationScores } from '$lib/data/destination-scores';
  import Img from '$lib/components/public/Img.svelte';
  import ScoreBars from '$lib/components/public/ScoreBars.svelte';
  import type { Destination } from '$lib/types';
  import type { PageData } from './$types';

  type Row = { slug: string; name: string; image: string; scores: DestinationScores; record?: Destination };
  // Worked out in +page.ts so the ratings are in the server-rendered HTML.
  export let data: PageData;
  $: rows = (data.rows ?? []) as Row[];
</script>

<section class="relative overflow-hidden bg-gradient-to-br from-deep-green via-forest to-deep-green text-white">
  <div class="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-goldfinch-gold/20 blur-3xl"></div>
  <div class="container-shell relative py-16 text-center md:py-20">
    <p class="font-serif text-xl italic text-savanna">{$t('ui.destination_scores')}</p>
    <h1 class="mx-auto mt-5 max-w-3xl text-3xl font-extrabold leading-[1.1] tracking-tight md:text-[44px]" use:revealHeading>{$t('ui.how_east_africas_destinations_really')}</h1>
    <p class="mx-auto mt-4 max-w-2xl text-[15px] leading-7 text-white/75 md:text-lg">{$t('ui.our_honest_110_ratings_across')}</p>
  </div>
</section>

<section class="container-shell py-12 md:py-16">
  <div class="grid gap-6 lg:grid-cols-2" use:staggeredCardReveal={{ y: 16, stagger: 0.05 }}>
    {#each rows as row (row.slug)}
      <article class="flex flex-col overflow-hidden rounded-2xl border border-ink/10 bg-surface shadow-soft">
        <div class="flex items-center gap-4 border-b border-ink/10 p-5">
          <div class="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-skywash">
            {#if row.image}
              <Img
                record={row.record}
                fields={['main_image_url', 'image_url', 'banner_image_url']}
                src={row.record ? '' : row.image}
                alt={row.name}
                width={160}
                height={160}
                className="h-full w-full object-cover"
              />
            {/if}
          </div>
          <div>
            <h2 class="text-lg font-extrabold text-heading">{row.name}</h2>
            <p class="text-sm font-semibold text-clay">
              Best for {topDimension(row.scores)}{#if row.scores.budgetFromUsd} · from {formatUsd(row.scores.budgetFromUsd, $currency)} pp{/if}
            </p>
          </div>
        </div>
        <div class="p-5">
          <ScoreBars scores={row.scores} />
          <a class="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-forest transition hover:text-heading" href={`/destinations?d=${row.slug}`}>
            Explore {row.name} <ArrowRight size={15} />
          </a>
        </div>
      </article>
    {/each}
  </div>

  <div class="mt-12 overflow-hidden rounded-[10px] bg-gradient-to-br from-deep-green via-forest to-deep-green p-8 text-center text-white md:p-12">
    <h2 class="text-2xl font-extrabold md:text-3xl">{$t('ui.not_sure_which_scores_matter')}</h2>
    <p class="mx-auto mt-3 max-w-xl text-white/75">{$t('ui.tell_us_how_you_like')}</p>
    <a class="mt-6 inline-flex h-12 items-center gap-2 rounded-xl bg-goldfinch-gold px-7 font-bold text-heading transition hover:brightness-105" href="/plan-my-trip">{$t('cta.plan_my_trip')}<ArrowRight size={18} /></a>
  </div>
</section>
