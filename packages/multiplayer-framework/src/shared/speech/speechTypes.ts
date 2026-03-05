/**
 * Types for the speech (TTS) module
 */

export type VoicePreset = 'urgent' | 'pleasant_female' | 'default';

export interface SpeechOptions {
    rate?: number;
    pitch?: number;
    volume?: number;
    voicePreset?: VoicePreset;
    /** When set, use this voice instead of preset-based selection. */
    voice?: SpeechSynthesisVoice | null;
}
