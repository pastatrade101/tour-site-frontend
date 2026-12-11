<script lang="ts">
  import { bandOf, BAND_LABELS } from '$lib/seoScore';

  /** The score in a fixed-width pill, so a column of them lines up. */
  export let score: number | null = null;
  export let big = false;

  $: band = bandOf(score);
  const tone = {
    good: 'bg-emerald-600/[0.12] text-emerald-700 dark:text-emerald-400',
    fair: 'bg-goldfinch-gold/25 text-[#7a5412] dark:text-goldfinch-gold',
    poor: 'bg-clay/[0.14] text-clay',
    none: 'bg-ink/[0.06] text-ink/50'
  };
</script>

<span class={`inline-flex shrink-0 items-center justify-center rounded-md tabular-nums ${tone[band]} ${big ? 'h-9 min-w-[64px] px-3 text-[15px]' : 'h-7 min-w-[46px] px-2 text-[13px]'}`} title={BAND_LABELS[band]}>
  {score === null ? '–' : score}<span class="sr-only">, {BAND_LABELS[band]}</span>
</span>
