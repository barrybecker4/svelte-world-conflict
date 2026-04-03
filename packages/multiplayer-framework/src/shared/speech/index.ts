/**
 * Speech (TTS) module - Web Speech API wrapper with presets
 */

export * from './speechTypes';
export {
    speak,
    cancel,
    ensureVoicesLoaded,
    primeSpeechSynthesisFromUserGesture,
    speechLikelyRequiresUserGesture,
    NATURAL_HINTS,
    PLEASANT_FEMALE_NAMES
} from './speechSynthesis';
