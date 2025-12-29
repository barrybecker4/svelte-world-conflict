/**
 * Audio system for Galactopoly game
 * Provides board game themed sound effects using Web Audio API synthesis
 */

import { SOUNDS, SOUND_CONFIGS, type SoundType } from './sounds';
import { BaseAudioSystem } from 'multiplayer-framework/shared';

export class AudioSystem extends BaseAudioSystem {
    constructor() {
        super();
    }

    /**
     * Play a sound by type (accepts SoundType or string for compatibility)
     */
    async playSound(soundType: SoundType | string): Promise<void> {
        if (!this.getIsEnabled()) return;

        await this.initializeAudio();

        // Cast to SoundType - AudioSystem will validate
        const config = SOUND_CONFIGS[soundType as SoundType];
        if (config) {
            this.playSoundConfig(config);
        } else {
            console.warn(`Unknown sound type: ${soundType}`);
        }
    }
}

export const audioSystem = new AudioSystem();

