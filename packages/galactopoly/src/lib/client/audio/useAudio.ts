/**
 * Svelte composable for managing audio in Galactopoly
 */

import { writable, type Writable } from 'svelte/store';
import { audioSystem } from './AudioSystem';
import { SOUNDS, type SoundType } from './sounds';

interface AudioState {
    isEnabled: boolean;
    volume: number;
    isInitialized: boolean;
}

export const audioState: Writable<AudioState> = writable({
    isEnabled: false,
    volume: 0.5,
    isInitialized: false
});

/**
 * Composable for managing audio in Svelte components
 */
export function useAudio() {

    const initializeAudio = async () => {
        try {
            const isEnabled = audioSystem.isAudioEnabled();
            const volume = audioSystem.getVolume();

            audioState.update(state => ({
                ...state,
                isEnabled,
                volume,
                isInitialized: true
            }));
        } catch (error) {
            console.warn('Failed to initialize audio state:', error);
        }
    };

    const toggleAudio = async (): Promise<boolean> => {
        try {
            const newState = await audioSystem.toggle();

            audioState.update(state => ({
                ...state,
                isEnabled: newState
            }));

            // Play confirmation sound
            if (newState) {
                setTimeout(() => playSound(SOUNDS.CLICK), 100);
            }

            return newState;
        } catch (error) {
            console.warn('Failed to toggle audio:', error);
            return false;
        }
    };

    const setVolume = (volume: number): void => {
        const clampedVolume = Math.max(0, Math.min(1, volume));
        audioSystem.setVolume(clampedVolume);

        audioState.update(state => ({
            ...state,
            volume: clampedVolume
        }));
    };

    const playSound = async (soundType: SoundType): Promise<void> => {
        try {
            await audioSystem.playSound(soundType);
        } catch (error) {
            console.warn(`Failed to play sound ${soundType}:`, error);
        }
    };

    return {
        // State
        audioState,

        // Actions
        initializeAudio,
        toggleAudio,
        setVolume,

        // Sound playback
        playSound,

        // Sound types for convenience
        SOUNDS,

        // Direct access to audio system
        audioSystem
    };
}

