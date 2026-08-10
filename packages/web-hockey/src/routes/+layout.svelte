<script lang="ts">
    import '../app.css';
    import { AppRootLayout, InstallBanner } from 'shared-ui';

    let { children } = $props();
</script>

<InstallBanner />
<AppRootLayout>{@render children()}</AppRootLayout>
