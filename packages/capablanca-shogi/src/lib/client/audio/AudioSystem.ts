import { BaseAudioSystem } from 'multiplayer-framework/shared';
import { SOUND_CONFIGS, type SoundType } from './sounds';

export class AudioSystem extends BaseAudioSystem {
    async playSound(soundType: SoundType): Promise<void> {
        if (!this.getIsEnabled()) return;
        await this.initializeAudio();
        if (this.audioContext?.state === 'suspended') {
            try { await this.audioContext.resume(); } catch { return; }
        }
        const config = SOUND_CONFIGS[soundType];
        if (config) this.playSoundConfig(config);
    }
}

export const audioSystem = new AudioSystem();
