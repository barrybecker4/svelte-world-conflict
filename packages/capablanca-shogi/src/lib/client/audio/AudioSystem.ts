import { BaseAudioSystem } from 'multiplayer-framework/shared';
import { SOUND_CONFIGS, type SoundType } from './sounds';

export class AudioSystem extends BaseAudioSystem {
    async playSound(soundType: SoundType | string): Promise<void> {
        if (!this.getIsEnabled()) return;

        // Fast path: context already running (most calls after the first gesture).
        if (this.audioContext?.state === 'running') {
            const config = SOUND_CONFIGS[soundType as SoundType];
            if (config) this.playSoundConfig(config);
            return;
        }

        // iOS requires resume() to be called synchronously inside a user gesture.
        // unlockFromUserGesture() does that and stores the resulting Promise here.
        // Awaiting that same Promise (rather than calling a new resume()) is safe
        // because the gesture-blessed operation is already in flight.
        if (this.gestureResumePromise) {
            try {
                await this.gestureResumePromise;
            } catch {
                return;
            }
        }

        // Re-read state after the async wait (TypeScript can't narrow across await)
        const state = this.audioContext?.state as string | undefined;
        if (state !== 'running') return;

        const config = SOUND_CONFIGS[soundType as SoundType];
        if (config) this.playSoundConfig(config);
    }
}

export const audioSystem = new AudioSystem();
