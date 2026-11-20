<script lang="ts">
    import '../app.css';
    import { AppRootLayout, InstallBanner } from 'shared-ui';
    import HatchDefs from '#lib/components/HatchDefs.svelte';

    let { children } = $props();
</script>

<HatchDefs />
<InstallBanner />
<AppRootLayout>{@render children()}</AppRootLayout>
