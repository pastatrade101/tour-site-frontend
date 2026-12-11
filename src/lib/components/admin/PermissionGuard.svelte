<script lang="ts">
  import { can } from '$lib/admin-session';

  export let permission = '';
  export let fallback = false;
</script>

{#if $can(permission)}
  <slot />
{:else if fallback}
  <slot name="fallback" />
{/if}
