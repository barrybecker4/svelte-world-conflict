import { SOUND_CONFIGS, SOUNDS, type SoundType } from './sounds';
import {
    createBuildHumGraph,
    disposeBuildHumNodes,
    fadeOutBuildHum,
    type BuildHumNodes
} from './buildHumGraph';
import { ConfigDrivenAudioSystem, VOLUME_LEVELS } from 'multiplayer-framework/shared';

const HUM_BASE_GAIN = VOLUME_LEVELS.EFFECT * 0.55;

/**
 * Warfront audio: config-driven one-shots plus a looping engineer build hum.
 */
export class AudioSystem extends ConfigDrivenAudioSystem<SoundType> {
    private buildHum: BuildHumNodes | null = null;
    /** Desired hum state — cancels a late start if stop raced during initializeAudio. */
    private wantHum = false;
    private fadeDisposeTimer: ReturnType<typeof setTimeout> | null = null;

    constructor() {
        super(SOUND_CONFIGS, { resumeIfSuspended: true });
    }

    override async playSound(soundType: SoundType | string): Promise<void> {
        if (!this.getIsEnabled()) return;

        if (
            soundType === SOUNDS.LIGHTNING ||
            soundType === SOUNDS.EXPLOSION ||
            soundType === SOUNDS.EXPLOSION_LARGE
        ) {
            await this.initializeAudio();
            if (this.audioContext?.state === 'suspended') {
                try {
                    await this.audioContext.resume();
                } catch {
                    return;
                }
            }
            if (soundType === SOUNDS.LIGHTNING) this.playLightningStrike();
            else if (soundType === SOUNDS.EXPLOSION_LARGE) this.playExplosionBurst(true);
            else this.playExplosionBurst(false);
            return;
        }

        await super.playSound(soundType);
    }

    /**
     * Layered Storm Colossus strike: bright crack + electric zap + thunder body.
     * A single short noise burst reads as a quiet click.
     */
    private playLightningStrike(): void {
        this.playSoundConfig({
            type: 'noise',
            volume: VOLUME_LEVELS.VICTORY * 1.15,
            length: 0.12,
            rumble: 0.04
        });
        this.playSoundConfig({
            type: 'sliding',
            startFreq: 2200,
            endFreq: 160,
            volume: VOLUME_LEVELS.EFFECT * 1.6,
            length: 0.22
        });
        this.playSoundConfig({
            type: 'noise',
            volume: VOLUME_LEVELS.VICTORY * 1.05,
            length: 0.55,
            rumble: 0.72
        });
    }

    /**
     * Layered blast: brief crack + dark boom body + sub thump.
     * A lone mid-rumble noise burst reads thin / tinny on speakers.
     */
    private playExplosionBurst(large: boolean): void {
        const victory = VOLUME_LEVELS.VICTORY;
        const effect = VOLUME_LEVELS.EFFECT;
        this.playSoundConfig({
            type: 'noise',
            volume: victory * (large ? 0.7 : 0.5),
            length: large ? 0.1 : 0.07,
            rumble: 0.12
        });
        this.playSoundConfig({
            type: 'noise',
            volume: victory * (large ? 1.55 : 1.35),
            length: large ? 1.15 : 0.8,
            rumble: large ? 0.94 : 0.9
        });
        this.playSoundConfig({
            type: 'sliding',
            startFreq: large ? 95 : 130,
            endFreq: large ? 28 : 38,
            volume: effect * (large ? 2.4 : 1.9),
            length: large ? 0.5 : 0.38
        });
    }

    /** Start or stop the sustained engineer construction hum. */
    async setBuildHum(active: boolean): Promise<void> {
        this.wantHum = active;
        if (active) {
            await this.startBuildHum();
        } else {
            this.stopBuildHum();
        }
    }

    override disable(): void {
        this.wantHum = false;
        this.stopBuildHum();
        super.disable();
    }

    override cleanup(): void {
        this.wantHum = false;
        this.stopBuildHum(true);
        super.cleanup();
    }

    private async startBuildHum(): Promise<void> {
        if (this.buildHum || !this.getIsEnabled()) return;

        await this.initializeAudio();
        if (!this.wantHum || !this.getIsEnabled()) return;

        if (this.audioContext?.state === 'suspended') {
            try {
                await this.audioContext.resume();
            } catch {
                return;
            }
        }

        if (!this.wantHum || this.buildHum) return;
        const ctx = this.audioContext;
        if (!ctx) return;

        this.clearFadeDisposeTimer();
        this.buildHum = createBuildHumGraph(ctx, HUM_BASE_GAIN * this.getVolume());
    }

    private stopBuildHum(immediate = false): void {
        this.clearFadeDisposeTimer();
        const nodes = this.buildHum;
        this.buildHum = null;
        if (!nodes) return;

        const ctx = this.audioContext;
        if (!ctx || immediate) {
            disposeBuildHumNodes(nodes);
            return;
        }

        const { disposeAfterMs } = fadeOutBuildHum(ctx, nodes);
        this.fadeDisposeTimer = setTimeout(() => {
            this.fadeDisposeTimer = null;
            disposeBuildHumNodes(nodes);
        }, disposeAfterMs);
    }

    private clearFadeDisposeTimer(): void {
        if (this.fadeDisposeTimer !== null) {
            clearTimeout(this.fadeDisposeTimer);
            this.fadeDisposeTimer = null;
        }
    }
}

export const audioSystem = new AudioSystem();
