<script lang="ts">
  export let role = 'viewer';
  /** What the role is called now. Custom roles have names the key does not show. */
  export let name = '';

  const tones: Record<string, string> = {
    super_admin: 'bg-goldfinch-gold/20 text-heading ring-goldfinch-gold/30',
    admin: 'bg-forest/10 text-forest ring-forest/20',
    content_manager: 'bg-sky-50 text-sky-700 ring-sky-200/70',
    booking_manager: 'bg-indigo-50 text-indigo-700 ring-indigo-200/70',
    finance_manager: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70',
    editor: 'bg-amber-50 text-amber-700 ring-amber-200/70',
    rates_manager: 'bg-teal-50 text-teal-700 ring-teal-200/70',
    marketing: 'bg-rose-50 text-rose-700 ring-rose-200/70',
    guest_support: 'bg-violet-50 text-violet-700 ring-violet-200/70',
    viewer: 'bg-slate-100 text-slate-600 ring-slate-200'
  };

  $: label = name || role.replace(/_/g, ' ');
  $: tone = tones[role] ?? 'bg-skywash text-ink ring-ink/10';
</script>

<span class={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 first-letter:uppercase ${tone}`}>
  {label}
</span>
