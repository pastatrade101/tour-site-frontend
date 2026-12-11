<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  export let checked = false;
  export let label = '';
  export let disabled = false;
  const dispatch = createEventDispatcher<{ change: boolean }>();
</script>

<button type="button" role="switch" aria-checked={checked} aria-label={label} {disabled} class={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/30 disabled:opacity-50 ${checked ? 'bg-forest' : 'bg-ink/20'}`} on:click={() => dispatch('change', !checked)}>
  <span class={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`}></span>
</button>
