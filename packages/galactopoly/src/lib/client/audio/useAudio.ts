/**
 * Svelte composable for managing audio in Galactopoly
 */

import { useAudio as useSharedAudio } from 'shared-ui';
import { audioSystem } from './AudioSystem';
import { SOUNDS } from './sounds';

// Create shared audio instance once at module level
const sharedAudioInstance = useSharedAudio({
    audioSystem,
    SOUNDS
});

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

