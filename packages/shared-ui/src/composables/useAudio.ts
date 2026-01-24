/**
 * Shared composable for managing audio in Svelte components
 * Provides a generic implementation that can be used by any game
 */

import { writable, type Writable } from 'svelte/store';

export interface AudioState {
    isEnabled: boolean;
    volume: number;
    isInitialized: boolean;
}

export interface UseAudioOptions<T extends Record<string, string>> {
    /** Audio system instance that implements BaseAudioSystem interface */
    audioSystem: {
        isAudioEnabled: () => boolean;
        getVolume: () => number;
        toggle: () => Promise<boolean>;
        setVolume: (volume: number) => void;
        playSound: (soundType: string | any) => Promise<void>;
        [key: string]: any; // Allow additional methods for game-specific functionality
    };
    /** Sound constants object (e.g., SOUNDS) */
    SOUNDS: T;
}

/**
 * Composable for managing audio in Svelte components
 * 
 * @param options - Configuration object with audioSystem and SOUNDS
 * @returns Audio management functions and state
 */
export function useAudio<T extends Record<string, string>>(
    options: UseAudioOptions<T>
) {
    const { audioSystem, SOUNDS } = options;

    const audioState: Writable<AudioState> = writable({
        isEnabled: false,
        volume: 0.5,
        isInitialized: false
    });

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
                setTimeout(() => playSound(SOUNDS.CLICK as T[keyof T]), 100);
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

    const playSound = async (soundType: T[keyof T]): Promise<void> => {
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
