/**
 * Base Audio System for synthesized game sounds
 * Uses Web Audio API to generate sounds procedurally (no audio files needed)
 *
 * This base class provides the core audio engine functionality.
 * Game-specific audio systems can extend or compose with this class.
 */

import type { EnvelopeParams, Note, SoundConfig } from './audioTypes';
import { calculateEnvelope, getEnvelopeDuration } from './envelopeUtils';

export interface BaseAudioSystemOptions {
    /** Optional hook run synchronously inside the first user gesture (e.g. prime speech synthesis on iOS). */
    onUserGesture?: () => void;
}

/**
 * Route Web Audio to the media/"playback" session on Safari so SFX are not
 * silenced by the iPhone Ring/Silent switch (default session is ambient).
 * Must run before constructing AudioContext — routing is fixed at creation.
 */
export function ensurePlaybackAudioSession(): void {
    if (typeof navigator === 'undefined') return;
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (!session) return;
    try {
        session.type = 'playback';
    } catch {
        /* Safari-only API; ignore if assignment is rejected */
    }
}

export class BaseAudioSystem {
    protected audioContext: AudioContext | null = null;
    protected isEnabled: boolean = true;
    protected volume: number = 0.5;
    protected isInitialized: boolean = false;
    private unlockListenerAdded: boolean = false;
    // Stores the Promise returned by audioContext.resume() when called inside a user
    // gesture so that playSound() can await it instead of calling a new resume()
    // outside the gesture window (which iOS rejects silently).
    protected gestureResumePromise: Promise<void> | null = null;
    private readonly onUserGesture?: () => void;

    constructor(options?: BaseAudioSystemOptions) {
        this.onUserGesture = options?.onUserGesture;
    }

    private createAudioContext(): AudioContext {
        ensurePlaybackAudioSession();
        return new (
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        )();
    }

    /**
     * Creates an ADSR buffer for note-based sounds
     */
    createNoteBuffer(frequencies: Note[], volume: number, length: number): AudioBuffer | null {
        if (!this.audioContext) return null;

        const sampleRate = this.audioContext.sampleRate;
        const samples = Math.floor(sampleRate * length);
        const buffer = this.audioContext.createBuffer(1, samples, sampleRate);
        const data = buffer.getChannelData(0);
        const dt = 1 / sampleRate;

        const noteGenerators = frequencies.map(note => {
            const envelope: EnvelopeParams = {
                attackTime: 0.01,
                decayTime: 0.03,
                sustainTime: 0.03 * note.d,
                releaseTime: 0.03 * note.d,
                sustainLevel: 0.7
            };

            return {
                startTime: note.t,
                frequency: note.p,
                envelope,
                totalTime: getEnvelopeDuration(envelope),
                phase: 0
            };
        });

        for (let i = 0; i < samples; i++) {
            const time = i * dt;
            let sample = 0;

            for (const gen of noteGenerators) {
                if (time >= gen.startTime) {
                    const localTime = time - gen.startTime;

                    if (localTime < gen.totalTime) {
                        gen.phase += (2 * Math.PI * gen.frequency) / sampleRate;
                        const sineValue = Math.sin(gen.phase);
                        const envelope = calculateEnvelope(localTime, gen.envelope);
                        sample += sineValue * envelope;
                    }
                }
            }

            data[i] = sample * volume * this.volume;
        }

        return buffer;
    }

    /**
     * Creates a sliding pitch buffer for death/combat/whoosh sounds
     */
    createSlidingBuffer(startFreq: number, endFreq: number, volume: number, length: number): AudioBuffer | null {
        if (!this.audioContext) return null;

        const sampleRate = this.audioContext.sampleRate;
        const samples = Math.floor(sampleRate * length);
        const buffer = this.audioContext.createBuffer(1, samples, sampleRate);
        const data = buffer.getChannelData(0);

        const attackTime = 0.01;
        const decayTime = 0.05;
        const releaseTime = 0.08;
        const sustainTime = Math.max(0, length - attackTime - decayTime - releaseTime);
        const envelopeParams: EnvelopeParams = {
            attackTime,
            decayTime,
            sustainTime,
            releaseTime,
            sustainLevel: 0.6
        };
        const slideTime = length > 0.8 ? Math.min(length * 0.4, 0.65) : Math.min(0.15, length * 0.4);

        let phase = 0;

        for (let i = 0; i < samples; i++) {
            const time = i / sampleRate;
            const slideProgress = Math.min(time / slideTime, 1);
            const currentFreq = startFreq + (endFreq - startFreq) * slideProgress;

            phase += (2 * Math.PI * currentFreq) / sampleRate;
            const sineValue = Math.sin(phase);
            const envelope = calculateEnvelope(time, envelopeParams);

            data[i] = sineValue * envelope * volume * this.volume;
        }

        return buffer;
    }

    /**
     * Creates a filtered noise burst for explosions / debris.
     * `rumble` 0 = bright crack; 1 = dark boom.
     */
    createNoiseBuffer(volume: number, length: number, rumble = 0.65): AudioBuffer | null {
        if (!this.audioContext) return null;

        const sampleRate = this.audioContext.sampleRate;
        const samples = Math.floor(sampleRate * length);
        const buffer = this.audioContext.createBuffer(1, samples, sampleRate);
        const data = buffer.getChannelData(0);

        const attackTime = 0.008;
        const decayTime = Math.max(0.05, length * 0.35);
        const releaseTime = Math.max(0.08, length * 0.45);
        const sustainTime = Math.max(0, length - attackTime - decayTime - releaseTime);
        const envelopeParams: EnvelopeParams = {
            attackTime,
            decayTime,
            sustainTime,
            releaseTime,
            sustainLevel: 0.35
        };

        const clampedRumble = Math.max(0, Math.min(1, rumble));
        const filterCoef = 1 - clampedRumble * 0.92;
        let low = 0;
        let mid = 0;

        for (let i = 0; i < samples; i++) {
            const time = i / sampleRate;
            const white = Math.random() * 2 - 1;
            // Two-pole lowpass so high rumble stays a boom, not hiss.
            low += filterCoef * (white - low);
            mid += filterCoef * (low - mid);
            const envelope = calculateEnvelope(time, envelopeParams);
            data[i] = mid * envelope * volume * this.volume;
        }

        return buffer;
    }

    /**
     * Creates a raspberry / Bronx-cheer: square buzz with rapid amplitude flutter.
     */
    createRaspberryBuffer(
        volume: number,
        length: number,
        frequency = 180,
        flutterRate = 28
    ): AudioBuffer | null {
        if (!this.audioContext) return null;

        const sampleRate = this.audioContext.sampleRate;
        const samples = Math.floor(sampleRate * length);
        const buffer = this.audioContext.createBuffer(1, samples, sampleRate);
        const data = buffer.getChannelData(0);

        const attackTime = 0.012;
        const releaseTime = Math.max(0.05, length * 0.35);
        const sustainTime = Math.max(0, length - attackTime - releaseTime);
        const envelopeParams: EnvelopeParams = {
            attackTime,
            decayTime: 0.02,
            sustainTime,
            releaseTime,
            sustainLevel: 0.85
        };

        let phase = 0;
        const endFreq = frequency * 0.72;

        for (let i = 0; i < samples; i++) {
            const time = i / sampleRate;
            const progress = length > 0 ? time / length : 1;
            const freq = frequency + (endFreq - frequency) * progress;
            phase += (2 * Math.PI * freq) / sampleRate;

            // Soft square with a touch of noise for spit/air.
            const square = Math.sin(phase) > 0 ? 1 : -1;
            const spit = (Math.random() * 2 - 1) * 0.18;
            // Duty-ish flutter: deeper troughs so it reads as a raspberry, not a buzz.
            const flutter = 0.35 + 0.65 * Math.max(0, Math.sin(2 * Math.PI * flutterRate * time));
            const envelope = calculateEnvelope(time, envelopeParams);

            data[i] = (square * 0.82 + spit) * flutter * envelope * volume * this.volume;
        }

        return buffer;
    }

    /**
     * Creates a chewing crunch: dense mid-band crush texture with soft grains.
     * Avoids bright impulsive pops (firecracker / mousetrap). Pure noise, no tones.
     */
    createCrunchBuffer(volume: number, length: number): AudioBuffer | null {
        if (!this.audioContext) return null;

        const sampleRate = this.audioContext.sampleRate;
        const samples = Math.floor(sampleRate * length);
        const buffer = this.audioContext.createBuffer(1, samples, sampleRate);
        const data = buffer.getChannelData(0);

        // Overlapping soft crush grains (chewing), not sparse needle snaps.
        const grains: Array<{ t: number; dur: number; amp: number }> = [];
        let t = 0.008;
        while (t < length * 0.9) {
            grains.push({
                t,
                dur: 0.035 + Math.random() * 0.045,
                amp: 0.35 + Math.random() * 0.35
            });
            t += 0.012 + Math.random() * 0.018;
        }

        let lp = 0;
        let bp = 0;
        let bpPrev = 0;

        for (let i = 0; i < samples; i++) {
            const time = i / sampleRate;
            const progress = length > 0 ? time / length : 1;

            // Soft chew envelope: gentle attack, sustained crush, easy decay.
            let master: number;
            if (progress < 0.12) {
                master = progress / 0.12;
            } else if (progress < 0.55) {
                master = 1;
            } else {
                master = Math.exp(-3.2 * ((progress - 0.55) / 0.45));
            }

            const white = Math.random() * 2 - 1;
            // Heavy low-pass + band emphasis — mid crunch, almost no sparkle.
            lp += 0.14 * (white - lp);
            // Simple band-pass around the flesh-crush band.
            bp += 0.28 * (lp - bp) - 0.12 * bpPrev;
            bpPrev = bp;
            const crush = bp * 1.6 + lp * 0.55;

            // Slow irregular chew pulse (mouth pressure), never a click.
            const chew =
                0.55 +
                0.45 * Math.sin(time * Math.PI * 2 * 14) * Math.sin(time * Math.PI * 2 * 9.3);

            let grain = 0;
            for (const g of grains) {
                if (time < g.t || time >= g.t + g.dur) continue;
                const local = (time - g.t) / g.dur;
                // Raised-cosine grain — soft edges, no transient spike.
                const env = 0.5 - 0.5 * Math.cos(local * Math.PI * 2);
                const shaped = env * env;
                grain += crush * shaped * g.amp;
            }

            // Continuous crushing bed under the grains.
            const bed = crush * chew * (0.35 + 0.25 * (1 - progress));

            // Soft clip so peaks never become firecracker pops.
            let sample = (grain * 0.85 + bed) * master * volume * this.volume * 1.1;
            sample = Math.tanh(sample * 1.4);
            data[i] = sample;
        }

        return buffer;
    }

    /**
     * Play a buffer through the audio context
     */
    playBuffer(buffer: AudioBuffer | null): void {
        if (!buffer || !this.audioContext) return;

        try {
            const source = this.audioContext.createBufferSource();
            source.buffer = buffer;
            source.connect(this.audioContext.destination);
            source.start();
        } catch (e) {
            console.warn('Error playing sound:', e);
        }
    }

    /**
     * Create and play a buffer from a sound configuration
     */
    playSoundConfig(config: SoundConfig): void {
        let buffer: AudioBuffer | null = null;

        if (config.type === 'note') {
            buffer = this.createNoteBuffer(config.frequencies, config.volume, config.length);
        } else if (config.type === 'sliding') {
            buffer = this.createSlidingBuffer(config.startFreq, config.endFreq, config.volume, config.length);
        } else if (config.type === 'noise') {
            buffer = this.createNoiseBuffer(config.volume, config.length, config.rumble);
        } else if (config.type === 'raspberry') {
            buffer = this.createRaspberryBuffer(
                config.volume,
                config.length,
                config.frequency,
                config.flutterRate
            );
        } else if (config.type === 'crunch') {
            buffer = this.createCrunchBuffer(config.volume, config.length);
        }

        this.playBuffer(buffer);
    }

    /**
     * Unlock AudioContext from a user gesture. Must be called synchronously inside an
     * *activation-triggering* event handler for iOS/iPad to allow sound.
     *
     * HTML activation rules (WebKit): `pointerdown` only counts for `pointerType ===
     * "mouse"`; finger/pen need `pointerup` / `touchend` / `click`. Prefer
     * {@link unlockFromPointerEvent} for pointer handlers.
     *
     * On iOS, a context created outside a user gesture may never resume. We therefore:
     * - refuse to create/close contexts when transient activation is not active
     * - close any stale suspended context and create a fresh one inside an activating gesture
     *
     * The Promise returned by resume() is stored so playSound() can await it without
     * making a second resume() call outside the gesture window.
     */
    unlockFromUserGesture(): void {
        if (typeof window === 'undefined') return;
        try {
            if (this.audioContext?.state === 'running') {
                this.isInitialized = true;
                this.onUserGesture?.();
                return;
            }

            // Calling create/close/resume outside transient activation poisons iOS audio
            // (e.g. touch pointerdown, or game-state handlers). Re-arm listeners instead.
            if (!this.hasTransientActivation()) {
                this.unlockListenerAdded = false;
                this.addUnlockListener();
                return;
            }

            // Abandon any prior resume() that may be hung (iOS).
            this.gestureResumePromise = null;

            const state = this.audioContext?.state;
            if (state === 'suspended' || state === 'interrupted') {
                this.audioContext!.close().catch(() => {});
                this.audioContext = null;
            }
            if (!this.audioContext) {
                this.audioContext = this.createAudioContext();
            }
            const liveState = this.audioContext.state as string;
            // Resume before priming: iOS ignores start() on a still-suspended context,
            // and later SFX stay silent unless a gesture-time start actually ran.
            if (liveState === 'suspended' || liveState === 'interrupted') {
                this.gestureResumePromise = this.audioContext.resume().finally(() => {
                    this.gestureResumePromise = null;
                });
            }
            this.primeAudioOutput(this.audioContext);
            this.isInitialized = true;
            this.onUserGesture?.();
        } catch (error) {
            console.warn('Could not unlock audio:', error);
        }
    }

    /** True when the browser reports transient user activation, or the API is missing. */
    private hasTransientActivation(): boolean {
        if (typeof navigator === 'undefined') return true;
        const ua = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
        if (!ua) return true;
        return ua.isActive;
    }

    /**
     * Unlock from a PointerEvent using HTML activation rules: mouse activates on
     * `pointerdown`; touch/pen activate on `pointerup` / `pointercancel`. Safe to wire
     * to down/up/cancel handlers; other event types are ignored.
     */
    unlockFromPointerEvent(e: Pick<PointerEvent, 'type' | 'pointerType'>): void {
        if (e.type === 'pointerdown') {
            if (e.pointerType !== 'mouse') return;
            this.unlockFromUserGesture();
            return;
        }
        if (e.type === 'pointerup' || e.type === 'pointercancel') {
            this.unlockFromUserGesture();
        }
    }

    /**
     * Play a near-silent buffer inside the user-gesture window. Safari often needs an
     * actual start() (not only resume()) before later SFX are audible.
     */
    private primeAudioOutput(ctx: AudioContext): void {
        try {
            const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(ctx.destination);
            source.start(0);
        } catch {
            /* ignore — priming is best-effort */
        }
    }

    /**
     * Register one-shot listeners so the first activating gesture unlocks audio (iOS/iPad).
     *
     * Capture-phase `pointerup` / `touchend` matter for arena play: canvases often
     * preventDefault() on pointerdown, which suppresses the compatibility `click`.
     * Touch `pointerdown` is wired through {@link unlockFromPointerEvent} so it does
     * not create an AudioContext outside WebKit's activation window.
     */
    private addUnlockListener(): void {
        if (this.unlockListenerAdded || typeof document === 'undefined') return;
        this.unlockListenerAdded = true;
        const unlock = () => this.unlockFromUserGesture();
        const unlockPointer = (e: Event) => {
            if (e instanceof PointerEvent) this.unlockFromPointerEvent(e);
        };
        document.addEventListener('pointerdown', unlockPointer, { once: true, capture: true });
        document.addEventListener('pointerup', unlockPointer, { once: true, capture: true });
        document.addEventListener('touchend', unlock, { once: true, passive: true, capture: true });
        document.addEventListener('mouseup', unlock, { once: true, capture: true });
        document.addEventListener('click', unlock, { once: true, passive: true, capture: true });
        document.addEventListener('keydown', unlock, { once: true, capture: true });
    }

    /**
     * Initialize Web Audio API. On iOS/iPad we only register unlock listeners here —
     * AudioContext is created inside {@link unlockFromUserGesture} during activation.
     * If the context is suspended again (e.g. after tab background), we re-register.
     *
     * When called inside an activating gesture (e.g. playSound from a button click),
     * we unlock immediately so turn-based games that never call enable() still get audio
     * on the first tap.
     */
    async initializeAudio(): Promise<void> {
        if (typeof window === 'undefined') return;
        if (this.audioContext?.state === 'running') {
            this.isInitialized = true;
            return;
        }

        const existingState = this.audioContext?.state as string | undefined;
        if (existingState === 'suspended' || existingState === 'interrupted') {
            this.unlockListenerAdded = false;
        }

        try {
            this.addUnlockListener();

            // Same-gesture unlock: first playSound/toggle often runs inside a click with
            // transient activation but before document once-listeners could catch it.
            if (!this.audioContext && this.hasTransientActivation()) {
                this.unlockFromUserGesture();
            }

            if (this.gestureResumePromise) {
                try {
                    await this.gestureResumePromise;
                } catch {
                    /* ignore */
                }
            }

            // Re-read after await — resume may have flipped suspended → running.
            if ((this.audioContext?.state as string | undefined) === 'running') {
                this.isInitialized = true;
            }
        } catch (error) {
            console.warn('Could not initialize audio:', error);
            this.isInitialized = false;
        }
    }

    /**
     * Enable audio. On iOS/iPad, actual unlock happens on first activating gesture.
     */
    async enable(): Promise<void> {
        this.isEnabled = true;
        await this.initializeAudio();
    }

    /**
     * Disable audio
     */
    disable(): void {
        this.isEnabled = false;
    }

    /**
     * Toggle audio on/off
     */
    async toggle(): Promise<boolean> {
        if (this.isEnabled) {
            this.disable();
        } else {
            await this.enable();
        }
        return this.isEnabled;
    }

    /**
     * Set volume (0.0 to 1.0)
     */
    setVolume(volume: number): void {
        this.volume = Math.max(0, Math.min(1, volume));
    }

    /**
     * Get current volume
     */
    getVolume(): number {
        return this.volume;
    }

    /**
     * Check if audio is enabled
     */
    isAudioEnabled(): boolean {
        return this.isEnabled && this.isInitialized;
    }

    /**
     * Check if audio is currently enabled (regardless of initialization)
     */
    getIsEnabled(): boolean {
        return this.isEnabled;
    }

    /**
     * Cleanup audio resources
     */
    cleanup(): void {
        if (this.audioContext) {
            this.audioContext.close();
            this.audioContext = null;
        }
        this.isInitialized = false;
        this.unlockListenerAdded = false;
        this.gestureResumePromise = null;
    }
}
