<script lang="ts">
  import { onMount } from 'svelte';
  import { beforeNavigate, replaceState } from '$app/navigation';
  import { page } from '$app/state';
  import { Lock, Plus, SlidersHorizontal } from '@lucide/svelte';
  import { adminSession, can } from '$lib/admin-session';
  import { api, ApiRequestError, type AdminRole } from '$lib/api/client';
  import AdminButton from '$lib/components/admin/AdminButton.svelte';
  import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
  import ConfirmModal from '$lib/components/admin/ConfirmModal.svelte';
  import ErrorState from '$lib/components/public/ErrorState.svelte';
  import LoadingState from '$lib/components/public/LoadingState.svelte';
  import { LEVEL_LABEL, actionLabel, coverage, customSummary, groupModules, keysOf, levelOf, levelsFor, mayChoose, withLevel, type ChosenLevel, type PermissionModule } from '$lib/permission-levels';

  /** The role on screen. `key` is null while it is new. */
  type Draft = { key: string | null; name: string; description: string; permissions: Set<string> };

  let roles = $state<AdminRole[]>([]);
  let modules = $state<PermissionModule[]>([]);
  // False until the roles and invitations SQL has been run: access can be changed, but roles not added or renamed.
  let customRoles = $state(true);
  let loading = $state(true);
  let loadError = $state('');
  let draft = $state.raw<Draft | null>(null);
  let baseline = $state('');
  let saving = $state(false);
  let saveError = $state('');
  // Someone else saved this role while it was open here.
  let outdated = $state(false);
  let notice = $state('');
  let openActions = $state<string[]>([]);
  let confirmDelete = $state(false);

  const me = $derived($adminSession);
  const isSuper = $derived(me?.role === 'super_admin');
  const everyKey = $derived(modules.flatMap(keysOf));
  /** What the person editing holds: they can pass on nothing else. */
  const mine = $derived(new Set(isSuper ? everyKey : (me?.permissions ?? [])));
  const mayEdit = $derived($can('roles.update'));
  const grouped = $derived(groupModules(modules));
  const saved = $derived(roles.find((r) => r.key === draft?.key) ?? null);
  const isNew = $derived(draft?.key === null);
  const lockReason = $derived(
    draft?.key === 'super_admin'
      ? 'This role always has everything.'
      : !mayEdit
        ? 'You can look at roles but not change them.'
        : !isNew && draft?.key === me?.role
          ? 'This is your own role. Someone else has to change it.'
          : ''
  );
  const locked = $derived(Boolean(lockReason) || saving);
  const reach = $derived(coverage(modules, draft?.permissions ?? new Set()));

  const fingerprint = (d: Draft | null) => (d ? JSON.stringify([d.name.trim(), d.description.trim(), [...d.permissions].sort()]) : '');
  const dirty = $derived(Boolean(draft) && !lockReason && fingerprint(draft) !== baseline);

  const show = (next: Draft | null) => {
    draft = next;
    baseline = fingerprint(next);
    saveError = '';
    outdated = false;
    openActions = [];
  };

  const pick = (key: string | undefined) => {
    const role = roles.find((r) => r.key === key) ?? roles.find((r) => r.key !== 'super_admin') ?? roles[0];
    show(role ? { key: role.key, name: role.name, description: role.description ?? '', permissions: new Set(role.permissions) } : null);
    if (!role) return;
    const url = new URL(page.url);
    url.searchParams.set('role', role.key);
    replaceState(url, {});
  };

  const load = async (keep?: string) => {
    loadError = '';
    try {
      const [list, areas] = await Promise.all([api.roles.list(), api.roles.modules()]);
      roles = list.data;
      modules = areas.data.modules;
      customRoles = areas.data.custom_roles;
      pick(keep ?? new URL(location.href).searchParams.get('role') ?? undefined);
    } catch (e) {
      loadError = e instanceof Error ? e.message : 'Unable to load roles.';
    } finally {
      loading = false;
    }
  };

  const mayLeave = () => !dirty || confirm('Leave this role without saving your changes?');

  const choose = (key: string) => {
    if (key === draft?.key || !mayLeave()) return;
    notice = '';
    pick(key);
  };
  /** The list goes back to the open role when leaving it was refused. */
  const chooseFrom = (select: HTMLSelectElement) => {
    choose(select.value);
    select.value = draft?.key ?? '';
  };

  const startNew = () => {
    if (!mayLeave()) return;
    notice = '';
    show({ key: null, name: '', description: '', permissions: new Set() });
  };

  const setKeys = (permissions: Set<string>) => {
    if (draft && !locked) draft = { ...draft, permissions };
  };
  /** A new role can start with another one's access, as far as the person making it has it too. */
  const copyFrom = (key: string) => setKeys(new Set((roles.find((r) => r.key === key)?.permissions ?? []).filter((k) => mine.has(k))));
  const setLevel = (module: PermissionModule, level: ChosenLevel) => {
    if (draft) setKeys(withLevel(module, draft.permissions, level));
  };
  const setGroup = (areas: PermissionModule[], level: ChosenLevel) => {
    if (!draft) return;
    let next: Set<string> = draft.permissions;
    for (const module of areas) if (levelsFor(module).includes(level) && mayChoose(module, next, level, mine)) next = withLevel(module, next, level);
    setKeys(next);
  };
  const toggleAction = (key: string, on: boolean) => {
    const next = new Set(draft?.permissions);
    if (on) next.add(key);
    else next.delete(key);
    setKeys(next);
  };

  /** Only what was changed, so saving one thing never puts back an older version of another. */
  const changesTo = (role: AdminRole | null, next: { name: string; description: string | null; permissions: string[] }) => {
    const before = role?.permissions ?? [];
    const samePermissions = next.permissions.length === before.length && next.permissions.every((k) => before.includes(k));
    return {
      ...(next.name !== role?.name ? { name: next.name } : {}),
      ...(next.description !== (role?.description || null) ? { description: next.description } : {}),
      ...(samePermissions ? {} : { permissions: next.permissions, permissions_before: before })
    };
  };

  const save = async () => {
    if (!draft || saving) return;
    const name = draft.name.trim();
    if (customRoles && name.length < 2) {
      saveError = 'Give the role a name.';
      return;
    }
    const { key } = draft;
    const description = draft.description.trim() || null;
    const permissions = [...draft.permissions];
    saving = true;
    saveError = '';
    outdated = false;
    notice = '';
    try {
      if (key === null) {
        const { data } = await api.roles.create({ name, description, permissions });
        await load(data.key);
        notice = `${name} was created. Give it to people on the Users page.`;
      } else {
        await api.roles.update(key, changesTo(saved, { name, description, permissions }));
        await load(key);
        notice = 'Saved. People with this role have the change within a minute.';
      }
    } catch (e) {
      outdated = e instanceof ApiRequestError && e.status === 409;
      saveError = e instanceof Error ? e.message : 'Unable to save the role.';
    } finally {
      saving = false;
    }
  };

  const remove = async () => {
    confirmDelete = false;
    if (!saved) return;
    const { key, name } = saved;
    saveError = '';
    try {
      await api.roles.remove(key);
      show(null);
      await load('');
      notice = `${name} was deleted.`;
    } catch (e) {
      saveError = e instanceof Error ? e.message : 'Unable to delete the role.';
    }
  };

  // Closing or reloading the tab: cancel() raises the browser's own prompt
  // (a confirm() there is blocked). Moving within the CMS: ask in words.
  beforeNavigate(({ type, cancel }) => {
    if (!dirty) return;
    if (type === 'leave') cancel();
    else if (!confirm('Leave this page without saving your role?')) cancel();
  });

  onMount(() => load());

  const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
  const field = 'h-10 w-full min-w-0 rounded-md border border-ink/15 bg-surface px-3 text-sm text-ink outline-none transition placeholder:text-ink/35 focus:border-forest focus:ring-2 focus:ring-forest/15 disabled:bg-black/[0.02] disabled:text-ink/65';
  const labelText = 'text-[13px] text-ink/60';
  const card = 'min-w-0 rounded-[10px] border border-ink/10 bg-surface shadow-card';
</script>

<svelte:head><title>Roles & permissions</title></svelte:head>

{#snippet meter(permissions: ReadonlySet<string>)}
  {@const c = coverage(modules, permissions)}
  <span class="flex h-1.5 w-full overflow-hidden rounded-sm bg-ink/10" aria-hidden="true">
    <span class="bg-forest" style:width={`${(c.edit / modules.length) * 100}%`}></span>
    <span class="bg-forest/35" style:width={`${(c.view / modules.length) * 100}%`}></span>
  </span>
{/snippet}

<div class="mx-auto grid w-full max-w-[1400px] gap-5">
  <AdminPageHeader
    eyebrow="Administration"
    title="Roles & permissions"
    description="Each role is a job in the office: what it can open and what it can change."
    actionLabel={mayEdit && customRoles && !loading && !loadError ? 'New role' : ''}
    actionIcon={Plus}
    on:action={startNew}
  />

  {#if loading}
    <LoadingState message="Loading roles…" />
  {:else if loadError}
    <ErrorState message={loadError} />
  {:else}
    {#if mayEdit && !customRoles}
      <p class="{card} px-5 py-4 text-sm leading-6 text-ink/70 sm:px-6">
        You can change what each role does. To add or rename roles, run <span class="font-mono text-[13px]">2026-12-11-admin-roles-invites.sql</span> first.
      </p>
    {/if}

    <div class="grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <label class="{card} grid gap-1.5 p-5 lg:hidden">
        <span class={labelText}>Role</span>
        <select class={field} value={draft?.key ?? ''} onchange={(e) => chooseFrom(e.currentTarget)}>
          {#if isNew}<option value="">New role</option>{/if}
          {#each roles as r (r.key)}<option value={r.key}>{r.name}{r.user_count ? ` · ${people(r.user_count)}` : ''}</option>{/each}
        </select>
      </label>

      <nav class="{card} hidden p-2 lg:sticky lg:top-0 lg:block" aria-label="Roles">
        <ul class="grid gap-0.5">
          {#each roles as r (r.key)}
            {@const on = draft?.key === r.key}
            <li>
              <button
                type="button"
                class="grid w-full gap-2 rounded-md px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/25 {on ? 'bg-ink/[0.06]' : 'hover:bg-ink/[0.03]'}"
                aria-current={on ? 'true' : undefined}
                onclick={() => choose(r.key)}
              >
                <span class="flex items-baseline justify-between gap-3">
                  <span class="truncate text-sm {on ? 'text-heading' : 'text-ink/80'}">{r.name}</span>
                  {#if r.user_count}<span class="shrink-0 text-xs tabular-nums text-ink/50" title={people(r.user_count)}>{r.user_count}</span>{/if}
                </span>
                {@render meter(new Set(r.permissions))}
              </button>
            </li>
          {/each}
        </ul>
        <p class="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-ink/10 px-3 pb-1.5 pt-3 text-xs text-ink/55">
          <span class="inline-flex items-center gap-1.5"><span class="h-2 w-2 rounded-sm bg-forest"></span>Edit</span>
          <span class="inline-flex items-center gap-1.5"><span class="h-2 w-2 rounded-sm bg-forest/35"></span>View</span>
          <span class="inline-flex items-center gap-1.5"><span class="h-2 w-2 rounded-sm bg-ink/10"></span>None</span>
        </p>
      </nav>

      {#if draft}
        {@const d = draft}
        <div class="grid min-w-0 gap-5">
          <section class="{card} grid gap-6 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_14rem] md:gap-8" aria-label="Role">
            <div class="grid min-w-0 content-start gap-4">
              <label class="grid gap-1.5">
                <span class={labelText}>Role name</span>
                <input class={field} value={d.name} maxlength="60" placeholder="e.g. Rates desk" disabled={locked || !customRoles} oninput={(e) => (draft = { ...d, name: e.currentTarget.value })} />
              </label>
              <label class="grid gap-1.5">
                <span class={labelText}>What it is for</span>
                <textarea class="{field} h-auto min-h-[68px] py-2.5 leading-6" rows="2" maxlength="300" placeholder="e.g. Keeps hotel rates up to date" disabled={locked || !customRoles} value={d.description} oninput={(e) => (draft = { ...d, description: e.currentTarget.value })}></textarea>
              </label>
              {#if isNew}
                <label class="grid gap-1.5">
                  <span class={labelText}>Start with the access of</span>
                  <select class={field} disabled={locked} onchange={(e) => copyFrom(e.currentTarget.value)}>
                    <option value="">Nothing</option>
                    {#each roles.filter((r) => r.key !== 'super_admin') as r (r.key)}<option value={r.key}>{r.name}</option>{/each}
                  </select>
                </label>
              {/if}
              {#if lockReason}<p class="flex items-center gap-2 text-[13px] text-ink/60"><Lock size={14} class="shrink-0" />{lockReason}</p>{/if}
            </div>

            <div class="grid content-start gap-4 border-t border-ink/10 pt-5 md:border-l md:border-t-0 md:pl-8 md:pt-0">
              <dl class="grid grid-cols-3 gap-2">
                {#each [['Edit', reach.edit], ['View', reach.view], ['None', reach.none]] as [label, value] (label)}
                  <div class="flex flex-col-reverse">
                    <dt class="text-xs text-ink/55">{label}</dt>
                    <dd class="text-2xl tabular-nums text-heading">{value}</dd>
                  </div>
                {/each}
              </dl>
              {@render meter(d.permissions)}
              <p class="text-[13px] leading-5 text-ink/60">
                Of {modules.length} areas.
                {#if saved}
                  {#if $can('admin_users.view')}<a class="text-forest underline decoration-ink/25 underline-offset-4 hover:decoration-current" href={`/admin/users?role=${saved.key}`}>{people(saved.user_count)}</a>{:else}{people(saved.user_count)}{/if}
                  {saved.user_count === 1 ? 'has' : 'have'} this role.
                {/if}
              </p>
            </div>
          </section>

          {#if d.key !== 'super_admin'}
            {#each grouped as group (group.label)}
              <section class="{card} overflow-hidden" aria-label={group.label}>
                <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-ink/10 px-5 py-3 sm:px-6">
                  <h2 class="text-base text-heading">{group.label}</h2>
                  {#if !lockReason && group.modules.length > 1}
                    <div class="flex items-center gap-1 text-[13px] text-ink/55" role="group" aria-label={`Set all of ${group.label}`}>
                      <span class="mr-1">Set all:</span>
                      {#each ['none', 'read', 'write'] as const as level (level)}
                        <button type="button" class="rounded px-2 py-1 text-ink/70 transition hover:bg-ink/[0.06] hover:text-ink" disabled={locked} onclick={() => setGroup(group.modules, level)}>{LEVEL_LABEL[level]}</button>
                      {/each}
                    </div>
                  {/if}
                </div>
                <ul>
                  {#each group.modules as module (module.key)}
                    {@const level = levelOf(module, d.permissions)}
                    {@const open = openActions.includes(module.key)}
                    <li class="border-b border-ink/[0.07] px-5 py-3 last:border-b-0 sm:px-6">
                      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <div class="min-w-0 flex-1 basis-40">
                          <p class="text-sm {level === 'none' ? 'text-ink/55' : 'text-ink'}">{module.label}</p>
                          {#if level === 'custom'}
                            <p class="mt-0.5 text-[13px] text-ink/60">{customSummary(module, d.permissions)}</p>
                          {/if}
                        </div>
                        <div class="flex items-center gap-2">
                          <div class="inline-flex rounded-md bg-ink/[0.06] p-[3px]" role="group" aria-label={`${module.label} access`}>
                            {#each levelsFor(module) as choice (choice)}
                              {@const on = level === choice}
                              {@const allowed = mayChoose(module, d.permissions, choice, mine)}
                              <button
                                type="button"
                                aria-pressed={on}
                                disabled={locked || !allowed}
                                title={!lockReason && !allowed ? 'You can only change access you have yourself.' : undefined}
                                class="min-w-[3.75rem] rounded-[5px] px-2.5 py-1.5 text-[13px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/30 {on
                                  ? choice === 'write'
                                    ? 'bg-forest text-white shadow-sm'
                                    : 'bg-surface text-ink shadow-sm'
                                  : 'text-ink/60 enabled:hover:text-ink disabled:text-ink/35'}"
                                onclick={() => setLevel(module, choice)}
                              >{LEVEL_LABEL[choice]}</button>
                            {/each}
                          </div>
                          <button
                            type="button"
                            class="grid h-9 w-9 shrink-0 place-items-center rounded-md transition hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/30 {open ? 'bg-ink/[0.06] text-ink' : 'text-ink/50'}"
                            aria-expanded={open}
                            aria-label={`${module.label}: single actions`}
                            title="Single actions"
                            onclick={() => (openActions = open ? openActions.filter((k) => k !== module.key) : [...openActions, module.key])}
                          ><SlidersHorizontal size={15} /></button>
                        </div>
                      </div>
                      {#if open}
                        <div class="mt-3 flex flex-wrap gap-x-6 gap-y-2.5 border-t border-ink/[0.07] pt-3">
                          {#each keysOf(module) as key (key)}
                            <label class="inline-flex items-center gap-2 text-sm text-ink/80">
                              <input type="checkbox" class="h-4 w-4 accent-forest" checked={d.permissions.has(key)} disabled={locked || !mine.has(key)} onchange={(e) => toggleAction(key, e.currentTarget.checked)} />
                              <span class="inline-block first-letter:uppercase">{actionLabel(key)}</span>
                            </label>
                          {/each}
                        </div>
                      {/if}
                    </li>
                  {/each}
                </ul>
              </section>
            {/each}
          {/if}

          {#if saved && !saved.is_system && !lockReason}
            <p><button type="button" class="text-sm text-red-700 underline-offset-4 hover:underline dark:text-red-400" disabled={saving} onclick={() => (confirmDelete = true)}>Delete this role</button></p>
          {/if}

          {#if dirty || isNew || saveError || notice}
            <div class="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-[10px] border border-ink/10 bg-surface px-5 py-4 shadow-[0_12px_32px_rgba(57,61,50,0.16)]" role="region" aria-label="Save role">
              <p class="min-w-0 flex-1 basis-56 text-sm" role="status">
                {#if saveError}<span class="text-red-700 dark:text-red-400">{saveError}</span>
                {:else if dirty || isNew}<span class="text-ink/70">{isNew ? 'New role, not saved yet' : 'Unsaved changes'}</span>
                {:else}<span class="text-forest">{notice}</span>{/if}
              </p>
              {#if dirty || isNew}
                <div class="flex gap-2">
                  {#if outdated}
                    <AdminButton on:click={() => load(d.key ?? undefined)}>Load it again</AdminButton>
                  {:else}
                    <AdminButton variant="ghost" disabled={saving} on:click={() => pick(d.key ?? undefined)}>{isNew ? 'Cancel' : 'Discard'}</AdminButton>
                    <AdminButton disabled={saving} on:click={save}>{saving ? 'Saving…' : isNew ? 'Create role' : 'Save'}</AdminButton>
                  {/if}
                </div>
              {/if}
            </div>
          {/if}
        </div>
      {/if}
    </div>
  {/if}
</div>

<ConfirmModal
  open={confirmDelete}
  title={`Delete ${saved?.name ?? 'this role'}?`}
  message="Only a role nobody has can be deleted. This cannot be undone."
  on:confirm={remove}
  on:cancel={() => (confirmDelete = false)}
/>
