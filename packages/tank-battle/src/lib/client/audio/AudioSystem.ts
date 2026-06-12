import { BaseAudioSystem } from 'multiplayer-framework/shared';
import { SOUNDS, SOUND_CONFIGS, type SoundType } from './sounds';

export class AudioSystem extends BaseAudioSystem {
    async playSound(soundType: SoundType | string): Promise<void> {
        if (!this.getIsEnabled()) return;

        await this.initializeAudio();

        if (this.audioContext?.state === 'suspended') {
            try {
                await this.audioContext.resume();
            } catch {
                return;
            }
        }

        const config = SOUND_CONFIGS[soundType as SoundType];
        if (config) {
            this.playSoundConfig(config);
        } else {
            console.warn(`Unknown sound type: ${soundType}`);
        }
    }
}

export const audioSystem = new AudioSystem();
