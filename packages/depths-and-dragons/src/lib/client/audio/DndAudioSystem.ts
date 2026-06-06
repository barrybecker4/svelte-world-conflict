import { BaseAudioSystem } from 'multiplayer-framework/shared';
import { SOUND_CONFIGS, type DndSoundType } from './sounds';

export class DndAudioSystem extends BaseAudioSystem {
    async playSound(sound: string): Promise<void> {
        if (!this.getIsEnabled()) return;

        await this.initializeAudio();

        const config = SOUND_CONFIGS[sound as DndSoundType];
        if (!config) return;
        this.playSoundConfig(config);
    }
}

export const dndAudioSystem = new DndAudioSystem();
