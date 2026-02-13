/**
 * Audio system for Into the Singularity
 * Tech/singularity themed synthesized sounds via Web Audio API
 */

import { SOUNDS, SOUND_CONFIGS, type SoundType } from './sounds';
import { BaseAudioSystem } from 'multiplayer-framework/shared';

export class AudioSystem extends BaseAudioSystem {
    constructor() {
        super();
    }

    async playSound(soundType: SoundType | string): Promise<void> {
        if (!this.getIsEnabled()) return;

        await this.initializeAudio();

        const config = SOUND_CONFIGS[soundType as SoundType];
        if (config) {
            this.playSoundConfig(config);
        } else {
            console.warn(`Unknown sound type: ${soundType}`);
        }
    }
}

export const audioSystem = new AudioSystem();
