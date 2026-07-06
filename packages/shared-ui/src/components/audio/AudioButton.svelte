<script lang="ts">
    import { onMount } from 'svelte';
    import IconButton from '../ui/IconButton.svelte';
    import type { AudioSystem } from '../../types';

    interface Props {
        audioSystem: AudioSystem;
        testSound?: string;
    }

    let { audioSystem, testSound }: Props = $props();

    let isEnabled = $state(false);
    let isInitialized = $state(false);

    onMount(async () => {
        // Use getIsEnabled() to get the actual enabled state (defaults to true)
        // rather than isAudioEnabled() which requires initialization
        isEnabled = audioSystem.getIsEnabled?.() ?? audioSystem.isAudioEnabled();
        isInitialized = true;
    });

    async function toggleAudio() {
        try {
            audioSystem.unlockFromUserGesture?.();

            isEnabled = await audioSystem.toggle();

            if (isEnabled && testSound) {
                await audioSystem.playSound(testSound);
            }
        } catch (error) {
            console.warn('Error toggling audio:', error);
        }
    }
</script>

<IconButton title={isEnabled ? 'Mute Audio' : 'Enable Audio'} onclick={toggleAudio} disabled={!isInitialized}>
    {#if isEnabled}🔊{:else}🔇{/if}
</IconButton>
