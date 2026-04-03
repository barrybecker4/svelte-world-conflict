/**
 * Speech synthesis (TTS) using the Web Speech API.
 * No npm dependency; uses window.speechSynthesis and SpeechSynthesisUtterance.
 * Safe for SSR: all use guarded by typeof window.
 */

import type { SpeechOptions, VoicePreset } from './speechTypes';

const PRESETS: Record<VoicePreset, { rate: number; pitch: number }> = {
    urgent: { rate: 1.05, pitch: 1.08 },
    pleasant_female: { rate: 0.92, pitch: 1 },
    default: { rate: 0.95, pitch: 1 }
};

function getSynth(): SpeechSynthesis | null {
    if (typeof window === 'undefined') return null;
    return window.speechSynthesis ?? null;
}

/**
 * iOS/iPadOS WebKit often drops `speechSynthesis.speak()` unless it runs synchronously in a user input
 * handler. Call sites that open UI from timers/WebSocket should defer TTS to pointer/tap handlers when true.
 */
export function speechLikelyRequiresUserGesture(): boolean {
    if (typeof navigator === 'undefined') return false;
    if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) return true;
    if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true;
    return false;
}

let voicesCache: SpeechSynthesisVoice[] | null = null;

function loadVoices(): SpeechSynthesisVoice[] {
    const synth = getSynth();
    if (!synth) return [];
    const list = synth.getVoices();
    if (list.length > 0) {
        voicesCache = [...list];
        return voicesCache;
    }
    return voicesCache ?? [];
}

export function ensureVoicesLoaded(): Promise<SpeechSynthesisVoice[]> {
    const cached = loadVoices();
    if (cached.length > 0) return Promise.resolve(cached);
    return new Promise(resolve => {
        if (typeof window === 'undefined') {
            resolve([]);
            return;
        }
        const synth = window.speechSynthesis;
        const onVoicesChanged = () => {
            voicesCache = [...synth.getVoices()];
            synth.removeEventListener('voiceschanged', onVoicesChanged);
            resolve(voicesCache);
        };
        synth.addEventListener('voiceschanged', onVoicesChanged);
        const again = synth.getVoices();
        if (again.length > 0) {
            voicesCache = [...again];
            synth.removeEventListener('voiceschanged', onVoicesChanged);
            resolve(voicesCache);
        }
    });
}

export const NATURAL_HINTS: readonly string[] = ['natural', 'neural', 'enhanced', 'premium', 'wavenet'];
export const PLEASANT_FEMALE_NAMES: readonly string[] = [
    'samantha',
    'karen',
    'victoria',
    'susan',
    'moira',
    'samantha (enhanced)',
    'karen (enhanced)',
    'google us english',
    'microsoft zira'
];

function voiceScoreNatural(name: string): number {
    const lower = name.toLowerCase();
    if (NATURAL_HINTS.some(h => lower.includes(h))) return 10;
    if (PLEASANT_FEMALE_NAMES.some(n => lower.includes(n))) return 8;
    if (lower.includes('female')) return 5;
    return 0;
}

function selectVoice(preset: VoicePreset, voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
    if (voices.length === 0) return null;
    if (preset === 'default') {
        const en = voices.filter(v => v.lang.startsWith('en'));
        const byScore = (en.length ? en : voices)
            .slice()
            .sort((a, b) => voiceScoreNatural(b.name) - voiceScoreNatural(a.name));
        return byScore[0] ?? voices[0];
    }
    if (preset === 'urgent') {
        const en = voices.filter(v => v.lang.startsWith('en'));
        const pool = en.length ? en : voices;
        const byScore = pool.slice().sort((a, b) => voiceScoreNatural(b.name) - voiceScoreNatural(a.name));
        return byScore[0] ?? voices[0];
    }
    if (preset === 'pleasant_female') {
        const en = voices.filter(v => v.lang.startsWith('en'));
        const pool = en.length ? en : voices;
        const preferLocal = speechLikelyRequiresUserGesture();
        const withScores = pool.map(v => ({
            voice: v,
            natural: voiceScoreNatural(v.name),
            female:
                v.name.toLowerCase().includes('female') ||
                PLEASANT_FEMALE_NAMES.some(n => v.name.toLowerCase().includes(n)),
            remote: !v.localService
        }));
        withScores.sort((a, b) => {
            if (a.female !== b.female) return a.female ? -1 : 1;
            if (a.natural !== b.natural) return b.natural - a.natural;
            if (a.remote !== b.remote) {
                if (preferLocal) return a.remote ? 1 : -1;
                return a.remote ? -1 : 1;
            }
            return 0;
        });
        return withScores[0]?.voice ?? pool[0] ?? voices[0];
    }
    return null;
}

export function cancel(): void {
    const synth = getSynth();
    if (synth) synth.cancel();
}

/**
 * Call synchronously from a tap/click handler (e.g. audio unlock). iOS/iPad often leaves
 * `getVoices()` empty until after `voiceschanged`; priming here warms the list for later `speak()` calls.
 */
export function primeSpeechSynthesisFromUserGesture(): void {
    if (typeof window === 'undefined') return;
    const synth = getSynth();
    if (!synth) return;
    loadVoices();
    void ensureVoicesLoaded();
}

export function speak(text: string, options?: SpeechOptions): void {
    if (typeof window === 'undefined' || !text.trim()) return;
    const synth = getSynth();
    if (!synth) return;

    const preset = options?.voicePreset ?? 'default';
    const presetParams = PRESETS[preset];
    const rate = options?.rate ?? presetParams.rate;
    const pitch = options?.pitch ?? presetParams.pitch;
    const volume = Math.max(0, Math.min(1, options?.volume ?? 1));

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = rate;
    utterance.pitch = pitch;
    utterance.volume = volume;

    if (options?.voice) {
        utterance.voice = options.voice;
        synth.speak(utterance);
        return;
    }

    const voices = loadVoices();
    if (voices.length > 0) {
        const voice = selectVoice(preset, voices);
        if (voice) utterance.voice = voice;
    }

    // iOS Safari blocks speechSynthesis.speak() when it runs inside a Promise/async tick (e.g. after
    // voices load). Always enqueue synchronously; default voice is used until the voice list is ready.
    synth.speak(utterance);

    if (voices.length === 0) {
        void ensureVoicesLoaded();
    }
}
