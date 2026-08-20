import { SOUND_CONFIGS, type SoundType } from './sounds';
import { ConfigDrivenAudioSystem } from 'multiplayer-framework/shared';
import type { SoundConfig } from 'multiplayer-framework/shared';

export class AudioSystem extends ConfigDrivenAudioSystem<SoundType> {
    constructor() {
        super(SOUND_CONFIGS, { resumeIfSuspended: true });
    }

    /** Play a configured sound with volume scaled by intensity in (0, 1]. */
    playScaled(soundType: SoundType, intensity: number): void {
        if (!this.getIsEnabled()) return;
        const config = SOUND_CONFIGS[soundType];
        if (!config) return;
        const scale = Math.max(0.05, Math.min(1, intensity));
        const scaled: SoundConfig = { ...config, volume: config.volume * scale };
        void this.initializeAudio().then(() => {
            if (this.audioContext?.state === 'suspended') {
                const resume = this.gestureResumePromise ?? this.audioContext.resume();
                void resume.then(() => {
                    if (this.audioContext?.state !== 'suspended') {
                        this.playSoundConfig(scaled);
                    }
                });
                return;
            }
            this.playSoundConfig(scaled);
        });
    }
}

export const audioSystem = new AudioSystem();
