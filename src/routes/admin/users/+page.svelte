<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, scale } from 'svelte/transition';
  import { Copy, Edit, KeyRound, Lock, Plus, Power, Search, ShieldCheck, ShieldOff, Trash2, UserPlus, X } from '@lucide/svelte';
  import { adminSession, can } from '$lib/admin-session';
  import { api, type AdminInvite, type AdminRole, type InviteLink } from '$lib/api/client';
  import { leastAccess } from '$lib/permission-levels';
  import AdminButton from '$lib/components/admin/AdminButton.svelte';
  import AdminEmptyState from '$lib/components/admin/AdminEmptyState.svelte';
  import AdminFormInput from '$lib/components/admin/AdminFormInput.svelte';
  import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
  import AdminSelect from '$lib/components/admin/AdminSelect.svelte';
  import AdminToolbar from '$lib/components/admin/AdminToolbar.svelte';
  import ConfirmModal from '$lib/components/admin/ConfirmModal.svelte';
  import MediaPicker from '$lib/components/admin/MediaPicker.svelte';
  import RoleBadge from '$lib/components/admin/RoleBadge.svelte';
  import ToastStack from '$lib/components/admin/ToastStack.svelte';
  import ErrorState from '$lib/components/public/ErrorState.svelte';
  import LoadingState from '$lib/components/public/LoadingState.svelte';

  type Option = { label: string; value: string };
  type Toast = { id: string; message: string; type: 'error' | 'success' };
  type User = {
    avatar_url?: string | null;
    created_at?: string;
    email: string;
    full_name: string;
    id: string;
    is_active: boolean;
    last_login_at?: string | null;
    phone?: string | null;
    role: string;
  };

  let roles: AdminRole[] = [];
  // False until the roles and invitations SQL has been run: nobody can be invited yet.
  let canInvite = false;
  let invites: AdminInvite[] = [];
  let rows: User[] = [];
  let loading = true;
  let saving = false;
  let savingPassword = false;
  let deleting = false;
  let error = '';
  let search = '';
  let roleFilter = 'all';
  let statusFilter = 'all';

  $: me = $adminSession;
  $: isSuperAdmin = me?.role === 'super_admin';
  $: roleOf = new Map(roles.map((r) => [r.key, r]));
  $: roleName = (key: string) => roleOf.get(key)?.name ?? key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
  /**
   * A role can be given, and its people managed, only by someone who can do
   * everything it can. The API has the same rule.
   */
  $: withinReach = (key: string) => {
    if (isSuperAdmin) return true;
    if (key === 'super_admin') return false;
    return (roleOf.get(key)?.permissions ?? []).every((permission) => $can(permission));
  };
  $: assignableRoles = roles.filter((r) => withinReach(r.key)).map((r) => ({ label: r.name, value: r.key }));

  let toasts: Toast[] = [];
  let modalOpen = false;
  let editing: User | null = null;
  let pwUser: User | null = null;
  let confirmOpen = false;
  let toDelete: User | null = null;
  let newPassword = '';
  // Which accounts have two-step sign-in on: id → when it was turned on.
  let twoFactor: Record<string, string> = {};
  let toReset: User | null = null;
  let resetting = false;

  // Whoever is added starts with the least access until a role is chosen for them.
  const startingRole = () => leastAccess(roles.filter((r) => withinReach(r.key)));
  const emptyForm = () => ({ full_name: '', email: '', password: '', phone: '', avatar_url: '', role: 'viewer', is_active: true });
  let form = emptyForm();

  $: stats = {
    total: rows.length,
    active: rows.filter((u) => u.is_active).length,
    superAdmins: rows.filter((u) => u.role === 'super_admin').length
  };

  const showToast = (message: string, type: Toast['type'] = 'success') => {
    const id = crypto.randomUUID();
    toasts = [{ id, message, type }, ...toasts].slice(0, 4);
    setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); }, 3500);
  };
  const dismissToast = (e: CustomEvent<string>) => { toasts = toasts.filter((t) => t.id !== e.detail); };

  const fmtDate = (v?: string | null) => (v ? new Intl.DateTimeFormat('en', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(v)) : 'Never');
  const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';

  $: isSelf = (u: User) => u.id === me?.sub;
  $: waiting = invites.filter((i) => i.state === 'pending' || i.state === 'expired');

  const load = async () => {
    loading = true;
    error = '';
    try {
      const res = await api.users.list({ search, role: roleFilter, is_active: statusFilter === 'all' ? undefined : statusFilter, limit: 200 });
      rows = res.data.items as unknown as User[];
      // Shown beside the list. If one cannot be read the list still loads, without it.
      [twoFactor, invites] = await Promise.all([
        api.users.twoFactor().then((r) => r.data ?? {}).catch(() => ({})),
        api.users.invites().then((r) => r.data ?? []).catch(() => [])
      ]);
    } catch (err) {
      error = err instanceof Error ? err.message : 'Unable to load admin users.';
    } finally {
      loading = false;
    }
  };

  const openCreate = () => { editing = null; form = { ...emptyForm(), role: startingRole() }; modalOpen = true; };
  const openEdit = (u: User) => {
    editing = u;
    form = { full_name: u.full_name, email: u.email, password: '', phone: u.phone ?? '', avatar_url: u.avatar_url ?? '', role: u.role, is_active: u.is_active };
    modalOpen = true;
  };
  const closeModal = () => { modalOpen = false; editing = null; form = emptyForm(); };

  const save = async () => {
    if (!form.full_name.trim() || !form.email.trim()) { showToast('Name and email are required.', 'error'); return; }
    if (!editing && form.password.length < 10) { showToast('Password must be at least 10 characters.', 'error'); return; }
    saving = true;
    try {
      if (editing) {
        await api.users.update(editing.id, {
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || null,
          avatar_url: form.avatar_url.trim() || null,
          role: form.role,
          is_active: form.is_active
        });
        showToast('User updated successfully.');
      } else {
        await api.users.create({
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          password: form.password,
          phone: form.phone.trim() || null,
          avatar_url: form.avatar_url.trim() || null,
          role: form.role,
          is_active: form.is_active
        });
        showToast('User created successfully.');
      }
      closeModal();
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save user.', 'error');
    } finally {
      saving = false;
    }
  };

  const toggleStatus = async (u: User) => {
    try {
      await api.users.updateStatus(u.id, { is_active: !u.is_active });
      showToast(u.is_active ? 'User deactivated.' : 'User activated.');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update status.', 'error');
    }
  };

  const openPassword = (u: User) => { pwUser = u; newPassword = ''; };
  const closePassword = () => { pwUser = null; newPassword = ''; };
  const savePassword = async () => {
    if (!pwUser) return;
    if (newPassword.length < 10) { showToast('Password must be at least 10 characters.', 'error'); return; }
    savingPassword = true;
    try {
      await api.users.updatePassword(pwUser.id, { password: newPassword });
      showToast('Password updated successfully.');
      closePassword();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update password.', 'error');
    } finally {
      savingPassword = false;
    }
  };

  /**
   * For someone who cannot get in: a lost phone and no recovery codes left.
   * Their password is untouched; with two-step sign-in off they sign in with it
   * and can set the app up again.
   */
  const confirmReset = async () => {
    if (!toReset) return;
    resetting = true;
    try {
      await api.users.resetTwoFactor(toReset.id);
      showToast('Two-step sign-in was reset for this account.');
      toReset = null;
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reset two-step sign-in.', 'error');
    } finally {
      resetting = false;
    }
  };

  const openDelete = (u: User) => { toDelete = u; confirmOpen = true; };
  const confirmDelete = async () => {
    if (!toDelete) return;
    deleting = true;
    try {
      await api.users.remove(toDelete.id);
      showToast('User removed.');
      confirmOpen = false;
      toDelete = null;
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove user.', 'error');
    } finally {
      deleting = false;
    }
  };

  // ── Invitations ────────────────────────────────────────────────────────────
  const emptyInvite = () => ({ email: '', full_name: '', role: '', note: '', send_email: true });
  let inviteOpen = false;
  let inviteForm = emptyInvite();
  let inviting = false;
  let inviteError = '';
  // The link is in the answer once and stored nowhere, so it stays open until it is closed on purpose.
  let made: InviteLink | null = null;
  let copied = false;
  let linkField: HTMLInputElement;
  let toCancel: AdminInvite | null = null;
  let busyInvite = '';

  $: chosenRole = roleOf.get(inviteForm.role);

  const openInvite = () => { inviteForm = { ...emptyInvite(), role: startingRole() }; inviteError = ''; inviteOpen = true; };

  const sendInvite = async () => {
    inviting = true;
    inviteError = '';
    try {
      const { data } = await api.users.invite({
        email: inviteForm.email.trim(),
        full_name: inviteForm.full_name.trim() || null,
        role: inviteForm.role,
        note: inviteForm.note.trim() || null,
        send_email: inviteForm.send_email,
        origin: location.origin
      });
      inviteOpen = false;
      copied = false;
      made = data;
      await load();
    } catch (err) {
      inviteError = err instanceof Error ? err.message : 'Unable to create the invitation.';
    } finally {
      inviting = false;
    }
  };

  /** A new link for the same invitation. The old one stops working. */
  const renewInvite = async (invite: AdminInvite, send_email: boolean) => {
    busyInvite = invite.id;
    try {
      const { data } = await api.users.renewInvite(invite.id, { send_email, origin: location.origin });
      copied = false;
      made = data;
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to make a new link.', 'error');
    } finally {
      busyInvite = '';
    }
  };

  const cancelInvite = async () => {
    const invite = toCancel;
    toCancel = null;
    if (!invite) return;
    try {
      await api.users.revokeInvite(invite.id);
      showToast('Invitation withdrawn. Its link no longer works.');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to withdraw the invitation.', 'error');
    }
  };

  const copyLink = async () => {
    if (!made) return;
    try {
      await navigator.clipboard.writeText(made.link);
      copied = true;
    } catch {
      linkField?.select(); // no clipboard access: ready for Cmd/Ctrl + C
    }
  };

  const loadRoles = async () => {
    try {
      const [list, areas] = await Promise.all([api.roles.list(), api.roles.modules()]);
      roles = list.data;
      canInvite = areas.data.custom_roles;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load roles.', 'error');
    }
  };

  onMount(() => {
    // ?role= comes from the Roles page: the people who have that role.
    roleFilter = new URL(location.href).searchParams.get('role') ?? 'all';
    loadRoles();
    load();
  });
</script>

<ToastStack {toasts} on:dismiss={dismissToast} />

<div class="mx-auto grid w-full max-w-[1500px] gap-6">
  <AdminPageHeader
    eyebrow="Administration"
    title="Admin Users"
    description="Who can sign in to the CMS, and with which role."
    secondaryLabel={$can('admin_users.create') && canInvite ? 'Add with a password' : ''}
    actionLabel={!$can('admin_users.create') || !roles.length ? '' : canInvite ? 'Invite someone' : 'New User'}
    actionIcon={Plus}
    on:secondary={openCreate}
    on:action={() => (canInvite ? openInvite() : openCreate())}
  />

  <div class="grid grid-cols-3 gap-3">
    {#each [['Total users', stats.total, 'text-ink'], ['Active', stats.active, 'text-emerald-600'], ['Super admins', stats.superAdmins, 'text-goldfinch-gold']] as [label, value, tone]}
      <div class="rounded-2xl border border-ink/10 bg-surface p-4 shadow-sm">
        <p class="text-xs font-semibold text-ink/50">{label}</p>
        <p class={`mt-1 text-2xl font-extrabold ${tone}`}>{value}</p>
      </div>
    {/each}
  </div>

  <AdminToolbar className="grid gap-3 md:grid-cols-[1fr_180px_160px_auto] md:items-end">
    <label class="grid gap-2 text-sm font-medium text-ink">
      <span>Search</span>
      <span class="flex h-11 items-center gap-2 rounded-2xl border border-ink/10 bg-surface px-3 shadow-sm transition focus-within:border-forest/45 focus-within:ring-2 focus-within:ring-forest/10">
        <Search size={16} class="text-ink/45" />
        <input class="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink/35" bind:value={search} placeholder="Name, email, phone..." on:keydown={(e) => e.key === 'Enter' && load()} />
      </span>
    </label>
    <AdminSelect label="Role" name="role_filter" bind:value={roleFilter} options={[{ label: 'All roles', value: 'all' }, ...roles.map((r) => ({ label: r.name, value: r.key }))]} />
    <AdminSelect label="Status" name="status_filter" bind:value={statusFilter} options={[{ label: 'All statuses', value: 'all' }, { label: 'Active', value: 'true' }, { label: 'Inactive', value: 'false' }]} />
    <AdminButton variant="secondary" on:click={load}>Apply</AdminButton>
  </AdminToolbar>

  {#if loading}
    <LoadingState message="Loading users..." />
  {:else if error}
    <ErrorState message={error} />
  {:else if rows.length === 0}
    <AdminEmptyState title="No admin users found" message="Nobody matches this search and these filters." icon={UserPlus} />
  {:else}
    <div class="overflow-hidden rounded-[8px] border border-ink/10 bg-surface shadow-[0_18px_50px_rgba(57,61,50,0.06)]">
      <div class="overflow-x-auto">
        <table class="w-full min-w-[900px] text-sm">
          <thead class="bg-sand/70 text-xs uppercase tracking-[0.08em] text-ink/60">
            <tr>
              <th class="px-4 py-3 text-left font-semibold">User</th>
              <th class="px-4 py-3 text-left font-semibold">Role</th>
              <th class="px-4 py-3 text-left font-semibold">Status</th>
              <th class="px-4 py-3 text-left font-semibold">Last login</th>
              <th class="px-4 py-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-ink/10">
            {#each rows as u (u.id)}
              <tr class="transition hover:bg-sand/25">
                <td class="px-4 py-3">
                  <div class="flex items-center gap-3">
                    <div class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-forest/10 text-xs font-bold text-forest">{initials(u.full_name)}</div>
                    <div class="min-w-0">
                      <p class="font-semibold text-ink">{u.full_name}{#if isSelf(u)}<span class="ml-1 text-[11px] font-medium text-ink/40">(you)</span>{/if}</p>
                      <p class="truncate text-xs text-ink/55">{u.email}</p>
                    </div>
                  </div>
                </td>
                <td class="px-4 py-3"><RoleBadge role={u.role} name={roleName(u.role)} /></td>
                <td class="px-4 py-3">
                  {#if u.is_active}
                    <span class="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200/70">Active</span>
                  {:else}
                    <span class="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200">Inactive</span>
                  {/if}
                  {#if twoFactor[u.id]}
                    <span class="ml-1 inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-700 ring-1 ring-sky-200/70" title={`Two-step sign-in on since ${fmtDate(twoFactor[u.id])}`}>
                      <ShieldCheck size={11} />2-step
                    </span>
                  {/if}
                </td>
                <td class="px-4 py-3 text-ink/65">{fmtDate(u.last_login_at)}</td>
                <td class="px-4 py-3">
                  <div class="flex justify-end gap-1.5">
                    {#if withinReach(u.role)}
                      {#if $can('admin_users.update')}
                      <button class="grid h-9 w-9 place-items-center rounded-xl border border-ink/10 bg-surface text-ink/70 shadow-sm transition hover:border-goldfinch-gold/35 hover:bg-sand/70" type="button" aria-label="Edit" on:click={() => openEdit(u)}><Edit size={15} /></button>
                      <button class="grid h-9 w-9 place-items-center rounded-xl border border-ink/10 bg-surface text-ink/70 shadow-sm transition hover:border-goldfinch-gold/35 hover:bg-sand/70" type="button" aria-label="Change password" on:click={() => openPassword(u)}><KeyRound size={15} /></button>
                      {#if twoFactor[u.id] && !isSelf(u)}
                        <!-- Your own is turned off from Sign-in security, with your password and a code. -->
                        <button class="grid h-9 w-9 place-items-center rounded-xl border border-ink/10 bg-surface text-ink/70 shadow-sm transition hover:border-goldfinch-gold/35 hover:bg-sand/70" type="button" aria-label="Reset two-step sign-in" title="Reset two-step sign-in" on:click={() => (toReset = u)}><ShieldOff size={15} /></button>
                      {/if}
                      <button class={`grid h-9 w-9 place-items-center rounded-xl border bg-surface shadow-sm transition disabled:opacity-30 ${u.is_active ? 'border-amber-200 text-amber-600 hover:bg-amber-50' : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'}`} type="button" aria-label={u.is_active ? 'Deactivate' : 'Activate'} disabled={isSelf(u)} on:click={() => toggleStatus(u)}><Power size={15} /></button>
                      {/if}
                      {#if $can('admin_users.delete')}
                      <button class="grid h-9 w-9 place-items-center rounded-xl border border-red-200 bg-surface text-red-600 shadow-sm transition hover:bg-red-50 disabled:opacity-30" type="button" aria-label="Delete" disabled={isSelf(u)} on:click={() => openDelete(u)}><Trash2 size={15} /></button>
                      {/if}
                    {:else}
                      <span class="inline-flex items-center gap-1 text-xs text-ink/50" title="Only someone with at least the same access can change this account"><Lock size={13} />More access than you</span>
                    {/if}
                  </div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  {/if}

  {#if waiting.length}
    <section class="overflow-hidden rounded-[10px] border border-ink/10 bg-surface shadow-card" aria-labelledby="invitations">
      <h2 id="invitations" class="border-b border-ink/10 px-5 py-4 text-base text-heading sm:px-6">Invitations not accepted yet</h2>
      <ul>
        {#each waiting as invite (invite.id)}
          <li class="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-ink/[0.07] px-5 py-3.5 last:border-b-0 sm:px-6">
            <div class="min-w-0 flex-1 basis-56">
              <p class="truncate text-sm text-ink">{invite.full_name ? `${invite.full_name} · ` : ''}{invite.email}</p>
              <p class="mt-0.5 text-[13px] text-ink/60">
                {#if invite.state === 'expired'}<span class="text-clay">Expired {fmtDate(invite.expires_at)}</span>{:else}Works until {fmtDate(invite.expires_at)}{/if}{invite.invited_by_name ? ` · invited by ${invite.invited_by_name}` : ''}
              </p>
            </div>
            <RoleBadge role={invite.role} name={invite.role_name} />
            {#if $can('admin_users.create') && withinReach(invite.role)}
              <div class="flex gap-1">
                <AdminButton size="sm" variant="ghost" disabled={busyInvite === invite.id} on:click={() => renewInvite(invite, true)}>Email again</AdminButton>
                <AdminButton size="sm" variant="ghost" disabled={busyInvite === invite.id} on:click={() => renewInvite(invite, false)}>New link</AdminButton>
                <AdminButton size="sm" variant="ghost" disabled={busyInvite === invite.id} on:click={() => (toCancel = invite)}>Withdraw</AdminButton>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</div>

<!-- create / edit modal -->
{#if modalOpen}
  <div class="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4 backdrop-blur-sm" transition:fade={{ duration: 140 }}>
    <form class="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-[10px] border border-ink/10 bg-surface p-5 shadow-[0_24px_80px_rgba(57,61,50,0.18)] sm:p-6" transition:scale={{ duration: 160, start: 0.98 }} on:submit|preventDefault={save}>
      <div class="flex items-start justify-between gap-4">
        <div>
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-forest/70">{editing ? 'Edit user' : 'New user'}</p>
          <h2 class="mt-1 text-2xl font-bold text-ink">{editing ? editing.full_name : 'Create admin user'}</h2>
        </div>
        <button class="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-ink/10 bg-surface text-ink shadow-sm transition hover:bg-sand" type="button" aria-label="Close" on:click={closeModal}><X size={18} /></button>
      </div>

      <div class="mt-6 grid gap-4">
        <div class="grid gap-4 sm:grid-cols-2">
          <AdminFormInput label="Full name" name="full_name" bind:value={form.full_name} required />
          <AdminFormInput label="Email" name="email" type="email" bind:value={form.email} required />
        </div>
        {#if !editing}
          <AdminFormInput label="Password" name="password" type="password" bind:value={form.password} placeholder="At least 10 characters" required />
        {/if}
        <div class="grid gap-4 sm:grid-cols-2">
          <AdminFormInput label="Phone" name="phone" bind:value={form.phone} />
          {#if editing && isSelf(editing)}
            <div class="grid content-start gap-1.5">
              <span class="text-[13px] font-semibold text-ink/65">Role</span>
              <p class="flex h-11 items-center text-sm text-ink/70">{roleName(form.role)}. You cannot change your own.</p>
            </div>
          {:else}
            <AdminSelect label="Role" name="role" bind:value={form.role} options={assignableRoles} />
          {/if}
        </div>
        <!-- Square: the topbar renders this in a round 9x9 frame with object-cover. -->
        <MediaPicker label="Avatar" uploadFolder="users/avatars" aspect="aspect-square" bind:value={form.avatar_url} />
        <label class="flex cursor-pointer items-center gap-3 rounded-2xl border border-ink/10 bg-surface p-4 transition hover:bg-sand/30">
          <input class="h-4 w-4 accent-forest" type="checkbox" bind:checked={form.is_active} disabled={Boolean(editing && isSelf(editing))} />
          <div>
            <p class="text-sm font-semibold text-ink">Active account</p>
            <p class="text-xs text-ink/50">Inactive users cannot sign in to the admin.</p>
          </div>
        </label>
      </div>

      <div class="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <AdminButton variant="secondary" type="button" on:click={closeModal}>Cancel</AdminButton>
        <AdminButton type="submit" disabled={saving}>{saving ? 'Saving...' : editing ? 'Save Changes' : 'Create User'}</AdminButton>
      </div>
    </form>
  </div>
{/if}

<!-- change password modal -->
{#if pwUser}
  <div class="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4 backdrop-blur-sm" transition:fade={{ duration: 140 }}>
    <form class="w-full max-w-md rounded-[10px] border border-ink/10 bg-surface p-6 shadow-[0_24px_80px_rgba(57,61,50,0.18)]" transition:scale={{ duration: 160, start: 0.98 }} on:submit|preventDefault={savePassword}>
      <div class="flex items-start justify-between gap-4">
        <div>
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-forest/70">Change password</p>
          <h2 class="mt-1 text-xl font-bold text-ink">{pwUser.full_name}</h2>
        </div>
        <button class="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-ink/10 bg-surface text-ink shadow-sm transition hover:bg-sand" type="button" aria-label="Close" on:click={closePassword}><X size={18} /></button>
      </div>
      <div class="mt-5">
        <AdminFormInput label="New password" name="new_password" type="password" bind:value={newPassword} placeholder="At least 10 characters" required />
      </div>
      <div class="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <AdminButton variant="secondary" type="button" on:click={closePassword}>Cancel</AdminButton>
        <AdminButton type="submit" disabled={savingPassword}><KeyRound size={15} />{savingPassword ? 'Saving...' : 'Update Password'}</AdminButton>
      </div>
    </form>
  </div>
{/if}

<!-- invite modal -->
{#if inviteOpen}
  <div class="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4 backdrop-blur-sm" transition:fade={{ duration: 140 }}>
    <form class="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[10px] border border-ink/10 bg-surface p-5 shadow-[0_24px_80px_rgba(57,61,50,0.18)] sm:p-6" transition:scale={{ duration: 160, start: 0.98 }} aria-labelledby="invite-title" on:submit|preventDefault={sendInvite}>
      <div class="flex items-start justify-between gap-4">
        <div>
          <h2 id="invite-title" class="text-xl font-bold text-ink">Invite someone</h2>
          <p class="mt-1 text-sm leading-6 text-ink/60">They choose their own password from a link that works once and lasts 7 days.</p>
        </div>
        <button class="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-ink/10 bg-surface text-ink shadow-sm transition hover:bg-sand" type="button" aria-label="Close" on:click={() => (inviteOpen = false)}><X size={18} /></button>
      </div>
      <div class="mt-5 grid gap-4">
        <AdminFormInput label="Email" name="invite_email" type="email" bind:value={inviteForm.email} required />
        <div class="grid gap-4 sm:grid-cols-2">
          <AdminFormInput label="Name (optional)" name="invite_name" bind:value={inviteForm.full_name} />
          <AdminSelect label="Role" name="invite_role" bind:value={inviteForm.role} options={assignableRoles} />
        </div>
        {#if chosenRole?.description}<p class="-mt-1 text-[13px] leading-5 text-ink/60">{chosenRole.description}</p>{/if}
        <AdminFormInput label="Note in the email (optional)" name="invite_note" bind:value={inviteForm.note} />
        <label class="flex cursor-pointer items-center gap-3 text-sm text-ink/80">
          <input class="h-4 w-4 accent-forest" type="checkbox" bind:checked={inviteForm.send_email} />
          Email them the link
        </label>
        {#if inviteError}<p class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{inviteError}</p>{/if}
      </div>
      <div class="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <AdminButton variant="secondary" on:click={() => (inviteOpen = false)}>Cancel</AdminButton>
        <AdminButton type="submit" disabled={inviting}>{inviting ? 'Inviting…' : 'Invite'}</AdminButton>
      </div>
    </form>
  </div>
{/if}

<!-- the link, shown this once -->
{#if made}
  <div class="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4 backdrop-blur-sm" transition:fade={{ duration: 140 }}>
    <div class="w-full max-w-lg rounded-[10px] border border-ink/10 bg-surface p-5 shadow-[0_24px_80px_rgba(57,61,50,0.18)] sm:p-6" role="dialog" aria-modal="true" aria-labelledby="link-title" transition:scale={{ duration: 160, start: 0.98 }}>
      <h2 id="link-title" class="text-xl font-bold text-ink">{made.emailed ? 'Invitation sent' : 'Send them this link'}</h2>
      <p class="mt-2 text-sm leading-6 text-ink/65">
        {#if made.emailed}It was emailed to {made.invite.email}. You can also send the link yourself.{:else}Nothing was emailed to {made.invite.email}, so send the link yourself.{/if}
        It is shown only now, works once and lasts until {fmtDate(made.invite.expires_at)}.
      </p>
      <div class="mt-4 flex gap-2">
        <input class="h-10 w-full min-w-0 rounded-md border border-ink/15 bg-black/[0.02] px-3 font-mono text-xs text-ink outline-none focus:border-forest focus:ring-2 focus:ring-forest/15" aria-label="Invitation link" readonly value={made.link} bind:this={linkField} on:focus={(e) => e.currentTarget.select()} />
        <AdminButton className="shrink-0" on:click={copyLink}><Copy size={15} />{copied ? 'Copied' : 'Copy'}</AdminButton>
      </div>
      <div class="mt-6 flex justify-end">
        <AdminButton variant="secondary" on:click={() => (made = null)}>Done</AdminButton>
      </div>
    </div>
  </div>
{/if}

<ConfirmModal
  open={Boolean(toCancel)}
  title="Withdraw this invitation?"
  message={`The link sent to ${toCancel?.email ?? 'them'} stops working. You can invite them again later.`}
  on:cancel={() => (toCancel = null)}
  on:confirm={cancelInvite}
/>

<ConfirmModal
  open={confirmOpen}
  title="Remove admin user"
  message={`Remove "${toDelete?.full_name ?? 'this user'}"? This soft-deletes the account and revokes access.`}
  on:cancel={() => { confirmOpen = false; toDelete = null; }}
  on:confirm={confirmDelete}
/>

<ConfirmModal
  open={!!toReset && !resetting}
  title="Reset two-step sign-in"
  message={`Turn two-step sign-in off for "${toReset?.full_name ?? 'this user'}"? Use this when they have lost their phone. They sign in with their password and set it up again with a new QR code.`}
  on:cancel={() => (toReset = null)}
  on:confirm={confirmReset}
/>

{#if deleting}
  <div class="fixed bottom-4 right-4 z-[70] rounded-2xl bg-black px-4 py-3 text-sm font-semibold text-white shadow-[0_14px_40px_rgba(57,61,50,0.18)]">Removing user...</div>
{/if}
