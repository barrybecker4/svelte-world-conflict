import { SOUND_CONFIGS, type SoundType } from './sounds';
import { ConfigDrivenAudioSystem } from 'multiplayer-framework/shared';

export class AudioSystem extends ConfigDrivenAudioSystem<SoundType> {
    constructor() {
        super(SOUND_CONFIGS, { resumeIfSuspended: true });
    }
}

export const audioSystem = new AudioSystem();
