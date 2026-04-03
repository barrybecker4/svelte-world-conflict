/**
 * Speech (TTS) module - Web Speech API wrapper with presets
 */

export * from './speechTypes';
export {
    speak,
    cancel,
    ensureVoicesLoaded,
    primeSpeechSynthesisFromUserGesture,
    NATURAL_HINTS,
    PLEASANT_FEMALE_NAMES
} from './speechSynthesis';
