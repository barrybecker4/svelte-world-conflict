<script lang="ts">
    import '../app.css';
    import { page } from '$app/state';
    import { AppRootLayout, InstallBanner } from 'shared-ui';

    let { children } = $props();

    // Not during a match: the banner would shrink the table, and dismissing it moved the top-bar
    // controls (e.g. Resign) under the cursor. Home and lobby still offer the install.
    const showInstallBanner = $derived(!page.url.pathname.startsWith('/game/'));
</script>

<div class="app-shell">
    {#if showInstallBanner}
        <InstallBanner />
    {/if}
    <AppRootLayout class="app-main">{@render children()}</AppRootLayout>
</div>

<style>
    /*
     * Viewport-locked shell so a banner never pushes the full-height game past the window edge.
     * Scrollable pages (home, lobby) overflow inside .app-main instead.
     */
    .app-shell {
        display: flex;
        flex-direction: column;
        width: 100%;
        height: 100dvh;
        overflow: hidden;
        box-sizing: border-box;
    }

    .app-shell :global(.app-main) {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        overflow: auto;
    }
</style>
