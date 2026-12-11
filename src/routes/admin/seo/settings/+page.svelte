<script lang="ts">
  import { onMount } from 'svelte';
  import { Plus, Send, Trash2 } from '@lucide/svelte';
  import { api } from '$lib/api/client';
  import ErrorState from '$lib/components/public/ErrorState.svelte';
  import LoadingState from '$lib/components/public/LoadingState.svelte';
  import Switch from '$lib/components/admin/seo/Switch.svelte';
  import { toast } from '$lib/components/admin/seo/SeoToast';
  import { newId, readSettings, saveModules, saveParts } from '$lib/components/admin/seo/settings';
  import { errorText } from '$lib/components/admin/seo/suite';
  import type { BusinessLocation, SeoModules, SeoSettings } from '$lib/seoTypes';

  let settings: SeoSettings | null = null;
  let keyFile: string | null = null;
  let error = '';
  let busy = '';
  let recipients = '';
  let days: 7 | 15 | 30 = 30;
  let newsName = '';
  let places: BusinessLocation[] = [];
  let urls = '';

  const take = (data: { settings: SeoSettings; indexnow_file: string | null }) => { settings = data.settings; keyFile = data.indexnow_file; };
  onMount(async () => {
    try { const data = await readSettings(); take(data); recipients = data.settings.report.recipients.join(', '); days = data.settings.report.every_days; newsName = data.settings.news_name; places = structuredClone(data.settings.locations); }
    catch (cause) { error = errorText(cause, 'The settings could not be loaded.'); }
  });
  const run = async (name: string, work: () => Promise<string>) => {
    busy = name;
    try { toast(await work()); } catch (cause) { toast(errorText(cause, 'This did not work.'), 'error'); } finally { busy = ''; }
  };
  const names: Array<[keyof SeoModules, string, string]> = [
    ['auto_links', 'Automatic links', 'Links phrases in page text. Set them under Links.'],
    ['schema_templates', 'Schema templates', 'Adds your structured data to the pages you chose. Set them under Schema.'],
    ['local_seo', 'Offices', 'Adds the offices below to the homepage, About and Contact for Google.'],
    ['video_sitemap', 'Video sitemap', 'Lists pages with a Video template. The website has no video library of its own.'],
    ['news_sitemap', 'Google News sitemap', 'Lists journal articles of the last two days. Needs the publication name below.'],
    ['instant_indexing', 'Instant indexing', 'Tells Bing and other IndexNow search engines about changed pages, once an hour. Google does not take part.'],
    ['weekly_link_check', 'Weekly link check', 'Checks every link once a week.'],
    ['email_reports', 'Report by e-mail', 'Sends the figures to the people below.']
  ];
  const toggle = (key: keyof SeoModules, label: string, on: boolean) => run(key, async () => {
    if (on && key === 'news_sitemap' && !settings?.news_name) throw new Error('Save the publication name first.');
    if (on && key === 'email_reports' && !settings?.report.recipients.length) throw new Error('Save at least one e-mail address first.');
    if (on && key === 'local_seo' && !settings?.locations.length) throw new Error('Save at least one office first.');
    take(await saveModules({ [key]: on }));
    return `${label}: ${on ? 'on' : 'off'}.`;
  });
  const saveReport = () => run('report', async () => { const list = recipients.split(/[,;\s]+/).filter(Boolean); take(await saveParts({ report: { recipients: list, every_days: days } })); return 'Report settings saved.'; });
  const saveNews = () => run('news', async () => { take(await saveParts({ news_name: newsName })); return 'Publication name saved.'; });
  const savePlaces = () => run('places', async () => {
    const bad = places.find((place) => !place.name.trim());
    if (bad) throw new Error('Every office needs a name.');
    take(await saveParts({ locations: places.map((place) => ({ ...place, latitude: numberOf(place.latitude), longitude: numberOf(place.longitude) })) })); return 'Offices saved.';
  });
  const numberOf = (value: unknown) => (value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
  const addPlace = () => (places = [...places, { id: newId(), name: '', street: '', city: '', country: 'Tanzania', phone: '', email: '', hours: '', latitude: null, longitude: null }]);
  const submitUrls = () => run('urls', async () => {
    const paths = [...new Set(urls.split('\n').map((line) => line.trim().replace(/^https?:\/\/[^/]+/i, '')).filter(Boolean))];
    if (!paths.length || paths.some((path) => !/^\/(?!\/)/.test(path))) throw new Error('Write one address per line, starting with /');
    const { data } = await api.seo.indexNow(paths.slice(0, 100)); urls = ''; return `${data.submitted} ${data.submitted === 1 ? 'page' : 'pages'} sent.`;
  });
  const control = 'h-10 w-full rounded-md border border-ink/15 bg-surface px-3 text-sm text-ink outline-none focus:border-forest focus:ring-2 focus:ring-forest/15';
  const card = 'rounded-[10px] border border-ink/10 bg-surface p-5 shadow-card sm:p-6';
  const primary = 'h-10 rounded-md bg-forest px-4 text-sm text-white hover:bg-deep-green disabled:opacity-50';
  const button = 'inline-flex h-10 items-center gap-2 rounded-md border border-ink/15 bg-surface px-3.5 text-sm text-ink hover:border-forest/40 disabled:opacity-50';
</script>

<svelte:head><title>SEO settings</title></svelte:head>

{#if error}<ErrorState message={error} />
{:else if !settings}<LoadingState message="Loading settings…" />
{:else}
  <div class="grid items-start gap-5 xl:grid-cols-2">
    <section class={card}>
      <h2 class="text-base text-heading">Features</h2>
      <ul class="mt-2 divide-y divide-ink/[0.08]">{#each names as [key, label, about] (key)}<li class="flex items-center justify-between gap-5 py-3.5"><div><p class="text-sm text-ink">{label}</p><p class="text-[13px] leading-5 text-ink/55">{about}</p></div><Switch checked={settings.modules[key]} {label} disabled={Boolean(busy)} on:change={(event) => toggle(key, label, event.detail)} /></li>{/each}</ul>
    </section>

    <div class="grid gap-5">
      <form class={`${card} grid gap-4`} on:submit|preventDefault={saveReport}>
        <h2 class="text-base text-heading">Report by e-mail</h2>
        <label class="grid gap-1.5 text-[13px] text-ink/60">Send to<input class={control} bind:value={recipients} placeholder="Addresses, separated by commas" /></label>
        <label class="grid gap-1.5 text-[13px] text-ink/60">How often<select class={control} bind:value={days}><option value={7}>Every week</option><option value={15}>Every 15 days</option><option value={30}>Every month</option></select></label>
        <div class="flex flex-wrap gap-2"><button type="submit" class={primary} disabled={Boolean(busy)}>{busy === 'report' ? 'Saving…' : 'Save'}</button><button type="button" class={button} disabled={Boolean(busy) || !settings.report.recipients.length} on:click={() => run('send', async () => { const { data } = await api.seo.sendReport(); return `Report sent to ${data.sent} of ${data.total}.`; })}><Send size={15} />{busy === 'send' ? 'Sending…' : 'Send one now'}</button></div>
      </form>
      <form class={`${card} grid gap-4`} on:submit|preventDefault={saveNews}>
        <h2 class="text-base text-heading">Google News</h2>
        <label class="grid gap-1.5 text-[13px] text-ink/60">Publication name, exactly as in Google News<input class={control} bind:value={newsName} maxlength="120" /></label>
        <button type="submit" class={`${primary} w-fit`} disabled={Boolean(busy)}>{busy === 'news' ? 'Saving…' : 'Save'}</button>
      </form>
      {#if settings.modules.instant_indexing}
        <form class={`${card} grid gap-4`} on:submit|preventDefault={submitUrls}>
          <div><h2 class="text-base text-heading">Send pages now</h2><p class="mt-1 text-[13px] leading-5 text-ink/55">To Bing, Yandex, Seznam and Naver.{#if keyFile} Our proof of ownership is <a class="text-forest hover:underline" href={`/${keyFile}.txt`} target="_blank">this file</a>.{/if}</p></div>
          <label class="grid gap-1.5 text-[13px] text-ink/60">Addresses, one per line<textarea class={`${control} h-auto min-h-[84px] py-2.5`} bind:value={urls} placeholder="/tours"></textarea></label>
          <button type="submit" class={`${primary} w-fit`} disabled={Boolean(busy) || !urls.trim()}>{busy === 'urls' ? 'Sending…' : 'Send'}</button>
        </form>
      {/if}
    </div>
  </div>

  <form class={card} on:submit|preventDefault={savePlaces}>
    <div class="flex flex-wrap items-start justify-between gap-4"><div><h2 class="text-base text-heading">Offices</h2><p class="mt-1 text-[13px] text-ink/55">Only real places travellers can visit. Empty fields are left out.</p></div><button type="button" class={button} on:click={addPlace}><Plus size={15} />Add office</button></div>
    {#each places as place, index (place.id)}
      <div class="mt-5 grid gap-3.5 border-t border-ink/10 pt-5 sm:grid-cols-2 lg:grid-cols-4">
        <label class="grid gap-1.5 text-[13px] text-ink/60">Name<input class={control} bind:value={place.name} maxlength="160" /></label>
        <label class="grid gap-1.5 text-[13px] text-ink/60">Street<input class={control} bind:value={place.street} maxlength="200" /></label>
        <label class="grid gap-1.5 text-[13px] text-ink/60">Town<input class={control} bind:value={place.city} maxlength="120" /></label>
        <label class="grid gap-1.5 text-[13px] text-ink/60">Country<input class={control} bind:value={place.country} maxlength="80" /></label>
        <label class="grid gap-1.5 text-[13px] text-ink/60">Phone<input class={control} bind:value={place.phone} maxlength="40" /></label>
        <label class="grid gap-1.5 text-[13px] text-ink/60">E-mail<input class={control} type="email" bind:value={place.email} maxlength="160" /></label>
        <label class="grid gap-1.5 text-[13px] text-ink/60">Open<input class={control} bind:value={place.hours} placeholder="Mo-Fr 08:00-17:00" maxlength="160" /></label>
        <div class="grid grid-cols-[1fr_1fr_auto] items-end gap-2"><label class="grid gap-1.5 text-[13px] text-ink/60">Latitude<input class={control} type="number" step="any" min="-90" max="90" bind:value={place.latitude} /></label><label class="grid gap-1.5 text-[13px] text-ink/60">Longitude<input class={control} type="number" step="any" min="-180" max="180" bind:value={place.longitude} /></label><button type="button" class="grid h-10 w-10 place-items-center rounded-md text-ink/50 hover:text-clay" aria-label={`Remove ${place.name || 'office'}`} on:click={() => (places = places.filter((_, i) => i !== index))}><Trash2 size={16} /></button></div>
      </div>
    {:else}<p class="mt-4 text-sm text-ink/55">No office yet. The company address from Settings is already on every page.</p>{/each}
    {#if places.length || settings.locations.length}<button type="submit" class={`${primary} mt-5`} disabled={Boolean(busy)}>{busy === 'places' ? 'Saving…' : 'Save offices'}</button>{/if}
  </form>
{/if}
