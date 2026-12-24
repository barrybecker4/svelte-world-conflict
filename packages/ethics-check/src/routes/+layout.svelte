<script lang="ts">
    import '../app.css';
    import { AppRootLayout } from 'shared-ui';
    import { audioSystem } from '#lib/client/audio/index.js';

    let { children } = $props();

    function handlePointerUnlock(event: PointerEvent) {
        audioSystem.unlockFromPointerEvent(event);
    }
</script>

<svelte:window onpointerdown={handlePointerUnlock} onpointerup={handlePointerUnlock} />

<AppRootLayout>{@render children()}</AppRootLayout>
