<!--
  About page › "Who we work with". The partners are the homepage partner logos
  the admin ticked "About page" (CMS › Homepage › Partners). A partner with
  details opens them in a dialog; one with only a website links out; one with
  neither is just its card. No partners ticked, no section.
-->
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { ArrowUpRight, Plus, X } from '@lucide/svelte';
  import { t } from '$lib/i18n/ui';
  import { cdnUrl } from '$lib/img';
  import Img from '$lib/components/public/Img.svelte';
  import { hasDetails, paragraphs, siteLabel, type Partner } from '$lib/partners';

  let { partners = [] }: { partners?: Partner[] } = $props();

  let dialog = $state<HTMLDialogElement>();
  let closeButton = $state<HTMLButtonElement>();
  let reading = $state<Partner | null>(null);

  async function open(partner: Partner) {
    reading = partner;
    await tick();
    if (!dialog || dialog.open) return;
    // The page behind stays put; the padding stands in for the scrollbar.
    const gap = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (gap > 0) document.body.style.paddingRight = `${gap}px`;
    dialog.showModal();
    closeButton?.focus();
  }
  const release = () => {
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
  };
  const closed = () => {
    reading = null;
    release();
  };
  onMount(() => () => {
    if (dialog?.open) release();
  });
</script>

{#if partners.length}
  <section class="bg-surface py-16 md:py-24" aria-labelledby="partners-title">
    <div class="container-shell">
      <div class="mx-auto max-w-2xl text-center">
        <p class="eyebrow">{$t('pg_about.partners_eyebrow')}</p>
        <h2 id="partners-title" class="mt-4 font-serif text-3xl font-semibold text-heading md:text-[44px] md:leading-[1.1]">{$t('pg_about.partners_title')}</h2>
        <p class="mt-4 text-[16px] leading-7 text-ink/70">{$t('pg_about.partners_intro')}</p>
      </div>

      <ul class="partner-grid mt-12" role="list">
        {#each partners as partner, i (`${partner.image_url}-${i}`)}
          {@const readable = hasDetails(partner)}
          {@const label = partner.name || partner.type || siteLabel(partner.url) || $t('pg_about.partners_eyebrow')}
          <li>
            {#if readable}
              <button type="button" class="partner-card is-link" aria-haspopup="dialog" aria-label={`${label}: ${$t('pg_about.partner_read_more')}`} onclick={() => open(partner)}>
                {@render card(partner, true)}
              </button>
            {:else if partner.url}
              <a class="partner-card is-link" href={partner.url} target="_blank" rel="noopener noreferrer" aria-label={label}>
                {@render card(partner, false)}
              </a>
            {:else}
              <div class="partner-card">{@render card(partner, false)}</div>
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  </section>

  <dialog
    bind:this={dialog}
    class="partner-dialog"
    aria-labelledby="partner-dialog-title"
    onclose={closed}
    onclick={(event) => {
      if (event.target === dialog) dialog?.close();
    }}
  >
    {#if reading}
      {@const site = siteLabel(reading.url)}
      <div class="partner-dialog-body">
        <header>
          <span class="dialog-logo"><img src={cdnUrl(reading.image_url)} alt="" /></span>
          <div class="min-w-0 flex-1">
            <h3 id="partner-dialog-title" class="font-serif">{reading.name || $t('pg_about.partners_eyebrow')}</h3>
            {#if reading.type}<p class="label">{reading.type}</p>{/if}
          </div>
          <button bind:this={closeButton} type="button" class="dialog-close" aria-label={$t('ui.close')} onclick={() => dialog?.close()}>
            <X size={18} />
          </button>
        </header>

        <!-- Focusable so the keyboard can scroll long details (Safari does not on its own). -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="dialog-scroll" tabindex="0" role="region" aria-labelledby="partner-dialog-title">
          {#each paragraphs(reading.details) as paragraph, p (p)}
            <p class="body-text">{paragraph}</p>
          {/each}

          {#if reading.person_name || reading.person_bio}
            <div class="person">
              {#if reading.person_photo}
                <Img src={reading.person_photo} alt={reading.person_name ?? ''} width={320} sizes="140px" className="person-photo" />
              {/if}
              <div class="min-w-0">
                {#if reading.person_name}<p class="person-name font-serif">{reading.person_name}</p>{/if}
                {#if reading.person_role}<p class="label mt-1">{reading.person_role}</p>{/if}
                {#each paragraphs(reading.person_bio) as paragraph, p (p)}
                  <p class="body-text mt-3">{paragraph}</p>
                {/each}
              </div>
            </div>
          {/if}
        </div>

        {#if reading.url}
          <footer>
            <a class="visit" href={reading.url} target="_blank" rel="noopener noreferrer">
              {$t('pg_about.partner_visit').replace('{site}', site || reading.name || '')}
              <ArrowUpRight size={16} />
            </a>
          </footer>
        {/if}
      </div>
    {/if}
  </dialog>
{/if}

{#snippet card(partner: Partner, readable: boolean)}
  <span class="logo"><img src={cdnUrl(partner.image_url)} alt={partner.name ? `${partner.name} logo` : ''} loading="lazy" /></span>
  {#if partner.name}<span class="name">{partner.name}</span>{/if}
  {#if partner.type}<span class="label">{partner.type}</span>{/if}
  {#if readable}
    <span class="more" aria-hidden="true"><Plus size={14} />{$t('pg_about.partner_read_more')}</span>
  {:else if partner.url}
    <span class="more" aria-hidden="true">{siteLabel(partner.url)}<ArrowUpRight size={14} /></span>
  {/if}
{/snippet}

<style>
  .eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 14px;
    color: rgb(var(--c-clay));
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.2em;
    text-transform: uppercase;
  }
  .eyebrow::before,
  .eyebrow::after {
    content: '';
    width: 32px;
    height: 1px;
    background: rgb(var(--c-goldfinch-gold));
  }

  /* Centred rows, so one or two partners sit in the middle, not at the left. */
  .partner-grid {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 20px;
    margin-inline: auto;
    max-width: 1180px;
    padding: 0;
    list-style: none;
  }
  .partner-grid > li {
    flex: 0 1 calc((100% - 60px) / 4);
    min-width: 230px;
    display: flex;
  }
  @media (max-width: 640px) {
    .partner-grid > li {
      flex-basis: 100%;
    }
  }

  .partner-card {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    min-height: 196px;
    padding: 30px 22px 26px;
    border: 1px solid rgb(var(--c-ink) / 0.1);
    border-radius: 14px;
    background: rgb(var(--c-surface));
    color: inherit;
    font: inherit;
    text-align: center;
    text-decoration: none;
    transition:
      transform 0.25s ease,
      border-color 0.25s ease,
      box-shadow 0.25s ease;
  }
  .partner-card.is-link {
    cursor: pointer;
  }
  .partner-card.is-link:hover {
    transform: translateY(-2px);
    border-color: rgb(var(--c-goldfinch-gold) / 0.45);
    box-shadow: 0 18px 40px rgb(var(--c-deep-green) / 0.08);
  }
  .partner-card:focus-visible,
  .dialog-scroll:focus-visible,
  .dialog-close:focus-visible,
  .visit:focus-visible {
    outline: 2px solid rgb(var(--c-goldfinch-gold));
    outline-offset: 3px;
  }

  .logo {
    display: grid;
    place-items: center;
    height: 72px;
    width: 100%;
  }
  .logo img {
    max-height: 72px;
    max-width: 150px;
    object-fit: contain;
  }
  .name {
    margin-top: 4px;
    color: rgb(var(--c-heading));
    font-size: 16px;
    font-weight: 500;
    line-height: 1.3;
  }
  .label {
    color: rgb(var(--c-ink) / 0.55);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.18em;
    text-transform: uppercase;
  }
  .more {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    margin-top: 4px;
    color: rgb(var(--c-forest));
    font-size: 13px;
    font-weight: 500;
    opacity: 0.75;
    transition: opacity 0.2s ease;
  }
  .partner-card.is-link:hover .more {
    opacity: 1;
  }

  .partner-dialog {
    width: min(92vw, 640px);
    max-height: 90dvh;
    padding: 0;
    overflow: hidden;
    border: 0;
    border-radius: 18px;
    background: rgb(var(--c-surface));
    color: rgb(var(--c-ink));
    box-shadow: 0 30px 80px rgb(20 22 16 / 0.35);
  }
  .partner-dialog::backdrop {
    background: rgb(20 22 16 / 0.6);
  }
  .partner-dialog-body {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    max-height: 90dvh;
  }
  .partner-dialog header {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 22px 24px 18px;
    border-bottom: 1px solid rgb(var(--c-ink) / 0.08);
  }
  .dialog-logo {
    display: grid;
    flex: none;
    place-items: center;
    width: 64px;
    height: 64px;
    border-radius: 12px;
    background: rgb(var(--c-canvas));
  }
  .dialog-logo img {
    max-width: 48px;
    max-height: 48px;
    object-fit: contain;
  }
  .partner-dialog h3 {
    margin: 0 0 4px;
    color: rgb(var(--c-heading));
    font-size: 24px;
    font-weight: 600;
    line-height: 1.2;
  }
  .dialog-close {
    display: grid;
    flex: none;
    place-items: center;
    align-self: flex-start;
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 999px;
    background: rgb(var(--c-ink) / 0.07);
    color: rgb(var(--c-heading));
    cursor: pointer;
    transition: background-color 0.2s ease;
  }
  .dialog-close:hover {
    background: rgb(var(--c-ink) / 0.12);
  }
  .dialog-scroll {
    display: grid;
    gap: 14px;
    overflow-y: auto;
    padding: 22px 24px 24px;
  }
  .body-text {
    margin: 0;
    color: rgb(var(--c-ink) / 0.78);
    font-size: 15px;
    line-height: 1.75;
  }
  .person {
    display: grid;
    grid-template-columns: 120px minmax(0, 1fr);
    gap: 20px;
    margin-top: 10px;
    padding-top: 22px;
    border-top: 1px solid rgb(var(--c-ink) / 0.08);
  }
  .person :global(.person-photo) {
    width: 120px;
    aspect-ratio: 4 / 5;
    border-radius: 12px;
    object-fit: cover;
  }
  .person-name {
    margin: 0;
    color: rgb(var(--c-heading));
    font-size: 20px;
    font-weight: 600;
    line-height: 1.25;
  }
  @media (max-width: 520px) {
    .person {
      grid-template-columns: 1fr;
    }
    .person :global(.person-photo) {
      width: 112px;
    }
  }
  .partner-dialog footer {
    padding: 16px 24px 20px;
    border-top: 1px solid rgb(var(--c-ink) / 0.08);
  }
  .visit {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 44px;
    padding: 0 18px;
    border-radius: 10px;
    background: rgb(var(--c-deep-green));
    color: #fff;
    font-size: 14px;
    font-weight: 600;
    text-decoration: none;
    transition: filter 0.2s ease;
  }
  .visit:hover {
    filter: brightness(1.12);
  }
</style>
