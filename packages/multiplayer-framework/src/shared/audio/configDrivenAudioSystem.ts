import type { SoundConfig } from './audioTypes';
import { BaseAudioSystem, ensurePlaybackAudioSession, type BaseAudioSystemOptions } from './BaseAudioSystem';
import { logger } from '../platform/logger';

export interface ConfigDrivenAudioSystemOptions extends BaseAudioSystemOptions {
    /** Resume a suspended AudioContext before playing (tank-battle / space-war). */
    resumeIfSuspended?: boolean;
}

/**
 * Thin AudioSystem for games whose sounds are a flat SoundType → SoundConfig map.
 */
export class ConfigDrivenAudioSystem<TSound extends string> extends BaseAudioSystem {
    private readonly configs: Partial<Record<TSound, SoundConfig>>;
    private readonly resumeIfSuspended: boolean;

    constructor(configs: Partial<Record<TSound, SoundConfig>>, options?: ConfigDrivenAudioSystemOptions) {
        super(options);
        this.configs = configs;
        this.resumeIfSuspended = options?.resumeIfSuspended ?? false;
    }

    async playSound(soundType: TSound | string): Promise<void> {
        if (!this.getIsEnabled()) return;

        ensurePlaybackAudioSession();
        await this.initializeAudio();

        const needsResume = (state: string | undefined) =>
            state !== undefined && state !== 'running' && state !== 'closed';

        if (needsResume(this.audioContext?.state as string | undefined)) {
            // Prefer the gesture-blessed resume when unlock just ran; otherwise fall back
            // to resume() so SFX can still start once iOS allows it (resumeIfSuspended).
            // iPhone reports "interrupted" after lock/tab switch, not only "suspended".
            if (this.gestureResumePromise) {
                try {
                    await this.gestureResumePromise;
                } catch {
                    return;
                }
            }
            if (this.resumeIfSuspended && needsResume(this.audioContext?.state as string | undefined)) {
                try {
                    await this.audioContext!.resume();
                } catch {
                    return;
                }
            }
            if (needsResume(this.audioContext?.state as string | undefined)) return;
        }

        const config = this.configs[soundType as TSound];
        if (config) {
            this.playSoundConfig(config);
        } else {
            logger.warn(`Unknown sound type: ${soundType}`);
        }
    }
}

export function createConfigDrivenAudioSystem<TSound extends string>(
    configs: Partial<Record<TSound, SoundConfig>>,
    options?: ConfigDrivenAudioSystemOptions
): ConfigDrivenAudioSystem<TSound> {
    return new ConfigDrivenAudioSystem(configs, options);
}
