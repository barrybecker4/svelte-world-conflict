/**
 * Svelte composable for managing audio in Into the Singularity
 */

import { type Writable } from 'svelte/store';
import { useAudio as useSharedAudio, type AudioState } from 'shared-ui';
import { audioSystem } from './AudioSystem';
import { SOUNDS, type SoundType } from './sounds';

const sharedAudioInstance = useSharedAudio({
    audioSystem,
    SOUNDS
});

export const audioState: Writable<AudioState> = sharedAudioInstance.audioState;

export function useAudio() {
    return {
        audioState: sharedAudioInstance.audioState,
        initializeAudio: sharedAudioInstance.initializeAudio,
        toggleAudio: sharedAudioInstance.toggleAudio,
        setVolume: sharedAudioInstance.setVolume,
        playSound: sharedAudioInstance.playSound,
        SOUNDS: sharedAudioInstance.SOUNDS,
        audioSystem: sharedAudioInstance.audioSystem
    };
}
