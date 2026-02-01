import { type Writable } from 'svelte/store';
import { useAudio as useSharedAudio, type AudioState } from 'shared-ui';
import { logger } from 'multiplayer-framework/shared';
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
    const playAttackSequence = async (): Promise<void> => {
        try {
            await audioSystem.playAttackSequence();
        } catch (error) {
            logger.warn('Failed to play attack sequence:', error);
        }
    };

    const playTimeWarning = async (duration = 3000): Promise<void> => {
        try {
            await audioSystem.playTimeWarning(duration);
        } catch (error) {
            logger.warn('Failed to play time warning:', error);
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
        playAttackSequence,
        playTimeWarning,

        // Sound types for convenience
        SOUNDS: sharedAudioInstance.SOUNDS,

        // Direct access to audio system
        audioSystem: sharedAudioInstance.audioSystem
    };
}
