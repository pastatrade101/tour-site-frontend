<script lang="ts">
  import ChartCanvas from '../ChartCanvas.svelte';

  /** Visits per day. `metric` picks the line; one line at a time, so one scale. */
  export let rows: Array<{ date: string; clicks: number; impressions: number; position: number }> = [];
  export let metric: 'clicks' | 'impressions' | 'position' = 'clicks';
  export let height = 260;

  const label = { clicks: 'Visits', impressions: 'Times shown', position: 'Average position' };
  const short = (date: string) => new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(date));
  const css = (name: string) => (typeof document === 'undefined' ? '21 55 51' : getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '21 55 51');
  $: colour = `rgb(${css('--c-forest').split(/\s+/).join(',')})`;
  $: data = {
    labels: rows.map((row) => short(row.date)),
    datasets: [{ label: label[metric], data: rows.map((row) => (metric === 'position' ? Number(row.position.toFixed(1)) : row[metric])), borderColor: colour, backgroundColor: colour, borderWidth: 2, pointRadius: 0, pointHitRadius: 14, pointHoverRadius: 4, tension: 0.25 }]
  };
  $: options = {
    responsive: true, maintainAspectRatio: false, animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: { legend: { display: false }, tooltip: { displayColors: false } },
    scales: {
      x: { grid: { display: false }, ticks: { maxTicksLimit: 7, maxRotation: 0, font: { size: 11 } } },
      // Position 1 is the top of Google, so it is the top of the chart too.
      y: { reverse: metric === 'position', beginAtZero: metric !== 'position', ...(metric === 'position' ? { suggestedMin: 1 } : {}), grid: { color: 'rgba(120,120,110,0.14)' }, border: { display: false }, ticks: { maxTicksLimit: 5, precision: 0, font: { size: 11 } } }
    }
  };
</script>

{#if rows.length > 1}<ChartCanvas type="line" {data} {options} {height} />{:else}<p class="grid place-items-center text-sm text-ink/50" style={`height:${height}px`}>No figures for this period yet.</p>{/if}
