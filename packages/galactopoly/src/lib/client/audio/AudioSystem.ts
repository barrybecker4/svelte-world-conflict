/**
 * Audio system for Galactopoly game
 * Provides board game themed sound effects using Web Audio API synthesis
 */

import { SOUNDS, SOUND_CONFIGS, type SoundType } from './sounds';
import { BaseAudioSystem, logger } from 'multiplayer-framework/shared';

export class AudioSystem extends BaseAudioSystem {
    constructor() {
        super();
    }

    /**
     * Play a sound by type
     */
    async playSound(sound: string): Promise<void> {
        if (!this.getIsEnabled()) return;

        await this.initializeAudio();

        const config = SOUND_CONFIGS[sound as SoundType];
        if (!config) {
            throw new Error(`Unknown sound type: ${sound}`);
        }
        this.playSoundConfig(config);
    }
}

export const audioSystem = new AudioSystem();

