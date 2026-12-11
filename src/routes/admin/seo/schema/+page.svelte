<script lang="ts">
  import { onMount } from 'svelte';
  import { ArrowLeft, ExternalLink, Import, Plus, Trash2 } from '@lucide/svelte';
  import { api } from '$lib/api/client';
  import ErrorState from '$lib/components/public/ErrorState.svelte';
  import LoadingState from '$lib/components/public/LoadingState.svelte';
  import Switch from '$lib/components/admin/seo/Switch.svelte';
  import { toast } from '$lib/components/admin/seo/SeoToast';
  import { newId, readSettings, saveModules, saveParts } from '$lib/components/admin/seo/settings';
  import { errorText, loadSuite, suite } from '$lib/components/admin/seo/suite';
  import { SEO_SPECS, SEO_TYPES } from '$lib/seoContent';
  import { SCHEMA_KINDS, checkSchema, cleanImport, kindOf, readPath, readQuestions, writePath, writeQuestions, type SchemaKind } from '$lib/seoSchemaTypes';
  import { TEMPLATE_VARS, fillTemplate, templatesFor } from '$lib/seoTemplates';
  import type { SchemaTemplate } from '$lib/seoTypes';

  let templates: SchemaTemplate[] | null = null;
  let enabled = false;
  let error = '';
  let saving = false;
  const load = async () => { try { const { settings } = await readSettings(); templates = settings.schema_templates; enabled = settings.modules.schema_templates; } catch (cause) { error = errorText(cause, 'The templates could not be loaded.'); } };
  onMount(() => { void loadSuite(); void load(); });

  const toggle = async (on: boolean) => {
    try { enabled = (await saveModules({ schema_templates: on })).settings.modules.schema_templates; toast(on ? 'Templates are on. Pages update within the hour.' : 'Templates are off.'); }
    catch (cause) { toast(errorText(cause, 'This could not be changed.'), 'error'); }
  };
  const store = async (next: SchemaTemplate[], message: string): Promise<boolean> => {
    saving = true;
    try { templates = (await saveParts({ schema_templates: next })).settings.schema_templates; toast(message); return true; }
    catch (cause) { toast(errorText(cause, 'The template could not be saved.'), 'error'); return false; } finally { saving = false; }
  };

  // ── Editor ─────────────────────────────────────────────────────────────────
  let draft: SchemaTemplate | null = null;
  let code = '';
  let codeError = '';
  let asCode = false;
  let pathsText = '';
  let excludeText = '';
  let previewKey = '';
  let picking = false;
  const open = (template: SchemaTemplate) => {
    draft = structuredClone(template);
    code = JSON.stringify(template.data, null, 2); codeError = '';
    asCode = kindOf(template.data).type === 'Custom';
    pathsText = template.paths.join('\n'); excludeText = template.exclude.join('\n');
    picking = false;
  };
  const create = (kind: SchemaKind, data?: Record<string, unknown>) => open({ id: newId(), name: kind.label, data: data ?? structuredClone(kind.base), types: [], paths: [], exclude: [], enabled: true });
  $: kind = draft ? kindOf(draft.data) : null;
  const set = (path: string, value: unknown) => { if (!draft) return; draft.data = writePath(draft.data, path, value); draft = draft; code = JSON.stringify(draft.data, null, 2); };
  const readCode = () => {
    if (!draft) return;
    try {
      const value = JSON.parse(code) as unknown;
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Use one object: { … }');
      const { '@context': _context, ...rest } = value as Record<string, unknown>;
      draft.data = rest; draft = draft; codeError = '';
    } catch (cause) { codeError = cause instanceof Error ? cause.message : 'This is not valid JSON.'; }
  };
  const lines = (text: string) => [...new Set(text.split('\n').map((line) => line.trim().replace(/^https?:\/\/[^/]+/i, '') || '').filter(Boolean))];
  $: target = draft ? { data: draft.data, types: draft.types, paths: lines(pathsText), exclude: lines(excludeText) } : null;
  $: livePages = $suite.entries.filter((entry) => entry.page.live);
  $: matched = target ? livePages.filter((entry) => templatesFor([target], { type: entry.page.type, path: entry.page.path }).length) : [];
  $: problems = draft ? checkSchema(draft.data) : { must: [], good: [] };
  $: preview = matched.find((entry) => entry.key === previewKey) ?? matched[0] ?? null;
  $: filled = draft && preview ? fillTemplate(draft.data, { title: preview.page.title, description: preview.page.description, url: `${$suite.origin}${preview.page.path}`, image: preview.page.shareImage }) : null;
  const switchType = (type: SchemaTemplate['types'][number]) => { if (draft) draft.types = draft.types.includes(type) ? draft.types.filter((item) => item !== type) : [...draft.types, type]; };
  const save = async () => {
    if (!draft || !templates || codeError) return;
    const bad = [...lines(pathsText), ...lines(excludeText)].find((path) => !/^\/(?!\/)/.test(path));
    if (bad) { toast(`“${bad}” is not a page address. Start with /`, 'error'); return; }
    if (!draft.name.trim()) { toast('Give the template a name.', 'error'); return; }
    const item = { ...draft, name: draft.name.trim(), paths: lines(pathsText), exclude: lines(excludeText) };
    if (await store(templates.some((entry) => entry.id === item.id) ? templates.map((entry) => (entry.id === item.id ? item : entry)) : [...templates, item], 'Template saved.')) draft = null;
  };
  const remove = async () => { if (!draft || !templates) return; const id = draft.id; if (!templates.some((item) => item.id === id) || await store(templates.filter((item) => item.id !== id), 'Template removed.')) draft = null; };
  const where = (item: SchemaTemplate) => item.types.includes('all') ? 'Every page' : [...item.types.map((type) => SEO_SPECS[type as keyof typeof SEO_SPECS]?.label ?? type), ...item.paths].join(', ') || 'No page yet';

  // ── Import ─────────────────────────────────────────────────────────────────
  let importUrl = '';
  let importing = false;
  let found: { items: Array<Record<string, unknown>>; reason: string | null } | null = null;
  const runImport = async () => {
    importing = true; found = null;
    try { const { data } = await api.seo.importSchema(/^https?:\/\//i.test(importUrl) ? importUrl.trim() : `https://${importUrl.trim()}`); found = data; }
    catch (cause) { toast(errorText(cause, 'That page could not be read.'), 'error'); } finally { importing = false; }
  };
  const use = (item: Record<string, unknown>) => { const data = cleanImport(item) as Record<string, unknown>; const chosen = kindOf(data); create(chosen, data); if (draft && chosen.type === 'Custom') draft.name = String([data['@type']].flat()[0] ?? 'Custom code'); asCode = true; found = null; };

  const control = 'w-full rounded-md border border-ink/15 bg-surface px-3 text-sm text-ink outline-none focus:border-forest focus:ring-2 focus:ring-forest/15';
  const card = 'rounded-[10px] border border-ink/10 bg-surface p-5 shadow-card sm:p-6';
  const button = 'inline-flex h-10 items-center gap-2 rounded-md border border-ink/15 bg-surface px-3.5 text-sm text-ink hover:border-forest/40 disabled:opacity-50';
</script>

<svelte:head><title>SEO schema</title></svelte:head>

{#if error}<ErrorState message={error} />
{:else if !templates}<LoadingState message="Loading templates…" />
{:else if draft && kind}
  <div class="flex flex-wrap items-center justify-between gap-3">
    <button type="button" class="inline-flex items-center gap-2 text-sm text-ink/60 hover:text-ink" on:click={() => (draft = null)}><ArrowLeft size={16} />All templates</button>
    <div class="flex gap-2"><button type="button" class={`${button} text-clay`} on:click={remove}><Trash2 size={15} />Remove</button><button type="button" class="h-10 rounded-md bg-forest px-5 text-sm text-white hover:bg-deep-green disabled:opacity-50" disabled={saving || Boolean(codeError)} on:click={save}>{saving ? 'Saving…' : 'Save template'}</button></div>
  </div>
  <div class="grid items-start gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
    <section class={`${card} grid gap-5`}>
      <label class="grid gap-1.5 text-[13px] text-ink/60">Template name<input class={`${control} h-10`} bind:value={draft.name} maxlength="120" /></label>
      <div class="flex items-center justify-between gap-4 border-t border-ink/10 pt-5"><div><p class="text-base text-heading">{kind.label}</p><p class="text-[13px] leading-5 text-ink/55">{kind.about}</p></div>{#if kind.fields.length}<button type="button" class="shrink-0 text-[13px] text-forest hover:underline" on:click={() => (asCode = !asCode)}>{asCode ? 'Show the form' : 'Edit as code'}</button>{/if}</div>
      {#if asCode || !kind.fields.length}
        <div><textarea class={`${control} min-h-[360px] py-3 font-mono text-[13px] leading-6`} spellcheck="false" aria-label="Structured data as JSON" aria-invalid={Boolean(codeError)} bind:value={code} on:input={readCode}></textarea>{#if codeError}<p class="mt-1.5 text-[13px] text-clay" role="alert">{codeError}</p>{/if}</div>
      {:else}
        {#each kind.fields as field (field.path)}
          {#if field.kind === 'faq'}
            {@const questions = readQuestions(readPath(draft.data, field.path))}
            <div class="grid gap-3">
              {#each questions as item, index}
                <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><div class="grid gap-2"><input class={`${control} h-10`} value={item.q} placeholder="Question" aria-label={`Question ${index + 1}`} on:input={(event) => set(field.path, writeQuestions(questions.map((entry, i) => (i === index ? { ...entry, q: event.currentTarget.value } : entry))))} /><textarea class={`${control} min-h-[72px] py-2`} value={item.a} placeholder="Answer" aria-label={`Answer ${index + 1}`} on:input={(event) => set(field.path, writeQuestions(questions.map((entry, i) => (i === index ? { ...entry, a: event.currentTarget.value } : entry))))}></textarea></div><button type="button" class="grid h-10 w-10 place-items-center rounded-md text-ink/50 hover:text-clay" aria-label={`Remove question ${index + 1}`} on:click={() => set(field.path, writeQuestions(questions.filter((_, i) => i !== index)))}><Trash2 size={16} /></button></div>
              {/each}
              <button type="button" class={`${button} w-fit`} on:click={() => set(field.path, writeQuestions([...questions, { q: '', a: '' }]))}><Plus size={15} />Add question</button>
            </div>
          {:else}
            <label class="grid gap-1.5 text-[13px] text-ink/60"><span>{field.label}{field.need === 'must' ? '' : ' (optional)'}</span>
              {#if field.kind === 'long'}<textarea class={`${control} min-h-[84px] py-2.5 leading-6`} value={String(readPath(draft.data, field.path) ?? '')} on:input={(event) => set(field.path, event.currentTarget.value)}></textarea>
              {:else if field.kind === 'choice'}<select class={`${control} h-10`} value={String(readPath(draft.data, field.path) ?? '')} on:change={(event) => set(field.path, event.currentTarget.value)}>{#each field.choices ?? [] as [value, label]}<option {value}>{label}</option>{/each}</select>
              {:else}<input class={`${control} h-10`} type={field.kind === 'date' ? 'date' : field.kind === 'number' ? 'number' : 'text'} value={field.kind === 'date' ? String(readPath(draft.data, field.path) ?? '').slice(0, 10) : String(readPath(draft.data, field.path) ?? '')} on:input={(event) => set(field.path, field.kind === 'number' ? Number(event.currentTarget.value) : event.currentTarget.value)} />{/if}
              {#if field.hint}<span class="text-[12px] text-ink/45">{field.hint}</span>{/if}</label>
          {/if}
        {/each}
      {/if}
      <p class="text-[13px] leading-6 text-ink/55">Each page fills these in by itself: {#each TEMPLATE_VARS as item, index}<code class="text-ink/80">%{item.key}%</code> {item.label.toLowerCase()}{index < TEMPLATE_VARS.length - 1 ? ', ' : '.'}{/each}</p>
    </section>

    <div class="grid gap-5">
      <section class={card}>
        <h2 class="text-base text-heading">Where it appears</h2>
        <div class="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
          <label class="col-span-2 flex items-center gap-2.5"><input type="checkbox" class="h-4 w-4 accent-forest" checked={draft.types.includes('all')} on:change={() => switchType('all')} />Every page</label>
          {#if !draft.types.includes('all')}{#each SEO_TYPES as type (type)}<label class="flex items-center gap-2.5 text-ink/80"><input type="checkbox" class="h-4 w-4 accent-forest" checked={draft.types.includes(type)} on:change={() => switchType(type)} />{SEO_SPECS[type].label}</label>{/each}{/if}
        </div>
        <label class="mt-5 grid gap-1.5 text-[13px] text-ink/60">These addresses, one per line<textarea class={`${control} min-h-[76px] py-2.5`} bind:value={pathsText} placeholder={'/about\n/blog/*'}></textarea></label>
        <label class="mt-4 grid gap-1.5 text-[13px] text-ink/60">Never on these addresses<textarea class={`${control} min-h-[56px] py-2.5`} bind:value={excludeText}></textarea></label>
        <p class="mt-3 text-[13px] text-ink/55">{matched.length} live {matched.length === 1 ? 'page' : 'pages'}{lines(pathsText).length ? ', plus the addresses above that are not in the content list' : ''}.</p>
      </section>
      <section class={card}>
        <h2 class="text-base text-heading">Check</h2>
        {#if !problems.must.length && !problems.good.length}<p class="mt-2 text-sm text-emerald-700 dark:text-emerald-400">Everything Google asks for is filled in.</p>{/if}
        <ul class="mt-2 grid gap-1.5 text-[13px] leading-5">{#each problems.must as item}<li class="text-clay">{item}</li>{/each}{#each problems.good as item}<li class="text-ink/60">{item}</li>{/each}</ul>
        {#if filled && preview}
          <div class="mt-5 border-t border-ink/10 pt-4"><div class="flex items-center justify-between gap-3 text-[13px] text-ink/60"><span class="shrink-0">As seen on</span><select class="h-9 min-w-0 max-w-[260px] rounded-md border border-ink/15 bg-surface px-2 text-[13px]" value={preview.key} on:change={(event) => (previewKey = event.currentTarget.value)} aria-label="Preview page">{#each matched.slice(0, 200) as entry (entry.key)}<option value={entry.key}>{entry.page.name}</option>{/each}</select></div><pre class="mt-3 max-h-[320px] overflow-auto rounded-md bg-canvas p-3 text-[12px] leading-5 text-ink/80">{JSON.stringify(filled, null, 2)}</pre></div>
        {/if}
      </section>
    </div>
  </div>
{:else}
  <section class={`${card} flex flex-wrap items-center justify-between gap-5`}>
    <div class="max-w-2xl"><h2 class="text-base text-heading">Extra structured data</h2><p class="mt-1 text-sm leading-6 text-ink/60">Tours, stays, destinations and articles already carry their own. Templates add more, such as a video or an event, to the pages you choose.</p></div>
    <div class="flex items-center gap-3 text-sm text-ink/70">{enabled ? 'On' : 'Off'}<Switch checked={enabled} label="Schema templates" on:change={(event) => toggle(event.detail)} /></div>
  </section>

  {#if templates.length}
    <ul class="divide-y divide-ink/[0.08] rounded-[10px] border border-ink/10 bg-surface shadow-card">
      {#each templates as item (item.id)}{@const check = checkSchema(item.data)}
        <li class="flex items-center gap-4 px-5 py-4"><button type="button" class="min-w-0 flex-1 text-left" on:click={() => open(item)}><span class="block text-sm text-ink hover:text-forest">{item.name}</span><span class="block truncate text-[12px] text-ink/50">{[item.data['@type']].flat().join(', ')} · {where(item)}</span>{#if check.must.length}<span class="block text-[12px] text-clay">{check.must[0]}</span>{/if}</button><Switch checked={item.enabled} label={`Use ${item.name}`} on:change={(event) => store((templates ?? []).map((entry) => (entry.id === item.id ? { ...entry, enabled: event.detail } : entry)), event.detail ? 'Template on.' : 'Template off.')} /></li>
      {/each}
    </ul>
  {/if}

  <section class={card}>
    <h2 class="text-base text-heading">New template</h2>
    <div class="mt-4 grid items-start gap-x-8 sm:grid-cols-2 xl:grid-cols-3">
      {#each SCHEMA_KINDS as item (item.type)}<button type="button" class="group border-t border-ink/10 py-3.5 text-left" on:click={() => create(item)}><span class="flex items-center justify-between text-sm text-ink group-hover:text-forest">{item.label}<Plus size={15} class="text-ink/35 group-hover:text-forest" /></span><span class="mt-0.5 block text-[12px] leading-5 text-ink/50">{item.about}</span></button>{/each}
    </div>
  </section>

  <section class={card}>
    <h2 class="text-base text-heading">Start from another page</h2>
    <p class="mt-1 text-sm leading-6 text-ink/60">Reads the structured data of any public page. Its ratings and company details are left out.</p>
    <form class="mt-4 flex flex-wrap gap-2.5" on:submit|preventDefault={runImport}><input class={`${control} h-10 min-w-[240px] flex-1`} bind:value={importUrl} placeholder="https://example.com/page" aria-label="Page address" required /><button type="submit" class={button} disabled={importing || !importUrl.trim()}><Import size={15} />{importing ? 'Reading…' : 'Read page'}</button></form>
    {#if found}{#if found.items.length}<ul class="mt-4 divide-y divide-ink/[0.08] border-t border-ink/10">{#each found.items as item}<li class="flex items-center justify-between gap-4 py-3 text-sm"><span class="min-w-0 truncate">{[item['@type']].flat().join(', ') || 'Unknown type'}{#if item.name}<span class="text-ink/50"> · {item.name}</span>{/if}</span><button type="button" class="shrink-0 text-[13px] text-forest hover:underline" on:click={() => use(item)}>Use this</button></li>{/each}</ul>{:else}<p class="mt-4 text-sm text-ink/60">{found.reason ?? 'This page has no structured data.'}</p>{/if}{/if}
  </section>
  <p class="text-[13px] text-ink/55"><a class="inline-flex items-center gap-1 text-forest hover:underline" href="https://search.google.com/test/rich-results" target="_blank" rel="noopener noreferrer">Google’s own test <ExternalLink size={12} /></a> shows how a live page is read.</p>
{/if}
