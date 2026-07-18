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
        }

        this.playBuffer(buffer);
    }

    /**
     * Unlock AudioContext from a user gesture (tap/click). Must be called synchronously
     * inside the gesture handler for iOS/iPad to allow sound. Creates context if needed.
     *
     * On iOS, a context created outside a user gesture (e.g. in onMount) may not resume
     * reliably even when resume() is called inside a later gesture. We close any stale
     * suspended context and create a fresh one here, inside the gesture window, which
     * iOS honours unconditionally.
     *
     * The Promise returned by resume() is stored so playSound() can await it without
     * making a second resume() call outside the gesture window.
     */
    unlockFromUserGesture(): void {
        if (typeof window === 'undefined') return;
        try {
            // iOS workaround: drop any suspended context created outside a gesture and
            // recreate it now, inside the gesture, so resume() is guaranteed to work.
            if (this.audioContext?.state === 'suspended') {
                this.audioContext.close().catch(() => {});
                this.audioContext = null;
                this.gestureResumePromise = null;
            }
            if (!this.audioContext) {
                this.audioContext = new (
                    window.AudioContext ||
                    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
                )();
            }
            if (this.audioContext.state === 'suspended') {
                this.gestureResumePromise = this.audioContext.resume();
            }
            this.isInitialized = true;
            this.onUserGesture?.();
        } catch (error) {
            console.warn('Could not unlock audio:', error);
        }
    }

    /**
     * Register a one-time listener so the first tap/click anywhere unlocks audio (iOS/iPad).
     */
    private addUnlockListener(): void {
        if (this.unlockListenerAdded || typeof document === 'undefined') return;
        this.unlockListenerAdded = true;
        const unlock = () => this.unlockFromUserGesture();
        document.addEventListener('touchstart', unlock, { once: true, passive: true });
        document.addEventListener('click', unlock, { once: true, passive: true });
    }

    /**
     * Initialize Web Audio API. On iOS/iPad the context starts suspended; we register
     * for the first user gesture to unlock instead of awaiting resume() here.
     * If the context is suspended again (e.g. after tab background), we re-register for the next gesture.
     */
    async initializeAudio(): Promise<void> {
        if (typeof window === 'undefined') return;
        if (this.isInitialized && this.audioContext && this.audioContext.state !== 'suspended') return;

        if (this.audioContext?.state === 'suspended') {
            this.unlockListenerAdded = false;
        }

        try {
            if (!this.audioContext) {
                this.audioContext = new (
                    window.AudioContext ||
                    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
                )();
            }

            this.addUnlockListener();

            if (this.audioContext.state === 'suspended') {
                // If a gesture-triggered resume() is already in flight, await it so the
                // context is running before callers try to play sound. This is the correct
                // iOS path: we must not call a *new* resume() outside the gesture window.
                if (this.gestureResumePromise) {
                    try {
                        await this.gestureResumePromise;
                    } catch {
                        /* ignore */
                    }
                    this.gestureResumePromise = null;
                }
                this.isInitialized = true;
                return;
            }

            await this.audioContext.resume();
            this.isInitialized = true;
        } catch (error) {
            console.warn('Could not initialize audio:', error);
            this.isInitialized = false;
        }
    }

    /**
     * Enable audio. On iOS/iPad, actual unlock happens on first user gesture (see addUnlockListener).
     */
    async enable(): Promise<void> {
        this.isEnabled = true;
        if (!this.isInitialized) {
            await this.initializeAudio();
        }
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
