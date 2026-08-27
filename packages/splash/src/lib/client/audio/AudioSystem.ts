import { SOUND_CONFIGS, SOUNDS, type SoundType } from './sounds';
import {
    DRAIN_SAMPLE_URL,
    FLOW_SAMPLE_URL,
    SOUND_FILE_VOLUME,
    SPLASH_SAMPLE_URLS
} from './soundFiles';
import {
    createSampleFlowLoop,
    disposeSampleFlowLoop,
    setSampleFlowLoop,
    type SampleFlowLoopNodes
} from './flowLoop';
import { ConfigDrivenAudioSystem, VOLUME_LEVELS } from 'multiplayer-framework/shared';

const FLOW_BASE_GAIN = VOLUME_LEVELS.EFFECT * 0.5;
const SPLASH_MIN_INTERVAL_MS = 140;
const SPLASH_MAX_VOICES = 3;
const PAINT_MIN_INTERVAL_MS = 70;

/**
 * Mixkit sample playback with intensity-scaled rate / filter / gain,
 * plus a looping running-water bed for flow.
 */
export class AudioSystem extends ConfigDrivenAudioSystem<SoundType> {
    private sampleCache = new Map<string, AudioBuffer>();
    private flowLoop: SampleFlowLoopNodes | null = null;
    private wantFlow = false;
    private lastFlowIntensity = 0;
    private lastSplashAt = 0;
    private activeSplashVoices = 0;
    private lastBuildAt = 0;
    private lastDestroyAt = 0;

    constructor() {
        super(SOUND_CONFIGS, { resumeIfSuspended: true });
    }

    private async loadSample(url: string): Promise<AudioBuffer | null> {
        const cached = this.sampleCache.get(url);
        if (cached) return cached;
        if (!this.audioContext) return null;
        try {
            const res = await fetch(url);
            if (!res.ok) return null;
            const decoded = await this.audioContext.decodeAudioData(await res.arrayBuffer());
            this.sampleCache.set(url, decoded);
            return decoded;
        } catch {
            return null;
        }
    }

    /** Prefetch Mixkit water samples after unlock so first splash is not silent. */
    async preloadWaterSamples(): Promise<void> {
        await this.initializeAudio();
        const urls = [...SPLASH_SAMPLE_URLS, FLOW_SAMPLE_URL, DRAIN_SAMPLE_URL];
        await Promise.all(urls.map(url => this.loadSample(url)));
    }

    /** Play a configured sound with volume scaled by intensity in (0, 1]. */
    playScaled(soundType: SoundType, intensity: number): void {
        if (!this.getIsEnabled()) return;
        if (soundType === SOUNDS.SPLASH) {
            void this.playSplashSample(intensity);
            return;
        }
        if (soundType === SOUNDS.FLOW) {
            void this.setFlowIntensity(intensity);
            return;
        }
        if (soundType === SOUNDS.BUILD || soundType === SOUNDS.DESTROY) {
            void this.playPaintStroke(soundType, intensity);
            return;
        }
        void this.playSound(soundType);
    }

    private async playPaintStroke(
        soundType: typeof SOUNDS.BUILD | typeof SOUNDS.DESTROY,
        _intensity: number
    ): Promise<void> {
        const nowMs = performance.now();
        if (soundType === SOUNDS.BUILD) {
            if (nowMs - this.lastBuildAt < PAINT_MIN_INTERVAL_MS) return;
            this.lastBuildAt = nowMs;
        } else {
            if (nowMs - this.lastDestroyAt < PAINT_MIN_INTERVAL_MS) return;
            this.lastDestroyAt = nowMs;
        }
        await this.playSound(soundType);
    }

    override async playSound(soundType: SoundType | string): Promise<void> {
        if (!this.getIsEnabled()) return;
        await this.initializeAudio();
        if (this.audioContext?.state === 'suspended') {
            try {
                await this.audioContext.resume();
            } catch {
                return;
            }
        }

        if (soundType === SOUNDS.SCORE_TICK) {
            await this.playDrainSample();
            return;
        }

        await super.playSound(soundType);
    }

    /**
     * Real splash sample distorted to match impact intensity:
     * quieter/brighter/faster for drips; louder/deeper/slower for globs.
     */
    private async playSplashSample(intensity: number): Promise<void> {
        if (!this.getIsEnabled()) return;
        const nowMs = performance.now();
        if (nowMs - this.lastSplashAt < SPLASH_MIN_INTERVAL_MS) return;
        if (this.activeSplashVoices >= SPLASH_MAX_VOICES) return;

        await this.initializeAudio();
        const ctx = this.audioContext;
        if (!ctx) return;
        if (ctx.state === 'suspended') {
            try {
                await ctx.resume();
            } catch {
                return;
            }
        }

        const scale = Math.max(0.08, Math.min(1, intensity));
        const url = this.pickSplashUrl(scale);
        const buffer = await this.loadSample(url);
        if (!buffer) return;

        this.lastSplashAt = nowMs;
        this.activeSplashVoices += 1;

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        // Small splash → higher pitch; heavy glob → deeper.
        const jitter = (Math.random() * 2 - 1) * 0.05;
        source.playbackRate.value = Math.max(0.7, Math.min(1.35, 1.28 - 0.45 * scale + jitter));

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 4800 - 2800 * scale;
        filter.Q.value = 0.7;

        const gain = ctx.createGain();
        const peak = (SOUND_FILE_VOLUME[SOUNDS.SPLASH] ?? VOLUME_LEVELS.EFFECT) * (0.25 + 0.95 * scale);
        const now = ctx.currentTime;
        // Weak hits: play attack only; strong hits: let more of the sample through.
        const audibleSec = 0.28 + 0.9 * scale;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(peak * this.volume, now + 0.012);
        gain.gain.setValueAtTime(peak * this.volume, now + Math.max(0.05, audibleSec * 0.55));
        gain.gain.linearRampToValueAtTime(0, now + audibleSec);

        source.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        source.start(0);
        source.stop(now + audibleSec + 0.05);
        source.onended = () => {
            this.activeSplashVoices = Math.max(0, this.activeSplashVoices - 1);
            try {
                source.disconnect();
                filter.disconnect();
                gain.disconnect();
            } catch {
                /* already disconnected */
            }
        };
    }

    private pickSplashUrl(intensity: number): string {
        if (intensity < 0.4) return SPLASH_SAMPLE_URLS[0]!;
        if (intensity < 0.75) return SPLASH_SAMPLE_URLS[1]!;
        return SPLASH_SAMPLE_URLS[2]!;
    }

    private async playDrainSample(): Promise<void> {
        const ctx = this.audioContext;
        if (!ctx) return;
        const buffer = await this.loadSample(DRAIN_SAMPLE_URL);
        if (!buffer) {
            await super.playSound(SOUNDS.SCORE_TICK);
            return;
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = 1.15 + (Math.random() * 2 - 1) * 0.04;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 3200;
        filter.Q.value = 0.5;

        const gain = ctx.createGain();
        const peak = (SOUND_FILE_VOLUME[SOUNDS.SCORE_TICK] ?? VOLUME_LEVELS.EFFECT) * this.volume;
        const now = ctx.currentTime;
        // Steal ticks are short — use the flush attack, not the full 3s sample.
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(peak, now + 0.02);
        gain.gain.linearRampToValueAtTime(peak * 0.55, now + 0.35);
        gain.gain.linearRampToValueAtTime(0, now + 0.55);

        source.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        source.start(0);
        source.stop(now + 0.6);
    }

    /** Update continuous flow/ebb bed from mean particle speed intensity. */
    async setFlowIntensity(intensity: number): Promise<void> {
        if (!this.getIsEnabled()) {
            this.stopFlowLoop();
            return;
        }
        this.lastFlowIntensity = Math.max(0, Math.min(1, intensity));
        const audible = this.lastFlowIntensity > 0.04;
        this.wantFlow = audible;
        if (!audible) {
            this.stopFlowLoop();
            return;
        }
        await this.initializeAudio();
        const ctx = this.audioContext;
        if (!ctx || !this.wantFlow) return;
        if (ctx.state === 'suspended') {
            try {
                await ctx.resume();
            } catch {
                return;
            }
        }
        if (!this.wantFlow) return;

        if (!this.flowLoop) {
            const buffer = await this.loadSample(FLOW_SAMPLE_URL);
            if (!buffer || !this.wantFlow || !this.audioContext) return;
            this.flowLoop = createSampleFlowLoop(this.audioContext, buffer, 0);
        }

        const i = this.lastFlowIntensity;
        setSampleFlowLoop(
            ctx,
            this.flowLoop,
            FLOW_BASE_GAIN * i * this.volume,
            0.88 + 0.28 * i,
            1400 + 1600 * i
        );
    }

    stopFlowLoop(): void {
        this.wantFlow = false;
        this.lastFlowIntensity = 0;
        if (!this.flowLoop) return;
        const nodes = this.flowLoop;
        this.flowLoop = null;
        const ctx = this.audioContext;
        if (ctx) {
            setSampleFlowLoop(ctx, nodes, 0, nodes.source.playbackRate.value, 1200);
            setTimeout(() => disposeSampleFlowLoop(nodes), 220);
        } else {
            disposeSampleFlowLoop(nodes);
        }
    }
}

export const audioSystem = new AudioSystem();
