<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, scale } from 'svelte/transition';
  import { page } from '$app/stores';
  import { csvRecords, downloadCsv, readCsvFile } from '$lib/csv';
  import { datesProblem, editedWhen, readWhen, showWhen, STATE_LABELS, stateOf, toLocalInput } from '$lib/redirectRules';
  import { ArrowRight, Download, Edit, Plus, Search, Signpost, Trash2, Upload, X } from '@lucide/svelte';
  import { api } from '$lib/api/client';
  import AdminButton from '$lib/components/admin/AdminButton.svelte';
  import AdminEmptyState from '$lib/components/admin/AdminEmptyState.svelte';
  import AdminFormInput from '$lib/components/admin/AdminFormInput.svelte';
  import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
  import AdminSelect from '$lib/components/admin/AdminSelect.svelte';
  import AdminTextArea from '$lib/components/admin/AdminTextArea.svelte';
  import AdminToolbar from '$lib/components/admin/AdminToolbar.svelte';
  import ConfirmModal from '$lib/components/admin/ConfirmModal.svelte';
  import ToastStack from '$lib/components/admin/ToastStack.svelte';
  import ErrorState from '$lib/components/public/ErrorState.svelte';
  import LoadingState from '$lib/components/public/LoadingState.svelte';

  type Redirect = {
    id: string;
    from_path: string;
    to_path: string;
    status_code: number;
    is_active: boolean;
    note?: string | null;
    created_at?: string;
    category?: string | null;
    starts_at?: string | null;
    ends_at?: string | null;
    hits?: number;
    last_hit_at?: string | null;
  };
  type Option = { label: string; value: string };
  type Toast = { id: string; message: string; type: 'error' | 'success' };

  const statusCodeOptions: Option[] = [
    { label: '301 — Permanent', value: '301' },
    { label: '302 — Temporary', value: '302' },
    { label: '307 — Temporary (keep method)', value: '307' },
    { label: '308 — Permanent (keep method)', value: '308' }
  ];

  const emptyForm = () => ({
    from_path: '',
    to_path: '',
    status_code: '301',
    is_active: true,
    note: '',
    category: '',
    starts_at: '',
    ends_at: ''
  });

  let rows: Redirect[] = [];
  let loading = true;
  let saving = false;
  let deleting = false;
  let error = '';
  let search = '';
  let category = 'all';
  let show = 'all';
  let sort = 'newest';
  let limit = 50;

  let modalOpen = false;
  let confirmOpen = false;
  let editing: Redirect | null = null;
  let toDelete: Redirect | null = null;
  let form = emptyForm();
  let toasts: Toast[] = [];

  // Live resolver tester
  let testPath = '';
  let testResult = '';
  let testing = false;

  const showToast = (message: string, type: Toast['type'] = 'success') => {
    const id = crypto.randomUUID();
    toasts = [{ id, message, type }, ...toasts].slice(0, 4);
    setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); }, 3500);
  };
  const dismissToast = (e: CustomEvent<string>) => { toasts = toasts.filter((t) => t.id !== e.detail); };

  const load = async () => {
    loading = true;
    error = '';
    try {
      rows = await allRedirects();
    } catch (err) {
      error = err instanceof Error ? err.message : 'Unable to load redirects.';
    } finally {
      loading = false;
    }
  };

  // Categories, dates and counts need database/migrations/2026-12-11-redirect-extras.sql.
  // Until it has been run the rows come without them and the fields stay hidden.
  $: extras = !rows.length || 'starts_at' in rows[0];
  $: counts = rows.length > 0 && 'hits' in rows[0];
  $: categories = [...new Set(rows.map((r) => r.category).filter((name): name is string => Boolean(name)))].sort((a, b) => a.localeCompare(b));
  $: if (category !== 'all' && category !== '' && !categories.includes(category)) category = 'all';
  $: listed = rows
    .filter((r) => `${r.from_path} ${r.to_path} ${r.note ?? ''} ${r.category ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()))
    .filter((r) => category === 'all' || (r.category ?? '') === category)
    .filter((r) => show === 'all' || stateOf(r) === show)
    .sort((a, b) => sort === 'most' ? (b.hits ?? 0) - (a.hits ?? 0) : sort === 'least' ? (a.hits ?? 0) - (b.hits ?? 0) : sort === 'from' ? a.from_path.localeCompare(b.from_path) : 0);
  $: void [search, category, show, sort], (limit = 50);
  $: categoryOptions = [{ label: 'All categories', value: 'all' }, { label: 'No category', value: '' }, ...categories.map((name) => ({ label: name, value: name }))];
  const showOptions: Option[] = [{ label: 'All', value: 'all' }, ...Object.entries(STATE_LABELS).map(([value, label]) => ({ label, value }))];
  $: sortOptions = [{ label: 'Newest first', value: 'newest' }, { label: 'Address A to Z', value: 'from' }, ...(counts ? [{ label: 'Most used first', value: 'most' }, { label: 'Least used first', value: 'least' }] : [])];
  // A browser remembers a permanent redirect after its end, so one that ends is temporary.
  // Taking the end date away again gives the permanent one back.
  const TEMPORARY: Record<string, string> = { '301': '302', '308': '307' };
  let changedFrom = '';
  const matchCode = (ends: string, code: string) => {
    if (ends && TEMPORARY[code]) { changedFrom = code; form.status_code = TEMPORARY[code]; }
    else if (!ends && changedFrom) { if (code === TEMPORARY[changedFrom]) form.status_code = changedFrom; changedFrom = ''; }
  };
  $: matchCode(form.ends_at, form.status_code);

  const openCreate = () => { editing = null; changedFrom = ''; form = emptyForm(); modalOpen = true; };

  const openEdit = (r: Redirect) => {
    editing = r;
    changedFrom = '';
    form = {
      from_path: r.from_path,
      to_path: r.to_path,
      status_code: String(r.status_code ?? 301),
      is_active: r.is_active !== false,
      note: r.note ?? '',
      category: r.category ?? '',
      starts_at: toLocalInput(r.starts_at),
      ends_at: toLocalInput(r.ends_at)
    };
    modalOpen = true;
  };

  const closeModal = () => { modalOpen = false; editing = null; form = emptyForm(); };

  // A new redirect sends only what was filled in, so a plain one also saves before the SQL has been run.
  const newFields = () => {
    const all = { category: form.category.trim() || null, starts_at: editedWhen(form.starts_at, editing?.starts_at), ends_at: editedWhen(form.ends_at, editing?.ends_at) };
    return editing ? all : Object.fromEntries(Object.entries(all).filter(([, value]) => value));
  };

  const payload = () => ({
    from_path: form.from_path.trim(),
    to_path: form.to_path.trim(),
    status_code: Number(form.status_code),
    is_active: form.is_active,
    note: form.note.trim() || null,
    ...(extras ? newFields() : {})
  });

  const save = async () => {
    const from = form.from_path.trim();
    const to = form.to_path.trim();
    if (!from.startsWith('/')) { showToast('From path must start with "/".', 'error'); return; }
    if (!to) { showToast('To path is required.', 'error'); return; }
    if (from === to) { showToast('From and To cannot be the same path.', 'error'); return; }
    const starts = editedWhen(form.starts_at, editing?.starts_at);
    const ends = editedWhen(form.ends_at, editing?.ends_at);
    if (starts === undefined || ends === undefined) { showToast(`Check the ${starts === undefined ? 'start' : 'end'} date. The year has too many digits.`, 'error'); return; }
    const problem = datesProblem(Number(form.status_code), starts, ends);
    if (problem) { showToast(problem, 'error'); return; }
    saving = true;
    try {
      if (editing) {
        await api.redirects.update(editing.id, payload());
        showToast('Redirect updated successfully.');
      } else {
        await api.redirects.create(payload());
        showToast('Redirect created successfully.');
      }
      closeModal();
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save redirect.', 'error');
    } finally {
      saving = false;
    }
  };

  const toggleActive = async (r: Redirect) => {
    try {
      await api.redirects.update(r.id, { is_active: !r.is_active });
      showToast(r.is_active ? 'Redirect disabled.' : 'Redirect enabled.');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update redirect.', 'error');
    }
  };

  const openDelete = (r: Redirect) => { toDelete = r; confirmOpen = true; };

  const confirmDelete = async () => {
    if (!toDelete) return;
    deleting = true;
    try {
      await api.redirects.remove(toDelete.id);
      showToast('Redirect deleted successfully.');
      confirmOpen = false;
      toDelete = null;
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete redirect.', 'error');
    } finally {
      deleting = false;
    }
  };

  const runTest = async () => {
    const path = testPath.trim();
    if (!path) { testResult = ''; return; }
    testing = true;
    testResult = '';
    try {
      const res = await api.redirects.resolve(path.startsWith('/') ? path : `/${path}`);
      const d = res.data;
      testResult = d.match ? `✓ ${d.status_code} → ${d.to_path}` : '✕ No redirect — this path would 404 (then report to Error logs).';
    } catch (err) {
      testResult = err instanceof Error ? err.message : 'Test failed.';
    } finally {
      testing = false;
    }
  };

  // `loading` starts true, so without this the page sat on "Loading
  // redirects..." until someone happened to press Apply.
  onMount(() => {
    void load();
    // "Add redirect" on a broken link (Admin → SEO → Links) arrives with the old address.
    const from = $page.url.searchParams.get('from');
    if (from?.startsWith('/')) { openCreate(); form.from_path = from; }
  });

  // ── CSV ────────────────────────────────────────────────────────────────────
  let fileInput: HTMLInputElement;
  let importing = '';
  const allRedirects = async (): Promise<Redirect[]> => {
    const all: Redirect[] = [];
    for (let number = 1; number <= 100; number += 1) {
      const { data } = await api.redirects.list({ limit: 100, page: number });
      const items = data.items as unknown as Redirect[];
      all.push(...items);
      if (items.length < 100) break;
    }
    return [...new Map(all.map((row) => [row.id, row])).values()];
  };
  const exportCsv = async () => {
    try {
      const all = await allRedirects();
      downloadCsv('goldfinch-redirects.csv', [['from_path', 'to_path', 'status_code', 'is_active', 'note', ...(extras ? ['category', 'starts_at', 'ends_at'] : []), ...(counts ? ['hits', 'last_used'] : [])], ...all.map((r) => [r.from_path, r.to_path, r.status_code, r.is_active ? 'yes' : 'no', r.note ?? '', ...(extras ? [r.category ?? '', r.starts_at ?? '', r.ends_at ?? ''] : []), ...(counts ? [r.hits ?? 0, r.last_hit_at ?? ''] : [])])]);
    } catch (err) { showToast(err instanceof Error ? err.message : 'Unable to export redirects.', 'error'); }
  };
  const importCsv = async (event: Event) => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const records = csvRecords(await readCsvFile(file));
    if (!records.length || !('from_path' in records[0]) || !('to_path' in records[0])) { showToast('The file needs the columns from_path and to_path.', 'error'); return; }
    let added = 0, updated = 0, same = 0;
    const problems: string[] = [];
    try {
      const existing = new Map((await allRedirects()).map((r) => [r.from_path, r]));
      for (const [index, row] of records.entries()) {
        importing = `${index + 1} of ${records.length}`;
        // A redirect already here keeps whatever the file has no column for.
        const old = existing.get(row.from_path);
        const code = Number(row.status_code || old?.status_code || 301);
        const body: Record<string, unknown> & { from_path: string; to_path: string } = {
          from_path: row.from_path, to_path: row.to_path, status_code: code,
          is_active: row.is_active ? !/^(no|false|0)$/i.test(row.is_active) : old?.is_active ?? true,
          note: 'note' in row ? row.note || null : old?.note ?? null
        };
        if (!body.from_path.startsWith('/') || !body.to_path || body.from_path === body.to_path || ![301, 302, 307, 308].includes(code)) { problems.push(`Row ${index + 2} is not a valid redirect.`); continue; }
        if (!extras && (row.category || row.starts_at || row.ends_at)) { problems.push(`Row ${index + 2}: categories and dates need the database update first.`); continue; }
        if (extras && 'category' in row) body.category = row.category || null;
        for (const field of ['starts_at', 'ends_at'] as const) if (extras && field in row) body[field] = readWhen(row[field]);
        if (('starts_at' in body && body.starts_at === undefined) || ('ends_at' in body && body.ends_at === undefined)) { problems.push(`Row ${index + 2}: write dates as 2026-12-31 or 2026-12-31 18:00.`); continue; }
        const wrong = datesProblem(code, ('starts_at' in body ? body.starts_at : old?.starts_at ?? null) as string | null, ('ends_at' in body ? body.ends_at : old?.ends_at ?? null) as string | null);
        if (wrong) { problems.push(`Row ${index + 2}: ${wrong}`); continue; }
        const sameDay = (a: unknown, b: unknown) => (a ? Date.parse(String(a)) : 0) === (b ? Date.parse(String(b)) : 0);
        if (old && old.to_path === body.to_path && old.status_code === code && old.is_active === body.is_active && (old.note ?? null) === body.note
          && (!('category' in body) || (old.category ?? null) === body.category) && (!('starts_at' in body) || sameDay(old.starts_at, body.starts_at)) && (!('ends_at' in body) || sameDay(old.ends_at, body.ends_at))) { same += 1; continue; }
        try { if (old) { await api.redirects.update(old.id, body); updated += 1; } else { await api.redirects.create(body); added += 1; } }
        catch (err) { problems.push(`Row ${index + 2}: ${err instanceof Error ? err.message : 'not saved'}`); }
      }
      showToast(`${added} added, ${updated} changed, ${same} already there${problems.length ? `, ${problems.length} not saved. ${problems[0]}` : '.'}`, problems.length ? 'error' : 'success');
      await load();
    } catch (err) { showToast(err instanceof Error ? err.message : 'Unable to import redirects.', 'error'); }
    finally { importing = ''; }
  };
</script>

<ToastStack {toasts} on:dismiss={dismissToast} />

<div class="mx-auto grid w-full max-w-[1200px] gap-6">
  <AdminPageHeader
    eyebrow="SEO"
    title="Redirects"
    description="Map old or changed URLs to new ones. When a page would 404, the server checks here first and issues a real 301/302 — preserving SEO link equity."
    actionLabel="New Redirect"
    actionIcon={Plus}
    on:action={openCreate}
  />

  <AdminToolbar className="grid gap-3">
    <label class="grid gap-2 text-sm font-medium text-ink">
      <span>Search</span>
      <span class="flex h-11 items-center gap-2 rounded-2xl border border-ink/10 bg-surface px-3 shadow-sm transition focus-within:border-forest/45 focus-within:ring-2 focus-within:ring-forest/10">
        <Search size={16} class="text-ink/45" />
        <input class="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink/35" bind:value={search} placeholder="Address, note or category" />
      </span>
    </label>
    <div class="grid grid-cols-2 gap-3 md:flex md:flex-wrap md:items-end">
      {#if extras && categories.length}<div class="md:w-[190px]"><AdminSelect label="Category" name="category_filter" bind:value={category} options={categoryOptions} /></div>{/if}
      <div class="md:w-[160px]"><AdminSelect label="Status" name="state_filter" bind:value={show} options={showOptions} /></div>
      <div class="md:w-[180px]" class:col-span-2={extras && categories.length > 0}><AdminSelect label="Sort by" name="sort" bind:value={sort} options={sortOptions} /></div>
      <div class="col-span-2 flex flex-wrap gap-2 md:ml-auto">
        <AdminButton variant="secondary" on:click={exportCsv}><Download size={15} />Export CSV</AdminButton>
        <AdminButton variant="secondary" disabled={Boolean(importing)} on:click={() => fileInput.click()}><Upload size={15} />{importing ? `Importing ${importing}` : 'Import CSV'}</AdminButton>
        <input bind:this={fileInput} class="hidden" type="file" accept=".csv,text/csv" aria-label="CSV file with redirects" on:change={importCsv} />
      </div>
    </div>
  </AdminToolbar>

  <!-- Live resolver tester -->
  <div class="rounded-[10px] border border-ink/10 bg-sand/25 p-4">
    <p class="text-sm font-semibold text-ink">Test a path</p>
    <p class="mt-0.5 text-xs text-ink/55">Check what the live resolver returns for any path — exactly what the server does on a 404.</p>
    <div class="mt-3 flex flex-wrap items-center gap-3">
      <span class="flex h-11 min-w-[240px] flex-1 items-center gap-2 rounded-2xl border border-ink/10 bg-surface px-3 shadow-sm">
        <input class="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink/35" bind:value={testPath} placeholder="/old-page" on:keydown={(e) => e.key === 'Enter' && runTest()} />
      </span>
      <AdminButton variant="secondary" type="button" disabled={testing} on:click={runTest}>{testing ? 'Testing...' : 'Test'}</AdminButton>
      {#if testResult}
        <span class="text-sm font-semibold {testResult.startsWith('✓') ? 'text-forest' : 'text-ink/60'}">{testResult}</span>
      {/if}
    </div>
  </div>

  {#if loading}
    <LoadingState message="Loading redirects..." />
  {:else if error}
    <ErrorState message={error} />
  {:else if rows.length === 0}
    <AdminEmptyState
      title="No redirects yet"
      message="Add a redirect to send an old URL to its new home and keep your search rankings."
      actionLabel="New Redirect"
      icon={Signpost}
      on:action={openCreate}
    />
  {:else}
    <div class="overflow-x-auto rounded-[10px] border border-ink/10 bg-surface shadow-[0_14px_44px_rgba(57,61,50,0.06)]">
      <table class="w-full min-w-[720px] text-left text-sm">
        <thead class="border-b border-ink/10 bg-sand/40 text-xs font-semibold uppercase tracking-wide text-ink/55">
          <tr>
            <th class="px-4 py-3">From</th>
            <th class="px-4 py-3">To</th>
            <th class="px-4 py-3">Code</th>
            {#if counts}<th class="px-4 py-3 text-right">Used</th>{/if}
            <th class="px-4 py-3">Status</th>
            <th class="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {#each listed.slice(0, limit) as r (r.id)}
            {@const state = stateOf(r)}
            <tr class="border-b border-ink/[0.06] last:border-0">
              <td class="px-4 py-3">
                <span class="font-mono text-[13px] font-semibold text-ink">{r.from_path}</span>
                {#if r.category || r.note}<p class="mt-0.5 max-w-[260px] truncate text-xs text-ink/55">{[r.category, r.note].filter(Boolean).join(' · ')}</p>{/if}
              </td>
              <td class="px-4 py-3">
                <span class="inline-flex items-center gap-1.5 font-mono text-[13px] text-forest"><ArrowRight size={12} />{r.to_path}</span>
              </td>
              <td class="px-4 py-3"><span class="rounded-md bg-sand/70 px-2 py-0.5 text-xs font-bold text-ink/70">{r.status_code}</span></td>
              {#if counts}<td class="px-4 py-3 text-right tabular-nums text-ink/80">{(r.hits ?? 0).toLocaleString('en')}{#if r.last_hit_at}<p class="mt-0.5 whitespace-nowrap text-xs text-ink/55">{showWhen(r.last_hit_at)}</p>{/if}</td>{/if}
              <td class="px-4 py-3">
                <button type="button" class="inline-flex items-center gap-1.5" on:click={() => toggleActive(r)} title={r.is_active ? 'Switch off' : 'Switch on'}>
                  <span class={`h-2 w-2 rounded-full ${state === 'active' ? 'bg-emerald-600' : state === 'scheduled' ? 'bg-goldfinch-gold' : 'bg-slate-300'}`}></span>
                  <span class={`text-xs font-semibold ${state === 'active' ? 'text-ink' : 'text-ink/60'}`}>{STATE_LABELS[state]}</span>
                </button>
                {#if state === 'scheduled'}<p class="mt-0.5 whitespace-nowrap text-xs text-ink/55">from {showWhen(r.starts_at)}</p>{:else if state !== 'inactive' && r.ends_at}<p class="mt-0.5 whitespace-nowrap text-xs text-ink/55">{state === 'ended' ? 'on' : 'until'} {showWhen(r.ends_at)}</p>{/if}
              </td>
              <td class="px-4 py-3">
                <div class="flex items-center justify-end gap-2">
                  <button class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink/10 bg-surface px-3 text-xs font-semibold text-ink shadow-sm transition hover:border-goldfinch-gold/35 hover:bg-sand/70" type="button" on:click={() => openEdit(r)}>
                    <Edit size={13} />Edit
                  </button>
                  <button class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-red-200 bg-surface px-3 text-xs font-semibold text-red-700 shadow-sm transition hover:bg-red-50" type="button" on:click={() => openDelete(r)}>
                    <Trash2 size={13} />Delete
                  </button>
                </div>
              </td>
            </tr>
          {:else}
            <tr><td colspan="6" class="px-4 py-12 text-center text-sm text-ink/55">No redirect matches these filters.</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if listed.length > limit}<div class="justify-self-center"><AdminButton variant="secondary" on:click={() => (limit += 50)}>Show more ({listed.length - limit})</AdminButton></div>{/if}
  {/if}
</div>

{#if modalOpen}
  <div class="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4 backdrop-blur-sm" transition:fade={{ duration: 140 }}>
    <form
      class="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[10px] border border-ink/10 bg-surface p-6 shadow-[0_24px_80px_rgba(57,61,50,0.18)]"
      transition:scale={{ duration: 160, start: 0.98 }}
      on:submit|preventDefault={save}
    >
      <div class="flex items-start justify-between gap-4">
        <div>
          <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-forest/70">{editing ? 'Edit redirect' : 'New redirect'}</p>
          <h2 class="mt-1 text-2xl font-bold text-ink">{editing ? 'Update redirect' : 'Add redirect'}</h2>
        </div>
        <button class="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-ink/10 bg-surface text-ink shadow-sm transition hover:bg-sand" type="button" aria-label="Close" on:click={closeModal}>
          <X size={18} />
        </button>
      </div>

      <div class="mt-6 grid gap-4">
        <AdminFormInput label="From path" name="from_path" bind:value={form.from_path} placeholder="/old-safari-guide" required />
        <AdminFormInput label="To path" name="to_path" bind:value={form.to_path} placeholder="/destinations or https://..." required />
        <div class="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <AdminSelect label="Status code" name="status_code" bind:value={form.status_code} options={statusCodeOptions} />
          <label class="flex h-11 cursor-pointer items-center gap-3 rounded-2xl border border-ink/10 bg-surface px-4 transition hover:bg-sand/30">
            <input class="h-4 w-4 accent-forest" type="checkbox" bind:checked={form.is_active} />
            <span class="text-sm font-semibold text-ink">Active</span>
          </label>
        </div>
        {#if extras}
          <div class="grid gap-4 sm:grid-cols-2">
            <AdminFormInput label="Starts (optional)" name="starts_at" type="datetime-local" max="9999-12-31T23:59" bind:value={form.starts_at} />
            <AdminFormInput label="Ends (optional)" name="ends_at" type="datetime-local" max="9999-12-31T23:59" bind:value={form.ends_at} />
          </div>
          {#if form.ends_at}<p class="-mt-2 text-xs leading-5 text-ink/60">A redirect that ends is always temporary. Browsers remember a permanent one and would keep using it.</p>{/if}
          <label class="grid min-w-0 gap-1.5">
            <span class="text-[13px] font-semibold text-ink/65">Category (optional)</span>
            <input class="h-11 w-full min-w-0 rounded-md border border-ink/15 bg-black/[0.02] px-3.5 text-sm text-ink outline-none transition placeholder:text-ink/35 hover:border-ink/25 focus:border-forest focus:bg-surface focus:ring-2 focus:ring-forest/20" name="category" list="redirect-categories" maxlength="60" bind:value={form.category} placeholder="e.g. Old site" />
            <datalist id="redirect-categories">{#each categories as name}<option value={name}></option>{/each}</datalist>
          </label>
        {/if}
        <AdminTextArea label="Note (optional)" name="note" bind:value={form.note} rows={2} placeholder="Why this redirect exists (internal only)" />
      </div>

      <div class="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <AdminButton variant="secondary" type="button" on:click={closeModal}>Cancel</AdminButton>
        <AdminButton type="submit" disabled={saving}>
          {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Redirect'}
        </AdminButton>
      </div>
    </form>
  </div>
{/if}

<ConfirmModal
  open={confirmOpen}
  title="Delete redirect"
  message={`Delete the redirect from "${toDelete?.from_path ?? 'this path'}"? This is permanent.`}
  on:cancel={() => { confirmOpen = false; toDelete = null; }}
  on:confirm={confirmDelete}
/>

{#if deleting}
  <div class="fixed bottom-4 right-4 z-[70] rounded-2xl bg-black px-4 py-3 text-sm font-semibold text-white shadow-[0_14px_40px_rgba(57,61,50,0.18)]">
    Deleting redirect...
  </div>
{/if}
