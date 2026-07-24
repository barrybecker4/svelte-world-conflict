import { SOUND_CONFIGS, SOUNDS, type SoundType } from './sounds';
import { ConfigDrivenAudioSystem, VOLUME_LEVELS } from 'multiplayer-framework/shared';

const HUM_FADE_SEC = 0.14;
const HUM_BASE_GAIN = VOLUME_LEVELS.EFFECT * 0.55;

interface BuildHumNodes {
    oscillators: OscillatorNode[];
    master: GainNode;
    lfo: OscillatorNode;
}

/**
 * Warfront audio: config-driven one-shots plus a looping engineer build hum.
 */
export class AudioSystem extends ConfigDrivenAudioSystem<SoundType> {
    private buildHum: BuildHumNodes | null = null;

    constructor() {
        super(SOUND_CONFIGS, { resumeIfSuspended: true });
    }

    override async playSound(soundType: SoundType | string): Promise<void> {
        if (!this.getIsEnabled()) return;

        if (soundType === SOUNDS.LIGHTNING) {
            await this.initializeAudio();
            if (this.audioContext?.state === 'suspended') {
                try {
                    await this.audioContext.resume();
                } catch {
                    return;
                }
            }
            this.playLightningStrike();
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

    /** Start or stop the sustained engineer construction hum. */
    async setBuildHum(active: boolean): Promise<void> {
        if (active) {
            await this.startBuildHum();
        } else {
            this.stopBuildHum();
        }
    }

    override disable(): void {
        this.stopBuildHum();
        super.disable();
    }

    override cleanup(): void {
        this.stopBuildHum(true);
        super.cleanup();
    }

    private async startBuildHum(): Promise<void> {
        if (this.buildHum || !this.getIsEnabled()) return;

        await this.initializeAudio();
        if (this.audioContext?.state === 'suspended') {
            try {
                await this.audioContext.resume();
            } catch {
                return;
            }
        }

        const ctx = this.audioContext;
        if (!ctx || !this.getIsEnabled()) return;
        if (this.buildHum) return;

        const master = ctx.createGain();
        master.gain.value = 0;
        master.connect(ctx.destination);

        const target = HUM_BASE_GAIN * this.getVolume();
        const now = ctx.currentTime;
        master.gain.linearRampToValueAtTime(target, now + HUM_FADE_SEC);

        // Layered low tones + slight detune → mechanical construction hum.
        const layers: Array<{ freq: number; type: OscillatorType; level: number }> = [
            { freq: 92, type: 'sine', level: 0.5 },
            { freq: 138, type: 'triangle', level: 0.28 },
            { freq: 184.5, type: 'sine', level: 0.16 }
        ];

        const oscillators: OscillatorNode[] = [];
        for (const layer of layers) {
            const osc = ctx.createOscillator();
            osc.type = layer.type;
            osc.frequency.value = layer.freq;
            const gain = ctx.createGain();
            gain.gain.value = layer.level;
            osc.connect(gain);
            gain.connect(master);
            osc.start();
            oscillators.push(osc);
        }

        // Soft tremolo so the hum feels alive rather than a flat drone.
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 5.2;
        const lfoDepth = ctx.createGain();
        lfoDepth.gain.value = target * 0.22;
        lfo.connect(lfoDepth);
        lfoDepth.connect(master.gain);
        lfo.start();

        this.buildHum = { oscillators, master, lfo };
    }

    private stopBuildHum(immediate = false): void {
        const nodes = this.buildHum;
        this.buildHum = null;
        if (!nodes) return;

        // Detach tremolo first so fade-out isn't fighting the LFO.
        try {
            nodes.lfo.disconnect();
        } catch {
            /* already disconnected */
        }

        const ctx = this.audioContext;
        const dispose = () => {
            for (const osc of nodes.oscillators) {
                try {
                    osc.stop();
                    osc.disconnect();
                } catch {
                    /* already stopped */
                }
            }
            try {
                nodes.lfo.stop();
            } catch {
                /* already stopped */
            }
            try {
                nodes.master.disconnect();
            } catch {
                /* already disconnected */
            }
        };

        if (!ctx || immediate) {
            dispose();
            return;
        }

        const now = ctx.currentTime;
        nodes.master.gain.cancelScheduledValues(now);
        nodes.master.gain.setValueAtTime(Math.max(0, nodes.master.gain.value), now);
        nodes.master.gain.linearRampToValueAtTime(0, now + HUM_FADE_SEC);
        const stopAt = now + HUM_FADE_SEC + 0.02;
        for (const osc of nodes.oscillators) {
            try {
                osc.stop(stopAt);
            } catch {
                /* already stopped */
            }
        }
        try {
            nodes.lfo.stop(stopAt);
        } catch {
            /* already stopped */
        }
        window.setTimeout(dispose, (HUM_FADE_SEC + 0.05) * 1000);
    }
}

export const audioSystem = new AudioSystem();
