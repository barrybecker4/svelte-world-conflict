<script lang="ts">
    import '../app.css';
    import { AppRootLayout, InstallBanner } from 'shared-ui';

    let { children } = $props();
</script>

<div class="app-shell">
    <InstallBanner />
    <AppRootLayout class="app-main">{@render children()}</AppRootLayout>
</div>

<style>
    /*
     * Viewport-locked shell so InstallBanner takes its own row instead of pushing
     * the full-height game (and its bottom controls) past the window edge.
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
