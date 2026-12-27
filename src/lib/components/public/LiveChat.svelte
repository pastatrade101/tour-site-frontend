<script lang="ts">
  /**
   * Shows the chat (Chatwoot or tawk.to) chosen in CMS → Live chat for the current page and
   * screen size (lib/liveChat.ts), and hides it where none is chosen. Draws
   * nothing itself: the chat bubble is the chat service's own.
   *
   * lib/liveChat.ts measures the bubble and sets the variables below:
   * --chat-lift raises the bubble (and its greeting and chat window), and
   * --chat-right-space / --chat-left-space / --chat-stack-space move the
   * site's own floating buttons out of its way.
   */
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { stripLocale } from '$lib/i18n';
  import { publicSettings } from '$lib/settings';
  import { liveChatConfig, syncLiveChat, widgetForPage } from '$lib/liveChat';

  let mobile = false;
  let mounted = false;

  onMount(() => {
    const query = window.matchMedia('(max-width: 767px)');
    mobile = query.matches;
    const change = (event: MediaQueryListEvent) => (mobile = event.matches);
    query.addEventListener('change', change);
    mounted = true;
    return () => {
      query.removeEventListener('change', change);
      syncLiveChat(null);
    };
  });

  $: config = liveChatConfig($publicSettings);
  $: path = stripLocale($page.url.pathname) || '/';
  $: if (mounted) syncLiveChat(widgetForPage(config, path, mobile));
</script>

<style>
  /*
   * tawk.to fixes its frames with inline !important styles (inset, transform),
   * but not the separate `translate` property, so this raises them without a
   * fight. The open chat on a phone fills the screen (inset: 0) and stays put.
   */
  :global(#min-widget > iframe),
  :global(#message-preview > iframe),
  :global(#max-widget > iframe:not([style*='inset: 0px'])) {
    translate: 0 calc(-1 * var(--chat-lift, 0px));
  }
  /*
   * Chatwoot: its bubble is a normal button and moves the same way. Its chat
   * window rises with it on wider screens; on a phone the window fills the
   * screen and stays put.
   */
  :global(#cw-bubble-holder .woot-widget-bubble) {
    translate: 0 calc(-1 * var(--chat-lift, 0px));
  }
  @media (min-width: 668px) {
    :global(.woot-widget-holder) {
      translate: 0 calc(-1 * var(--chat-lift, 0px));
    }
  }
  /* The open chat window covers the corner: the site's buttons there wait until it closes. */
  :global(html[data-chat-open] .whatsapp-fab),
  :global(html[data-chat-open] .back-to-top-fab) {
    visibility: hidden;
  }
</style>
