<script lang="ts">
    import { onMount } from 'svelte';
    import '../app.css';
    import { AppRootLayout } from 'shared-ui';
    import { audioSystem } from '#lib/client/audio/index.js';

    let { children } = $props();

    function handlePointerUnlock(event: PointerEvent) {
        audioSystem.unlockFromPointerEvent(event);
    }

    onMount(() => {
        void audioSystem.enable();
    });
</script>

<svelte:window onpointerdown={handlePointerUnlock} onpointerup={handlePointerUnlock} />

<AppRootLayout>{@render children()}</AppRootLayout>
