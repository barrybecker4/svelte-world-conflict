<script lang="ts">
    import { onMount } from 'svelte';
    import '../app.css';
    import { AppRootLayout } from 'shared-ui';
    import { attachUiClickSounds } from '#lib/client/audio/index.js';

    let { children } = $props();

    onMount(() => attachUiClickSounds());
</script>

<AppRootLayout>{@render children()}</AppRootLayout>
