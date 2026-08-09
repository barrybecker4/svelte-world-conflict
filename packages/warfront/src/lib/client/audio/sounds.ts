import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    FIRE: 'fire',
    LIGHTNING: 'lightning',
    ARTILLERY: 'artillery',
    EXPLOSION: 'explosion',
    EXPLOSION_LARGE: 'explosionLarge',
    PLACE: 'place',
    BUILD_COMPLETE: 'buildComplete',
    UNIT_READY: 'unitReady',
    QUEUE: 'queue',
    RESEARCH_START: 'researchStart',
    RESEARCH_COMPLETE: 'researchComplete',
    WARNING: 'warning',
    VICTORY: 'victory',
    DEFEAT: 'defeat',
    CLICK: 'click'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const EFFECT_VOLUME = VOLUME_LEVELS.EFFECT;
const VICTORY_VOLUME = VOLUME_LEVELS.VICTORY;

export const SOUND_CONFIGS: Partial<Record<SoundType, SoundConfig>> = {
    [SOUNDS.FIRE]: {
        type: 'sliding',
        startFreq: 900,
        endFreq: 300,
        volume: EFFECT_VOLUME * 0.5,
        length: 0.05
    },
    /**
     * Storm Colossus bolt — thunder body used as a fallback single-shot.
     * AudioSystem layers a bright crack + zap on top for the full strike.
     */
    [SOUNDS.LIGHTNING]: {
        type: 'noise',
        volume: VICTORY_VOLUME * 0.95,
        length: 0.55,
        rumble: 0.68
    },
    [SOUNDS.ARTILLERY]: {
        type: 'sliding',
        startFreq: 300,
        endFreq: 90,
        volume: EFFECT_VOLUME * 0.8,
        length: 0.25
    },
    /** Fallback single-shot; AudioSystem layers crack + boom + thump instead. */
    [SOUNDS.EXPLOSION]: {
        type: 'noise',
        volume: VICTORY_VOLUME * 1.35,
        length: 0.8,
        rumble: 0.9
    },
    [SOUNDS.EXPLOSION_LARGE]: {
        type: 'noise',
        volume: VICTORY_VOLUME * 1.55,
        length: 1.15,
        rumble: 0.94
    },
    [SOUNDS.PLACE]: {
        type: 'sliding',
        startFreq: 220,
        endFreq: 480,
        volume: EFFECT_VOLUME * 0.55,
        length: 0.12
    },
    [SOUNDS.BUILD_COMPLETE]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 0.8 },
            { t: 0.1, p: 784, d: 1.2 }
        ],
        volume: EFFECT_VOLUME * 0.7,
        length: 0.3
    },
    [SOUNDS.UNIT_READY]: {
        type: 'note',
        frequencies: [{ t: 0, p: 660, d: 0.8 }],
        volume: EFFECT_VOLUME * 0.45,
        length: 0.12
    },
    [SOUNDS.QUEUE]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 520, d: 0.5 },
            { t: 0.06, p: 690, d: 0.6 }
        ],
        volume: EFFECT_VOLUME * 0.35,
        length: 0.14
    },
    [SOUNDS.RESEARCH_START]: {
        type: 'sliding',
        startFreq: 360,
        endFreq: 620,
        volume: EFFECT_VOLUME * 0.4,
        length: 0.18
    },
    [SOUNDS.RESEARCH_COMPLETE]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 587, d: 1 },
            { t: 0.12, p: 740, d: 1 },
            { t: 0.24, p: 988, d: 1.6 }
        ],
        volume: EFFECT_VOLUME * 0.8,
        length: 0.5
    },
    [SOUNDS.WARNING]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 440, d: 0.8 },
            { t: 0.2, p: 330, d: 0.8 }
        ],
        volume: EFFECT_VOLUME * 0.7,
        length: 0.4
    },
    [SOUNDS.VICTORY]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 440, d: 1.5 },
            { t: 0.12, p: 554, d: 1.5 },
            { t: 0.24, p: 659, d: 2 },
            { t: 0.4, p: 523, d: 1 },
            { t: 0.4, p: 659, d: 2 },
            { t: 0.4, p: 784, d: 3 }
        ],
        volume: VICTORY_VOLUME,
        length: 0.85
    },
    [SOUNDS.DEFEAT]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 392, d: 1.6 },
            { t: 0.25, p: 330, d: 1.6 },
            { t: 0.5, p: 262, d: 2.4 }
        ],
        volume: VICTORY_VOLUME * 0.9,
        length: 1
    },
    [SOUNDS.CLICK]: {
        type: 'note',
        frequencies: [{ t: 0, p: 880, d: 0.5 }],
        volume: VOLUME_LEVELS.UI,
        length: 0.08
    }
};
