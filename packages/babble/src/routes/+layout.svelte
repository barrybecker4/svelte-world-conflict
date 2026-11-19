<script lang="ts">
    import '../app.css';
    import { AppRootLayout } from 'shared-ui';
    import { audioSystem, SOUNDS, playSoundSafe } from '#lib/client/audio/index.js';

    let { children } = $props();

    function handleUiButtonPointerDown(event: PointerEvent) {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        const target = event.target;
        if (!(target instanceof Element)) return;
        const btn = target.closest('button');
        if (
            !btn ||
            btn.disabled ||
            btn.hasAttribute('data-no-ui-click-sound') ||
            btn.classList.contains('btn-disabled') ||
            btn.classList.contains('btn-loading') ||
            btn.classList.contains('icon-btn-disabled')
        ) {
            return;
        }
        audioSystem.unlockFromUserGesture();
        playSoundSafe(audioSystem, SOUNDS.CLICK);
    }
</script>

<svelte:window onpointerdown={handleUiButtonPointerDown} />

<AppRootLayout>{@render children()}</AppRootLayout>
