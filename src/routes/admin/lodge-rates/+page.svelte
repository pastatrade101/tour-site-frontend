<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { beforeNavigate, replaceState } from '$app/navigation';
  import { page } from '$app/state';
  import { Plus, Trash2 } from '@lucide/svelte';
  import { api } from '$lib/api/client';
  import AdminButton from '$lib/components/admin/AdminButton.svelte';
  import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
  import ErrorState from '$lib/components/public/ErrorState.svelte';
  import LoadingState from '$lib/components/public/LoadingState.svelte';
  import {
    MEAL_LABEL,
    MEAL_PLANS,
    OCCUPANCIES,
    OCCUPANCY_LABEL,
    RATE_CURRENCIES,
    cellKey,
    formatMoney,
    fromDetail,
    isDay,
    nextDay,
    seasonGaps,
    sheetProblems,
    stayQuote,
    toBody,
    type ChildRate,
    type LodgeRateSummary,
    type LodgeRatesDetail,
    type MealPlan,
    type RateSheet,
    type StayRoom
  } from '$lib/lodge-rates';

  /*
   * CMS → Hotel Rates. One lodge or camp at a time: its dated seasons, named
   * room types, total nightly room prices by adults in the room and meal plan,
   * and fixed child charges. The side panel prices a stay night by night with
   * the rates on the page before anyone quotes with them. Internal costs only:
   * no public page reads them.
   */

  const emptySheet = (): RateSheet => ({ currency: 'USD', source_reference: '', notes: '', room_types: [], seasons: [], prices: {}, child_rates: [] });

  let lodges = $state<LodgeRateSummary[]>([]);
  let lodgeId = $state('');
  let search = $state('');
  let loadingList = $state(true);
  let loadingLodge = $state(false);
  let listError = $state('');
  let lodgeError = $state('');
  let saving = $state(false);
  let canEdit = $state(false);
  let notice = $state('');
  let saveError = $state('');

  let lodgeName = $state('');
  let lodgeSlug = $state('');
  let updatedAt = $state<string | null>(null);
  let lodgeRooms = $state<string[]>([]);
  let sheet = $state<RateSheet>(emptySheet());
  let roomKey = $state('');
  let seasonKey = $state('');
  let snapshot = $state('');
  let counter = 0;

  // The test panel: never saved.
  const today = new Date().toISOString().slice(0, 10);
  let checkIn = $state(today);
  let checkOut = $state(nextDay(nextDay(today)));
  let meal = $state<MealPlan>('FB');
  // One age per child, chosen from a list; '' until picked.
  type TryRoom = Omit<StayRoom, 'children'> & { ages: string[] };
  let stayRooms = $state<TryRoom[]>([{ room: '', adults: 2, ages: [] }]);
  const CHILD_COUNTS = [0, 1, 2, 3, 4];
  const CHILD_AGES = Array.from({ length: 18 }, (_, n) => n);
  const setChildCount = (r: TryRoom, n: number) => {
    r.ages = Array.from({ length: n }, (_, k) => r.ages[k] ?? '');
  };

  const fingerprint = () => {
    const body = toBody(sheet);
    const sortKey = (r: (typeof body.rates)[number]) => `${r.season}|${r.room}|${r.occupancy}|${r.meal_plan}`;
    return JSON.stringify({ ...body, rates: [...body.rates].sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : 1)) });
  };
  // Read-only for staff who may see the rates but not change them, and while a save is under way.
  const locked = $derived(!canEdit || saving);
  const dirty = $derived(canEdit && Boolean(lodgeId) && snapshot !== '' && fingerprint() !== snapshot);
  const problems = $derived(sheetProblems(sheet));
  const gaps = $derived(seasonGaps(sheet.seasons));
  const dated = $derived(sheet.seasons.filter((s) => isDay(s.valid_from) && isDay(s.valid_to)).sort((a, b) => (a.valid_from < b.valid_from ? -1 : 1)));
  const lastNight = $derived(dated.reduce((m, s) => (s.valid_to > m ? s.valid_to : m), ''));
  const roomName = $derived(sheet.room_types.find((r) => r.key === roomKey)?.name.trim() || 'this room type');
  const seasonName = $derived(sheet.seasons.find((s) => s.key === seasonKey)?.name.trim() || 'this season');
  const children = $derived(sheet.child_rates.filter((c) => c.season === seasonKey && c.room === roomKey));
  const suggestions = $derived(lodgeRooms.filter((n) => !sheet.room_types.some((r) => r.name.trim().toLowerCase() === n.trim().toLowerCase())));
  const shown = $derived(
    search.trim()
      ? lodges.filter((l) => l.id === lodgeId || `${l.name} ${l.destination ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()))
      : lodges
  );
  const quote = $derived.by(() => {
    const missing = stayRooms.findIndex((r) => r.ages.includes(''));
    if (missing >= 0) return { ok: false as const, message: `Room ${missing + 1}: choose each child's age.` };
    const rooms = stayRooms.map(({ ages, ...r }) => ({ ...r, children: ages.join(', ') }));
    return stayQuote(sheet, { check_in: checkIn, check_out: checkOut, meal_plan: meal, rooms });
  });

  const day = (iso: string) =>
    iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  const blank = (v: unknown) => v === '' || v === null || v === undefined;
  /** Under each price: what it comes to per adult, or that 0 means free. */
  const perAdult = (v: unknown, occupancy: number) => {
    if (blank(v) || !Number.isFinite(Number(v)) || Number(v) < 0) return '';
    if (Number(v) === 0) return 'Free';
    if (occupancy < 2) return '';
    return `${formatMoney('', Math.round((Number(v) * 100) / occupancy)).trim()} per adult`;
  };
  const optionLabel = (l: LodgeRateSummary) => {
    const bits = [l.name];
    if (l.destination) bits.push(l.destination);
    if (l.season_count) bits.push(`${l.season_count} ${l.season_count === 1 ? 'season' : 'seasons'}${l.rates_until ? ` to ${day(l.rates_until)}` : ''}`);
    return bits.join(' · ');
  };

  const loadList = async () => {
    loadingList = true;
    listError = '';
    try {
      lodges = (await api.lodgeRates.list()).data;
      // ?lodge=<id> (from Lodges & Camps) opens that lodge.
      // Read from the address bar: after Back, page.url still holds the lodge the page was first opened with.
      const asked = new URL(location.href).searchParams.get('lodge');
      const withRates = lodges.find((l) => l.season_count > 0);
      const first = lodges.find((l) => l.id === asked) ?? withRates ?? lodges[0];
      if (!lodgeId && first) await openLodge(first.id);
    } catch (e) {
      listError = e instanceof Error ? e.message : 'Unable to load lodges.';
    } finally {
      loadingList = false;
    }
  };

  const openLodge = async (id: string) => {
    if (dirty && !confirm('Leave this lodge without saving your changes?')) return;
    lodgeId = id;
    const url = new URL(page.url);
    url.searchParams.set('lodge', id);
    replaceState(url, {});
    loadingLodge = true;
    lodgeError = '';
    notice = '';
    saveError = '';
    try {
      apply((await api.lodgeRates.get(id)).data);
    } catch (e) {
      lodgeError = e instanceof Error ? e.message : 'Unable to load this lodge.';
    } finally {
      loadingLodge = false;
    }
  };

  /**
   * Load a rate sheet, keeping the selected room type and season across a save.
   * A save gives new rows their database ids. Room types come back in the order
   * they were sent, so they match by position. Seasons come back in date order,
   * so they match by first night, which no two seasons of a lodge share.
   */
  const apply = (d: LodgeRatesDetail) => {
    const oldRooms = sheet.room_types.map((r) => r.key);
    const season = sheet.seasons.find((s) => s.key === seasonKey);
    const sameLodge = d.lodge.id === lodgeId && lodgeName === d.lodge.name;
    lodgeName = d.lodge.name;
    lodgeSlug = d.lodge.slug;
    updatedAt = d.updated_at;
    lodgeRooms = d.lodge_rooms;
    canEdit = d.can_edit;
    sheet = fromDetail(d);
    const keys = new Set(sheet.room_types.map((r) => r.key));
    const sameRoom = (key: string) => (keys.has(key) ? key : ((sameLodge ? sheet.room_types[oldRooms.indexOf(key)]?.key : undefined) ?? sheet.room_types[0]?.key ?? ''));
    roomKey = sameRoom(roomKey);
    seasonKey =
      (sameLodge && season ? (sheet.seasons.find((s) => s.key === season.key) ?? sheet.seasons.find((s) => s.valid_from === season.valid_from)) : undefined)?.key ??
      sheet.seasons[0]?.key ??
      '';
    stayRooms = stayRooms.map((r) => ({ ...r, room: sameRoom(r.room) }));
    if (!sameLodge && sheet.seasons.length) {
      const current = sheet.seasons.find((s) => s.valid_from <= today && today <= s.valid_to) ?? dated[0];
      if (current && !(current.valid_from <= checkIn && checkIn <= current.valid_to)) {
        checkIn = current.valid_from;
        checkOut = nextDay(nextDay(current.valid_from));
      }
    }
    snapshot = fingerprint();
  };

  /** The list goes back to the open lodge when leaving it was refused. */
  const chooseLodge = async (select: HTMLSelectElement) => {
    await openLodge(select.value);
    select.value = lodgeId;
  };

  const newKey = () => `new-${(counter += 1)}`;

  /** Put the cursor in the row just added. */
  const focusLast = async (first: string, last: string) => {
    await tick();
    const fields = document.querySelectorAll<HTMLInputElement>(`input[aria-label^="${first}"][aria-label$="${last}"]`);
    fields[fields.length - 1]?.focus();
  };

  const addRoomType = (name = '') => {
    const key = newKey();
    sheet.room_types.push({ key, name });
    roomKey = key;
    if (!stayRooms.some((r) => r.room)) stayRooms = stayRooms.map((r) => ({ ...r, room: key }));
    if (!name) void focusLast('Room type', ' name');
  };
  const hasPrices = (field: 'room' | 'season', key: string) =>
    Object.entries(sheet.prices).some(([k, v]) => !blank(v) && k.split('|')[field === 'season' ? 0 : 1] === key) ||
    sheet.child_rates.some((c) => c[field] === key);
  const dropPrices = (field: 'room' | 'season', key: string) => {
    const prices: RateSheet['prices'] = {};
    for (const [k, v] of Object.entries(sheet.prices)) if (k.split('|')[field === 'season' ? 0 : 1] !== key) prices[k] = v;
    sheet.prices = prices;
    sheet.child_rates = sheet.child_rates.filter((c) => c[field] !== key);
  };
  const removeRoomType = (key: string) => {
    const name = sheet.room_types.find((r) => r.key === key)?.name.trim() || 'this room type';
    if (hasPrices('room', key) && !confirm(`Remove ${name} and all its prices?`)) return;
    dropPrices('room', key);
    sheet.room_types = sheet.room_types.filter((r) => r.key !== key);
    if (roomKey === key) roomKey = sheet.room_types[0]?.key ?? '';
    stayRooms = stayRooms.map((r) => (r.room === key ? { ...r, room: sheet.room_types[0]?.key ?? '' } : r));
  };

  /** A new season starts the night after the latest one ends; staff enter its last night. */
  const addSeason = () => {
    const key = newKey();
    sheet.seasons.push({ key, name: '', valid_from: lastNight ? nextDay(lastNight) : '', valid_to: '' });
    seasonKey = key;
    void focusLast('Season', ' name');
  };
  const removeSeason = (key: string) => {
    const name = sheet.seasons.find((s) => s.key === key)?.name.trim() || 'this season';
    if (hasPrices('season', key) && !confirm(`Remove ${name} and all its prices?`)) return;
    dropPrices('season', key);
    sheet.seasons = sheet.seasons.filter((s) => s.key !== key);
    if (seasonKey === key) seasonKey = sheet.seasons[0]?.key ?? '';
  };

  const priceOf = (occupancy: number, m: MealPlan) => sheet.prices[cellKey(seasonKey, roomKey, occupancy, m)] ?? '';
  const setPrice = (occupancy: number, m: MealPlan, value: string) => {
    sheet.prices[cellKey(seasonKey, roomKey, occupancy, m)] = value;
  };

  /** Copy this room type's prices and child rates from another season into the one shown. */
  const copyFrom = (from: string) => {
    if (!from || from === seasonKey) return;
    const source = sheet.seasons.find((s) => s.key === from)?.name.trim() || 'that season';
    const filled = OCCUPANCIES.some((o) => MEAL_PLANS.some((m) => !blank(priceOf(o, m)))) || children.length > 0;
    if (filled && !confirm(`Replace the ${roomName} prices in ${seasonName} with those from ${source}?`)) return;
    for (const o of OCCUPANCIES) for (const m of MEAL_PLANS) setPrice(o, m, String(sheet.prices[cellKey(from, roomKey, o, m)] ?? ''));
    sheet.child_rates = [
      ...sheet.child_rates.filter((c) => !(c.season === seasonKey && c.room === roomKey)),
      ...sheet.child_rates.filter((c) => c.season === from && c.room === roomKey).map((c) => ({ ...c, season: seasonKey }))
    ];
  };

  const addChildRate = () => {
    const rate: ChildRate = { season: seasonKey, room: roomKey, min_age: '', max_age: '', adults_sharing: 2, meal_plan: meal, amount: '' };
    sheet.child_rates.push(rate);
    void focusLast('Child rate', ' age from');
  };

  const save = async () => {
    if (problems.length || saving) return;
    saving = true;
    notice = '';
    saveError = '';
    try {
      const res = await api.lodgeRates.save(lodgeId, { ...toBody(sheet), loaded_at: updatedAt });
      apply(res.data);
      lodges = lodges.map((l) =>
        l.id === lodgeId
          ? { ...l, season_count: sheet.seasons.length, room_type_count: sheet.room_types.length, rates_until: lastNight || null, updated_at: res.data.updated_at }
          : l
      );
      notice = 'Saved.';
    } catch (e) {
      saveError = e instanceof Error ? e.message : 'Unable to save.';
    } finally {
      saving = false;
    }
  };

  // Closing or reloading the tab: cancel() raises the browser's own prompt
  // (a confirm() there is blocked). Moving within the CMS: ask in words.
  beforeNavigate(({ type, cancel }) => {
    if (!dirty) return;
    if (type === 'leave') cancel();
    else if (
      // Signing out (or the idle timeout) ends the session before this page is asked.
      !confirm(
        localStorage.getItem('admin_token')
          ? 'Leave this page without saving your changes?'
          : 'You have been signed out. Leave and lose your changes? To keep them, choose Cancel, sign in again in another tab, then save here.'
      )
    )
      cancel();
  });

  onMount(loadList);

  const field = 'h-10 w-full min-w-0 rounded-md border border-ink/15 bg-surface px-3 text-sm text-ink outline-none transition placeholder:text-ink/35 focus:border-forest focus:ring-2 focus:ring-forest/15 disabled:bg-black/[0.02] disabled:text-ink/65';
  const labelText = 'text-[13px] text-ink/60';
  const card = 'min-w-0 rounded-[10px] border border-ink/10 bg-surface p-5 shadow-card sm:p-6';
  const hint = 'mt-1 text-[13px] leading-5 text-ink/55';
  const linkButton = 'inline-flex items-center gap-1.5 text-sm text-forest hover:underline';
  const removeButton = 'grid h-10 w-9 shrink-0 place-items-center rounded-md text-ink/45 transition hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-500/10';
  // Four-digit years only: the browser otherwise takes six.
  const years = { min: '2000-01-01', max: '2099-12-31' };
</script>

<svelte:head><title>Hotel rates</title></svelte:head>

<div class="mx-auto grid w-full max-w-[1400px] gap-5">
  <AdminPageHeader
    eyebrow="Tour management"
    title="Hotel & camp rates"
    description="What each property charges us per room, per night. Internal costs, never shown on the website."
  />

  {#if loadingList}
    <LoadingState message="Loading lodges…" />
  {:else if listError}
    <ErrorState message={listError} />
  {:else if !lodges.length}
    <p class="{card} text-sm text-ink/60">Add lodges and camps first, then enter their rates here.</p>
  {:else}
    <div class="{card} grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <label class="grid gap-1.5">
        <span class={labelText}>Find</span>
        <input class={field} type="search" bind:value={search} placeholder="Name or destination" />
      </label>
      <label class="grid gap-1.5">
        <span class={labelText}>Lodge or camp</span>
        <select class={field} value={lodgeId} onchange={(e) => chooseLodge(e.currentTarget)} disabled={loadingLodge || saving}>
          {#each shown as l (l.id)}<option value={l.id}>{optionLabel(l)}</option>{/each}
        </select>
      </label>
    </div>

    {#if loadingLodge}
      <LoadingState message="Loading rates…" />
    {:else if lodgeError}
      <ErrorState message={lodgeError} />
    {:else}
      <div class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div class="grid min-w-0 gap-5">
          <section class={card} aria-labelledby="sheet">
            <div class="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
              <h2 id="sheet" class="text-lg text-heading">{lodgeName}</h2>
              <a href={`/admin/lodges?edit=${lodgeSlug}`} class="text-[13px] text-forest underline decoration-ink/25 underline-offset-4 hover:decoration-current">Edit lodge page</a>
            </div>
            <p class={hint}>
              {#if lastNight && lastNight < today}<span class="text-clay">Rates ended {day(lastNight)}.</span>{:else if lastNight}Rates to {day(lastNight)}.{:else}No rates yet.{/if}
              {#if updatedAt}Last saved {new Date(updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}.{/if}
              {#if !canEdit}You can look at these rates but not change them.{/if}
            </p>
            <fieldset disabled={locked} class="mt-5 grid min-w-0 gap-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
              <label class="grid gap-1.5">
                <span class={labelText}>Currency</span>
                <select class={field} bind:value={sheet.currency}>
                  {#if !RATE_CURRENCIES.some((c) => c === sheet.currency)}<option value={sheet.currency}>{sheet.currency}</option>{/if}
                  {#each RATE_CURRENCIES as c (c)}<option value={c}>{c}</option>{/each}
                </select>
              </label>
              <label class="grid gap-1.5">
                <span class={labelText}>Contract or rate sheet</span>
                <input class={field} bind:value={sheet.source_reference} maxlength="500" placeholder="e.g. 2027 STO contract, net rates" />
              </label>
              <label class="grid gap-1.5 sm:col-span-2">
                <span class={labelText}>Notes for the team</span>
                <textarea class="{field} h-auto min-h-[68px] py-2.5" rows="2" bind:value={sheet.notes} maxlength="2000" placeholder="Park fees included or not, minimum stays, payment terms"></textarea>
              </label>
            </fieldset>
          </section>

          <div class="grid gap-5 2xl:grid-cols-[2fr_3fr]">
            <section class={card} aria-labelledby="room-types">
              <h2 id="room-types" class="text-base text-heading">Room types</h2>
              <p class={hint}>By the names on the contract.</p>
              <fieldset disabled={locked} class="min-w-0">
                {#if sheet.room_types.length}
                  <ul class="mt-4 grid gap-2">
                    {#each sheet.room_types as r, i (r.key)}
                      <li class="flex items-center gap-1.5">
                        <input class={field} bind:value={r.name} maxlength="120" placeholder="e.g. Luxury Tent" aria-label="Room type {i + 1} name" />
                        {#if canEdit}<button type="button" class={removeButton} aria-label="Remove {r.name || `room type ${i + 1}`}" onclick={() => removeRoomType(r.key)}><Trash2 size={16} /></button>{/if}
                      </li>
                    {/each}
                  </ul>
                {/if}
                {#if canEdit}
                  <button type="button" class="{linkButton} mt-4" onclick={() => addRoomType()}><Plus size={15} />Add room type</button>
                  {#if suggestions.length}
                    <p class="mt-3 text-[13px] leading-6 text-ink/55">
                      From the lodge page:
                      {#each suggestions as name, i (name)}{#if i > 0}, {/if}<button type="button" class="text-forest underline decoration-ink/25 underline-offset-4 hover:decoration-current" onclick={() => addRoomType(name)}>{name}</button>{/each}
                    </p>
                  {/if}
                {/if}
              </fieldset>
            </section>

            <section class={card} aria-labelledby="seasons">
              <h2 id="seasons" class="text-base text-heading">Seasons</h2>
              <p class={hint}>First and last night, both included. No overlaps.</p>
              <fieldset disabled={locked} class="min-w-0">
                {#if sheet.seasons.length}
                  <ul class="seasons mt-4 grid gap-3">
                    {#each sheet.seasons as s, i (s.key)}
                      <li class="season border-b border-ink/10 pb-3 last:border-0 last:pb-0">
                        <div class="season-name">
                          <label class="grid min-w-0 flex-1 gap-1.5">
                            <span class="season-label {labelText}">Season name</span>
                            <input class={field} bind:value={s.name} maxlength="120" placeholder="e.g. High" aria-label="Season {i + 1} name" />
                          </label>
                          {#if canEdit}<button type="button" class="season-remove {removeButton}" aria-label="Remove {s.name || `season ${i + 1}`}" onclick={() => removeSeason(s.key)}><Trash2 size={16} /></button>{/if}
                        </div>
                        <label class="grid min-w-0 gap-1.5">
                          <span class="season-label {labelText}">First night</span>
                          <input class={field} type="date" {...years} bind:value={s.valid_from} aria-label="Season {i + 1} first night" />
                        </label>
                        <label class="grid min-w-0 gap-1.5">
                          <span class="season-label {labelText}">Last night</span>
                          <input class={field} type="date" {...years} bind:value={s.valid_to} aria-label="Season {i + 1} last night" />
                        </label>
                      </li>
                    {/each}
                  </ul>
                {/if}
                {#if canEdit}<button type="button" class="{linkButton} mt-4" onclick={addSeason}><Plus size={15} />Add season</button>{/if}
              </fieldset>
              {#if gaps.length}
                <p class="mt-3 text-[13px] leading-5 text-clay">No season covers {gaps.map((g) => (g.from === g.to ? day(g.from) : `${day(g.from)} – ${day(g.to)}`)).join(', ')}.</p>
              {/if}
            </section>
          </div>

          <section class={card} aria-labelledby="prices">
            <div class="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="prices" class="text-base text-heading">Room prices per night <span class="text-ink/50">· {sheet.currency}</span></h2>
                <p class="{hint} max-w-[56ch]">The whole room, not per person: a double at 150 per adult is 300. Enter 0 if free, leave blank if not sold.</p>
              </div>
              {#if sheet.room_types.length && sheet.seasons.length}
                <div class="grid w-full gap-3 sm:w-auto sm:grid-cols-2">
                  <label class="grid gap-1.5 sm:w-48">
                    <span class={labelText}>Season</span>
                    <select class={field} bind:value={seasonKey}>
                      {#each sheet.seasons as s, i (s.key)}<option value={s.key}>{s.name.trim() || `Season ${i + 1}`}{isDay(s.valid_from) ? ` · ${day(s.valid_from)}` : ''}</option>{/each}
                    </select>
                  </label>
                  {#if canEdit && sheet.seasons.length > 1}
                    <label class="grid gap-1.5 sm:w-44">
                      <span class={labelText}>Copy from</span>
                      <select class={field} value="" disabled={locked} onchange={(e) => { copyFrom(e.currentTarget.value); e.currentTarget.value = ''; }}>
                        <option value="">Another season…</option>
                        {#each sheet.seasons as s, i (s.key)}{#if s.key !== seasonKey}<option value={s.key}>{s.name.trim() || `Season ${i + 1}`}</option>{/if}{/each}
                      </select>
                    </label>
                  {/if}
                </div>
              {/if}
            </div>

            {#if !sheet.room_types.length || !sheet.seasons.length}
              <p class="mt-5 rounded-md border border-dashed border-ink/15 px-4 py-7 text-center text-sm text-ink/55">
                Add {!sheet.room_types.length ? 'a room type' : ''}{!sheet.room_types.length && !sheet.seasons.length ? ' and ' : ''}{!sheet.seasons.length ? 'a season' : ''} to enter prices.
              </p>
            {:else}
              <div class="mt-5 flex flex-wrap gap-x-6 gap-y-1 border-b border-ink/10" role="group" aria-label="Room type">
                {#each sheet.room_types as r, i (r.key)}
                  <button
                    type="button"
                    aria-pressed={roomKey === r.key}
                    class="-mb-px border-b-2 py-2.5 text-sm transition {roomKey === r.key ? 'border-goldfinch-gold text-heading' : 'border-transparent text-ink/55 hover:text-ink'}"
                    onclick={() => (roomKey = r.key)}
                  >{r.name.trim() || `Room type ${i + 1}`}</button>
                {/each}
              </div>

              <div class="prices mt-3">
                <fieldset disabled={locked} class="min-w-0">
                  <table class="w-full table-fixed border-collapse text-left text-sm">
                    <caption class="sr-only">{roomName} prices in {seasonName}, per room per night in {sheet.currency}</caption>
                    <thead>
                      <tr>
                        <th scope="col" class="price-room py-2 pr-2 align-bottom font-normal {labelText}">Adults in the room</th>
                        {#each MEAL_PLANS as m (m)}<th scope="col" class="price-cell py-2 align-bottom font-normal {labelText}"><span class="price-meal">{MEAL_LABEL[m]} </span><span class="price-code">{m}</span></th>{/each}
                      </tr>
                    </thead>
                    <tbody>
                      {#each OCCUPANCIES as o (o)}
                        <tr class="align-top">
                          <th scope="row" class="py-3.5 pr-2 font-normal text-ink"><span class="price-count tabular-nums text-ink/45">{o}</span>{OCCUPANCY_LABEL[o]}</th>
                          {#each MEAL_PLANS as m (m)}
                            <td class="price-cell py-1.5">
                              <!-- Text, not number: a number box reports "390e" as blank, and a blank price is removed on save. -->
                              <input
                                class="{field} price-input tabular-nums"
                                type="text"
                                inputmode="decimal"
                                autocomplete="off"
                                value={priceOf(o, m)}
                                oninput={(e) => setPrice(o, m, e.currentTarget.value.trim())}
                                aria-label="{roomName}, {OCCUPANCY_LABEL[o]}, {MEAL_LABEL[m]}, {seasonName}"
                              />
                              <span class="mt-1 block min-h-4 text-xs tabular-nums text-ink/50">{perAdult(priceOf(o, m), o)}</span>
                            </td>
                          {/each}
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                </fieldset>
              </div>
            {/if}
          </section>

          {#if sheet.room_types.length && sheet.seasons.length}
            <section class={card} aria-labelledby="child-rates">
              <h2 id="child-rates" class="text-base text-heading">Child rates <span class="text-ink/50">· {roomName}, {seasonName}</span></h2>
              <p class={hint}>Per child per night, added to the room price. Both ages included. Enter 0 if free.</p>
              <fieldset disabled={locked} class="min-w-0">
                {#if children.length}
                  <ul class="children mt-4 grid gap-3">
                    {#each children as c, i (c)}
                      <li class="child border-b border-ink/10 pb-3 last:border-0 last:pb-0">
                        <label class="grid gap-1.5">
                          <span class="child-label {labelText}">Age from</span>
                          <input class={field} type="number" min="0" max="17" step="1" bind:value={c.min_age} aria-label="Child rate {i + 1} age from" />
                        </label>
                        <label class="grid gap-1.5">
                          <span class="child-label {labelText}">Age through</span>
                          <input class={field} type="number" min="0" max="17" step="1" bind:value={c.max_age} aria-label="Child rate {i + 1} age through" />
                        </label>
                        <label class="grid min-w-0 gap-1.5">
                          <span class="child-label {labelText}">Sharing with</span>
                          <select class={field} bind:value={c.adults_sharing} aria-label="Child rate {i + 1} adults sharing">
                            {#each OCCUPANCIES as o (o)}<option value={o}>{o} {o === 1 ? 'adult' : 'adults'}</option>{/each}
                          </select>
                        </label>
                        <label class="grid min-w-0 gap-1.5">
                          <span class="child-label {labelText}">Meal plan</span>
                          <select class={field} bind:value={c.meal_plan} aria-label="Child rate {i + 1} meal plan">
                            {#each MEAL_PLANS as m (m)}<option value={m}>{MEAL_LABEL[m]}</option>{/each}
                          </select>
                        </label>
                        <label class="grid gap-1.5">
                          <span class="child-label {labelText}">Per night ({sheet.currency})</span>
                          <input class="{field} tabular-nums" type="number" min="0" step="0.01" inputmode="decimal" bind:value={c.amount} aria-label="Child rate {i + 1} amount" />
                        </label>
                        {#if canEdit}
                          <div class="flex items-end justify-end">
                            <button type="button" class={removeButton} aria-label="Remove child rate {i + 1}" onclick={() => (sheet.child_rates = sheet.child_rates.filter((x) => x !== c))}><Trash2 size={16} /></button>
                          </div>
                        {/if}
                      </li>
                    {/each}
                  </ul>
                {:else}
                  <p class="mt-4 text-sm text-ink/55">No child rates yet. A stay with children here will need review.</p>
                {/if}
                {#if canEdit}<button type="button" class="{linkButton} mt-4" onclick={addChildRate}><Plus size={15} />Add child rate</button>{/if}
              </fieldset>
            </section>
          {/if}

          {#if canEdit}
            <div class="sticky -bottom-4 z-10 flex sm:-bottom-6 flex-wrap items-center gap-4 border-t border-ink/10 bg-[#f5f6f8] py-3 dark:bg-[#0b100e]">
              <AdminButton on:click={save} disabled={saving || !dirty || problems.length > 0}>{saving ? 'Saving…' : 'Save rates'}</AdminButton>
              <span class="min-w-0 flex-1 text-sm" role="status">
                {#if problems.length}<span class="text-clay">{problems[0]}{problems.length > 1 ? ` (+${problems.length - 1} more)` : ''}</span>
                {:else if saveError}<span class="text-red-700 dark:text-red-400">{saveError}</span>
                {:else if dirty}<span class="text-ink/60">Unsaved changes</span>
                {:else if notice}<span class="text-forest">{notice}</span>{/if}
              </span>
            </div>
          {/if}
        </div>

        <aside class="min-w-0 xl:sticky xl:top-0">
          <section class={card} aria-labelledby="test-stay">
            <h2 id="test-stay" class="text-base text-heading">Try a stay</h2>
            <p class={hint}>Priced night by night with the rates on this page, saved or not.</p>
            <div class="mt-4 grid grid-cols-2 gap-3">
              <label class="grid min-w-0 gap-1.5">
                <span class={labelText}>Check-in</span>
                <input class={field} type="date" {...years} bind:value={checkIn} />
              </label>
              <label class="grid min-w-0 gap-1.5">
                <span class={labelText}>Check-out</span>
                <input class={field} type="date" {...years} bind:value={checkOut} />
              </label>
              <label class="col-span-2 grid gap-1.5">
                <span class={labelText}>Meal plan</span>
                <select class={field} bind:value={meal}>{#each MEAL_PLANS as m (m)}<option value={m}>{MEAL_LABEL[m]}</option>{/each}</select>
              </label>
            </div>
            <ul class="mt-4 grid gap-4">
              {#each stayRooms as r, i (r)}
                <li class="grid gap-3 border-t border-ink/10 pt-4">
                  <div class="flex items-center justify-between">
                    <span class="text-sm text-ink">Room {i + 1}</span>
                    {#if stayRooms.length > 1}
                      <button type="button" class="text-[13px] text-ink/55 hover:text-red-700" aria-label="Remove room {i + 1}" onclick={() => (stayRooms = stayRooms.filter((x) => x !== r))}>Remove</button>
                    {/if}
                  </div>
                  <select class={field} bind:value={r.room} aria-label="Room {i + 1} type">
                    {#if !sheet.room_types.length}<option value="">No room types yet</option>{/if}
                    {#each sheet.room_types as t, j (t.key)}<option value={t.key}>{t.name.trim() || `Room type ${j + 1}`}</option>{/each}
                  </select>
                  <div class="grid grid-cols-2 gap-3">
                    <label class="grid gap-1.5">
                      <span class={labelText}>Adults</span>
                      <select class={field} bind:value={r.adults}>{#each OCCUPANCIES as o (o)}<option value={o}>{o}</option>{/each}</select>
                    </label>
                    <label class="grid gap-1.5">
                      <span class={labelText}>Children</span>
                      <select class={field} value={r.ages.length} onchange={(e) => setChildCount(r, Number(e.currentTarget.value))}>
                        {#each CHILD_COUNTS as n (n)}<option value={n}>{n}</option>{/each}
                      </select>
                    </label>
                    {#each r.ages as _, k (k)}
                      <label class="grid gap-1.5">
                        <span class={labelText}>Child {k + 1} age</span>
                        <select class={field} bind:value={r.ages[k]}>
                          <option value="" disabled>Choose age</option>
                          {#each CHILD_AGES as a (a)}<option value={String(a)}>{a === 0 ? 'Under 1' : a === 1 ? '1 year' : `${a} years`}</option>{/each}
                        </select>
                      </label>
                    {/each}
                  </div>
                </li>
              {/each}
            </ul>
            <button type="button" class="{linkButton} mt-4" onclick={() => stayRooms.push({ room: sheet.room_types[0]?.key ?? '', adults: 2, ages: [] })}><Plus size={15} />Add room</button>
            <div class="mt-4 border-t border-ink/10 pt-4 text-sm" aria-live="polite">
              {#if quote.ok}
                <p class="text-xl tabular-nums text-heading">{formatMoney(sheet.currency, quote.cents)}</p>
                <p class="text-[13px] text-ink/55">{quote.nights} {quote.nights === 1 ? 'night' : 'nights'}</p>
                <ul class="mt-3 grid gap-2.5">
                  {#each quote.lines as line (line.date)}
                    <li>
                      <span class="flex items-baseline justify-between gap-3 text-ink"><span>{day(line.date)} · {line.season}</span><span class="whitespace-nowrap tabular-nums">{formatMoney(sheet.currency, line.cents)}</span></span>
                      <span class="block text-xs leading-5 text-ink/55">{line.text}</span>
                    </li>
                  {/each}
                </ul>
              {:else}
                <p class="text-clay">{quote.message}</p>
              {/if}
            </div>
          </section>
        </aside>
      </div>
    {/if}
  {/if}
</div>

<style>
  /* Seasons and child rates take one row each only when their own card is wide
     enough. Screen width says nothing here: the side panel shares it. */
  .seasons, .children, .prices { container-type: inline-size; }
  .child { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: end; gap: 0.5rem; }
  .season { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: end; gap: 0.5rem; }
  .season-name { grid-column: 1 / -1; display: flex; align-items: end; gap: 0.375rem; }
  /* On a phone the three meal plans share the width, under their short names. */
  .price-room { width: 5.25rem; }
  .price-cell { padding-inline: 0.1875rem; }
  .price-meal, .price-count { display: none; }
  .price-input { padding-inline: 0.5rem; appearance: textfield; }
  .price-input::-webkit-inner-spin-button { display: none; }
  @container (min-width: 26rem) {
    .price-room { width: 8.5rem; }
    .price-cell { padding-inline: 0.375rem; }
    .price-meal { display: inline; }
    .price-count { display: inline; margin-right: 0.625rem; }
    .price-code::before { content: ' ('; }
    .price-code::after { content: ')'; }
    .price-input { padding-inline: 0.75rem; }
    .child { grid-template-columns: repeat(6, minmax(0, 1fr)); }
    .child > * { grid-column: span 2; }
  }
  @container (min-width: 32rem) {
    .season { grid-template-columns: minmax(0, 1fr) 9.5rem 9.5rem 2.25rem; border-bottom: 0; padding-bottom: 0; }
    .season-name { display: contents; }
    .season-remove { order: 1; }
    .season:not(:first-child) .season-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  }
  @container (min-width: 42rem) {
    .child { grid-template-columns: 5.25rem 5.25rem minmax(0, 1fr) minmax(0, 1.4fr) 7.5rem 2.25rem; border-bottom: 0; padding-bottom: 0; }
    .child > * { grid-column: auto; }
    .child:not(:first-child) .child-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  }
</style>
