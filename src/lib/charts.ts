/* eslint-disable @typescript-eslint/no-explicit-any */
// Brand-styled Chart.js config presets. Each returns { type, data, options }
// ready to spread into <ChartCanvas {...cfg} />. Labels/grids use a neutral gray
// that reads on both light and dark surfaces.

export const CHART_PALETTE = ['#E4A92E', '#272B22', '#393D32', '#94a3b8', '#AA3D1D', '#F1E3C8', '#6b8e23', '#f87171'];
const GOLD = '#E4A92E';
const FOREST = '#272B22';
const TICK = '#94a3b8';
const GRID = 'rgba(148,163,184,0.16)';
const ANIM = { duration: 850, easing: 'easeOutQuart' as const };

export type Pt = { label: string; value: number };

// Flat fills only (no gradients). Bars take the theme's --c-forest, which is
// deep green in light mode and gold in dark mode, so they read on both. It is
// read when the chart draws, so a theme switch shows on the next update.
const themeRgb = (name: string, fallback: string) => {
  if (typeof document === 'undefined') return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const parts = v.split(/[\s,]+/).filter(Boolean);
  return parts.length === 3 ? `rgb(${parts.join(',')})` : fallback;
};
const barFill = () => themeRgb('--c-forest', FOREST);
const AREA = 'rgba(228,169,46,0.10)';
// The two darkest palette colours vanish on a dark surface, so dark mode
// swaps them (and the clay) for lighter tones of the same family.
const DARK_PALETTE = ['#E4A92E', '#EBE7DD', '#A8B09A', '#94a3b8', '#D67A5C', '#F1E3C8', '#9BB563', '#f87171'];
const sliceFill = (ctx: any) => {
  const dark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const palette = dark ? DARK_PALETTE : CHART_PALETTE;
  return palette[(ctx?.dataIndex ?? 0) % palette.length];
};

export const doughnutConfig = (rows: Pt[], unit = '') => ({
  type: 'doughnut' as const,
  data: {
    labels: rows.map((r) => r.label),
    datasets: [{ data: rows.map((r) => r.value), backgroundColor: sliceFill, borderColor: 'rgba(0,0,0,0)', borderWidth: 2, hoverOffset: 6 }]
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '64%',
    animation: { ...ANIM, animateRotate: true, animateScale: true },
    plugins: {
      legend: { position: 'bottom', labels: { color: TICK, usePointStyle: true, pointStyle: 'circle', padding: 14, font: { weight: 400 } } },
      tooltip: { callbacks: { label: (c: any) => ` ${c.label}: ${c.parsed}${unit}` } },
      datalabels: { display: false }
    }
  }
});

export const lineConfig = (labels: string[], values: number[], unit = '') => ({
  type: 'line' as const,
  data: {
    labels,
    datasets: [{
      data: values,
      borderColor: GOLD,
      borderWidth: 2,
      tension: 0.35,
      // Monotone keeps the curve between real points: no dips below zero or false peaks.
      cubicInterpolationMode: 'monotone' as const,
      fill: true,
      backgroundColor: AREA,
      pointRadius: 0,
      pointHoverRadius: 4,
      pointBackgroundColor: GOLD,
      pointBorderColor: () => themeRgb('--c-surface', '#ffffff'),
      pointBorderWidth: 2
    }]
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    animation: ANIM,
    interaction: { intersect: false, mode: 'index' as const },
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: (c: any) => ` ${c.parsed.y}${unit}` } },
      datalabels: { display: false }
    },
    scales: {
      x: { grid: { display: false }, border: { display: false }, ticks: { color: TICK, maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } },
      y: { beginAtZero: true, grid: { color: GRID }, border: { display: false }, ticks: { color: TICK, precision: 0 } }
    }
  }
});

export const barConfig = (rows: Pt[], opts: { horizontal?: boolean; unit?: string } = {}) => {
  const horizontal = opts.horizontal ?? false;
  const unit = opts.unit ?? '';
  return {
    type: 'bar' as const,
    data: {
      labels: rows.map((r) => r.label),
      datasets: [{ data: rows.map((r) => r.value), backgroundColor: barFill, hoverBackgroundColor: GOLD, borderRadius: 4, maxBarThickness: 18 }]
    },
    options: {
      indexAxis: horizontal ? ('y' as const) : ('x' as const),
      responsive: true,
      maintainAspectRatio: false,
      animation: ANIM,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (c: any) => ` ${horizontal ? c.parsed.x : c.parsed.y}${unit}` } },
        datalabels: { display: false }
      },
      scales: {
        x: { beginAtZero: true, grid: { display: horizontal, color: GRID }, border: { display: false }, ticks: { color: TICK, precision: 0 } },
        y: { beginAtZero: true, grid: { display: !horizontal, color: GRID }, border: { display: false }, ticks: { color: TICK, precision: 0 } }
      }
    }
  };
};

// Funnel = descending horizontal bars with the value labelled at the bar end.
export const funnelConfig = (stages: Pt[]) => ({
  type: 'bar' as const,
  data: {
    labels: stages.map((s) => s.label),
    datasets: [{ data: stages.map((s) => s.value), backgroundColor: barFill, hoverBackgroundColor: GOLD, borderRadius: 4, maxBarThickness: 22 }]
  },
  options: {
    indexAxis: 'y' as const,
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 1000, easing: 'easeOutQuart' as const },
    layout: { padding: { right: 28 } },
    plugins: {
      legend: { display: false },
      tooltip: { enabled: true },
      datalabels: { display: true, anchor: 'end' as const, align: 'end' as const, color: TICK, font: { weight: 500 }, formatter: (v: number) => v.toLocaleString() }
    },
    scales: {
      x: { display: false, beginAtZero: true, grace: '12%' },
      y: { grid: { display: false }, border: { display: false }, ticks: { color: TICK, font: { weight: 400 } } }
    }
  }
});
