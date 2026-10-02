<script lang="ts">
    import '../app.css';
    import { AppRootLayout, InstallBanner } from 'shared-ui';

    let { children } = $props();
</script>

<div class="app-shell">
    <InstallBanner />
    <AppRootLayout>{@render children()}</AppRootLayout>
</div>

<style>
    .app-shell {
        min-height: 100vh;
        min-height: 100dvh;
        width: 100%;
        box-sizing: border-box;
        background-color: #111827;
        color: #f8fafc;
    }
</style>
