/**
 * Types for the speech (TTS) module
 */

export type VoicePreset = 'urgent' | 'pleasant_female' | 'default';

export interface SpeechOptions {
    rate?: number;
    pitch?: number;
    volume?: number;
    voicePreset?: VoicePreset;
}
