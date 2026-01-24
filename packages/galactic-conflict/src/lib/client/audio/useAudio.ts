/**
 * Svelte composable for managing audio in Galactic Conflict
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
 * Extends the shared useAudio with game-specific methods
 */
export function useAudio() {
    const playBattleStart = async (): Promise<void> => {
        try {
            await audioSystem.playBattleStart();
        } catch (error) {
            console.warn('Failed to play battle start:', error);
        }
    };

    const playShipDestroyed = async (): Promise<void> => {
        try {
            await audioSystem.playShipDestroyed();
        } catch (error) {
            console.warn('Failed to play ship destroyed:', error);
        }
    };

    const playConquest = async (): Promise<void> => {
        try {
            await audioSystem.playConquest();
        } catch (error) {
            console.warn('Failed to play conquest:', error);
        }
    };

    return {
        // State
        audioState: sharedAudioInstance.audioState,

        // Actions
        initializeAudio: sharedAudioInstance.initializeAudio,
        toggleAudio: sharedAudioInstance.toggleAudio,
        setVolume: sharedAudioInstance.setVolume,

        // Sound playback
        playSound: sharedAudioInstance.playSound,
        playBattleStart,
        playShipDestroyed,
        playConquest,

        // Sound types for convenience
        SOUNDS: sharedAudioInstance.SOUNDS,

        // Direct access to audio system
        audioSystem: sharedAudioInstance.audioSystem
    };
}
