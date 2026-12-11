<script lang="ts">
  import { CircleCheck, CircleX, TriangleAlert } from '@lucide/svelte';
  import type { AuditTest } from '$lib/seoTypes';

  export let tests: AuditTest[] = [];
  const groups = [['basic', 'Content'], ['advanced', 'Search engines'], ['performance', 'Speed and phones'], ['security', 'Security']] as const;
  const order = { fail: 0, warn: 1, pass: 2, skip: 3 };
  $: list = groups.map(([key, label]) => ({ key, label, tests: tests.filter((test) => test.group === key).sort((a, b) => order[a.status] - order[b.status] || b.weight - a.weight) })).filter((group) => group.tests.length);
</script>

<div class="grid gap-x-10 gap-y-7 lg:grid-cols-2">
  {#each list as group (group.key)}
    <section>
      <h3 class="flex items-baseline justify-between gap-3 border-b border-ink/10 pb-2 text-sm text-heading">{group.label}<span class="text-[12px] text-ink/50">{group.tests.filter((test) => test.status === 'pass').length} of {group.tests.length} passed</span></h3>
      <ul class="mt-3 grid gap-3.5">
        {#each group.tests as test (test.id)}
          <li class="flex gap-2.5 text-[13px] leading-5">
            <span class={`mt-px shrink-0 ${test.status === 'pass' ? 'text-emerald-700 dark:text-emerald-400' : 'text-clay'}`}>{#if test.status === 'pass'}<CircleCheck size={16} aria-label="Passed" />{:else if test.status === 'fail'}<CircleX size={16} aria-label="Failed" />{:else}<TriangleAlert size={16} aria-label="Could be better" />{/if}</span>
            <div class="min-w-0 [overflow-wrap:anywhere]"><p class="text-ink/90">{test.label}</p><p class="text-ink/55">{test.detail}</p>{#if test.fix}<p class="mt-0.5 text-ink/80">{test.fix}</p>{/if}</div>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</div>
