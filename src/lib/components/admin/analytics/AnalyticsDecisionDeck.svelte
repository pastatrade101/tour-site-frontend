<script lang="ts">
  import { ArrowDownRight, ArrowRight, ArrowUpRight } from '@lucide/svelte';
  import type { MainLeadsData } from './types';
  import { readingFailed, type Interpretation } from './interpretation';

  // The overview deliberately uses only figures already present in the
  // main-leads report and the deterministic interpretation. It answers three
  // owner questions without inventing a score: how much demand arrived, where
  // it came from, and the next evidence-backed thing to review.
  export let data: MainLeadsData | null = null;
  export let interpretation: Interpretation | null = null;
  export let loading = false;
  export let rangeLabel = '';
  export let onNavigate: (anchor: string) => void = () => {};

  type Tone = 'problem' | 'watch' | 'opportunity' | 'win';
  $: report = data && data.ok !== false ? data : null;
  $: channels = report?.channels ?? [];
  $: totalLeads = channels.reduce((total, channel) => total + channel.leads, 0);
  $: previousLeads = channels.reduce((total, channel) => total + channel.previous, 0);
  $: leadDifference = totalLeads - previousLeads;
  $: leadChange = previousLeads > 0 ? Math.round((leadDifference / previousLeads) * 100) : null;
  $: tinyComparison = previousLeads > 0 && previousLeads < 5;
  $: leadChangeText = previousLeads === 0
    ? totalLeads > 0 ? 'No main leads in the previous period' : 'No comparison data yet'
    : tinyComparison
      ? `${leadDifference >= 0 ? '+' : ''}${leadDifference.toLocaleString()} vs ${previousLeads.toLocaleString()} before`
      : `${leadChange != null && leadChange >= 0 ? '+' : ''}${leadChange ?? 0}% vs previous period`;
  $: rankedChannels = [...channels].sort((a, b) => b.leads - a.leads);
  $: leadChannel = rankedChannels[0] ?? null;
  $: bestChannelText = leadChannel
    ? `${leadChannel.label} accounts for ${totalLeads > 0 ? Math.round((leadChannel.leads / totalLeads) * 100) : 0}% of main leads`
    : 'Lead channels will appear once activity arrives';

  $: safeInterpretation = !readingFailed(interpretation) ? interpretation : null;
  // Problems and watches are more urgent than opportunities and wins. The
  // server has already ranked findings within that order, so keep its order.
  $: nextMove = (safeInterpretation?.findings ?? []).find((finding) => Boolean(finding.action)) ?? null;
  $: nextTone = (nextMove?.kind ?? 'win') as Tone;
  $: nextAnchor = nextMove?.anchor || '#sec-interpretation';
  $: nextLabel = nextTone === 'problem' ? 'Fix first' : nextTone === 'watch' ? 'Watch closely' : nextTone === 'opportunity' ? 'Best opportunity' : 'Working well';

  // Flat: the kind is a coloured dot and a word, never a coloured box or side bar.
  const toneDot: Record<Tone, string> = {
    problem: 'bg-red-400', watch: 'bg-amber-300', opportunity: 'bg-goldfinch-gold', win: 'bg-emerald-300'
  };

  const go = (anchor: string) => onNavigate(anchor);
</script>

<section class="rounded-3xl bg-deep-green text-white" aria-labelledby="decision-deck-title" aria-busy={loading} aria-live="polite">
  <div class="grid gap-8 p-5 sm:p-7 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.1fr)_minmax(0,1.1fr)] xl:gap-10">
    <!-- How much demand arrived -->
    <div class="flex min-w-0 flex-col justify-between gap-6">
      <div>
        <h3 id="decision-deck-title" class="text-base font-medium text-white">Lead activity</h3>
        <p class="mt-1 text-[13px] text-white/55">{rangeLabel}, from your own tracking and lead records</p>
      </div>
      {#if loading && !report}
        <div class="h-16 w-40 animate-pulse rounded-xl bg-white/10"></div>
      {:else if report}
        <div>
          <p class="text-6xl font-light leading-none tracking-tight tabular-nums text-white sm:text-7xl">{totalLeads.toLocaleString()}</p>
          <p class="mt-3 text-[13px] text-white/70">main lead{totalLeads === 1 ? '' : 's'}</p>
          <p class={`mt-1 flex items-center gap-1 text-[13px] ${leadDifference < 0 ? 'text-red-200' : 'text-emerald-200'}`}>
            {#if previousLeads > 0}
              {#if leadDifference >= 0}<ArrowUpRight size={14} aria-hidden="true" />{:else}<ArrowDownRight size={14} aria-hidden="true" />{/if}
            {/if}
            {leadChangeText}
          </p>
        </div>
      {:else}
        <p class="text-sm text-white/60">Lead data could not be read for this period.</p>
      {/if}
    </div>

    <!-- Where it came from -->
    <div class="min-w-0">
      <div class="flex items-start justify-between gap-3">
        <p class="text-[13px] text-white/55">Where leads came from</p>
        <button type="button" on:click={() => go('#sec-main-leads')} class="-mr-2 -mt-1.5 inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-[13px] text-white/75 transition hover:bg-white/[0.08] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-goldfinch-gold">
          Lead report <ArrowRight size={14} aria-hidden="true" />
        </button>
      </div>
      <p class="mt-1 text-base font-medium text-white">{bestChannelText}</p>

      {#if loading && !report}
        <div class="mt-5 grid gap-4">{#each Array(3) as _}<div class="h-8 animate-pulse rounded-lg bg-white/[0.08]"></div>{/each}</div>
      {:else if channels.length}
        <div class="mt-5 grid gap-4">
          {#each rankedChannels as channel (channel.key)}
            {@const share = totalLeads > 0 ? Math.round((channel.leads / totalLeads) * 100) : 0}
            <div class="min-w-0">
              <div class="flex items-baseline justify-between gap-3 text-[13px]">
                <span class="truncate text-white/75">{channel.label}</span>
                <span class="shrink-0 tabular-nums text-white">{channel.leads.toLocaleString()} <span class="text-white/45">{share}%</span></span>
              </div>
              <div class="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
                <div class="h-full rounded-full bg-goldfinch-gold transition-[width] duration-500" style={`width:${share}%`}></div>
              </div>
            </div>
          {/each}
        </div>
      {:else}
        <p class="mt-5 text-[13px] leading-5 text-white/55">Channel detail will appear after the first lead is captured.</p>
      {/if}
    </div>

    <!-- The next thing to look at -->
    <div class="min-w-0">
      {#if loading && !safeInterpretation}
        <div class="h-full min-h-[140px] animate-pulse rounded-2xl bg-white/[0.06]"></div>
      {:else if nextMove}
        <button type="button" on:click={() => go(nextAnchor)} class="group flex h-full w-full min-w-0 flex-col rounded-2xl bg-white/[0.06] p-5 text-left transition hover:bg-white/[0.1] focus:outline-none focus-visible:ring-2 focus-visible:ring-goldfinch-gold">
          <span class="inline-flex items-center gap-2 text-[13px] text-white/70">
            <span class={`h-2 w-2 shrink-0 rounded-full ${toneDot[nextTone]}`} aria-hidden="true"></span>{nextLabel}
          </span>
          <p class="mt-3 text-base font-medium leading-snug text-white [overflow-wrap:anywhere]">{nextMove.title}</p>
          <p class="mt-1.5 text-[13px] leading-5 text-white/60 [overflow-wrap:anywhere]">{nextMove.action}</p>
          <span class="mt-auto inline-flex items-center gap-1 pt-4 text-[13px] text-goldfinch-gold">Open evidence <ArrowRight size={14} class="transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></span>
        </button>
      {:else}
        <div class="flex h-full min-h-[140px] flex-col justify-center rounded-2xl bg-white/[0.06] p-5">
          <p class="text-base font-medium text-white">No priority yet</p>
          <p class="mt-1.5 text-[13px] leading-5 text-white/55">Once there is enough activity, the most useful next step for this period shows here.</p>
        </div>
      {/if}
    </div>
  </div>
</section>
