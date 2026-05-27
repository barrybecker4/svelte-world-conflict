import { SOUNDS, SOUND_CONFIGS, type SoundType } from './sounds';
import { BaseAudioSystem, logger } from 'multiplayer-framework/shared';

export class AudioSystem extends BaseAudioSystem {
    async playSound(soundType: SoundType): Promise<void> {
        if (!this.getIsEnabled()) return;

        await this.initializeAudio();

        const config = SOUND_CONFIGS[soundType];
        if (config) {
            this.playSoundConfig(config);
        } else {
            logger.warn(`Unknown sound type: ${soundType}`);
        }
    }
}

export const audioSystem = new AudioSystem();
