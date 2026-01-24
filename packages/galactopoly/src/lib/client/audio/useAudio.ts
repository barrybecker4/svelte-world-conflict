/**
 * Svelte composable for managing audio in Galactopoly
 */

import { type Writable } from 'svelte/store';
import { useAudio as useSharedAudio, type AudioState } from 'shared-ui';
import { audioSystem } from './AudioSystem';
import { SOUNDS, type SoundType } from './sounds';

// Create shared audio instance once at module level
const sharedAudioInstance = useSharedAudio({
    audioSystem,
    SOUNDS
});

// Export audioState for backward compatibility
export const audioState: Writable<AudioState> = sharedAudioInstance.audioState;

/**
 * Composable for managing audio in Svelte components
 */
export function useAudio() {
    return {
        // State
        audioState: sharedAudioInstance.audioState,

        // Actions
        initializeAudio: sharedAudioInstance.initializeAudio,
        toggleAudio: sharedAudioInstance.toggleAudio,
        setVolume: sharedAudioInstance.setVolume,

        // Sound playback
        playSound: sharedAudioInstance.playSound,

        // Sound types for convenience
        SOUNDS: sharedAudioInstance.SOUNDS,

        // Direct access to audio system
        audioSystem: sharedAudioInstance.audioSystem
    };
}

