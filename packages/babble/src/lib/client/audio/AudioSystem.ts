import { SOUND_CONFIGS, SOUNDS, type SoundType } from './sounds';
import { createKeypressBuffer } from './keypressBuffer';
import { ConfigDrivenAudioSystem } from 'multiplayer-framework/shared';

export class AudioSystem extends ConfigDrivenAudioSystem<SoundType> {
    constructor() {
        super(SOUND_CONFIGS);
    }

    override async playSound(soundType: SoundType | string): Promise<void> {
        if (soundType === SOUNDS.CLICK) {
            if (!this.getIsEnabled()) return;
            await this.initializeAudio();
            if (!this.audioContext) return;
            this.playBuffer(createKeypressBuffer(this.audioContext, this.getVolume()));
            return;
        }
        return super.playSound(soundType);
    }
}

export const audioSystem = new AudioSystem();
