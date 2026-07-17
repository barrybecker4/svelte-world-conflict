import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    PHASER: 'phaser',
    PHOTON: 'photon',
    EXPLOSION: 'explosion',
    HIT: 'hit',
    HYPERSPACE: 'hyperspace',
    WARNING: 'warning',
    VICTORY: 'victory',
    CLICK: 'click'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const EFFECT_VOLUME = VOLUME_LEVELS.EFFECT;
const VICTORY_VOLUME = VOLUME_LEVELS.VICTORY;

export const SOUND_CONFIGS: Partial<Record<SoundType, SoundConfig>> = {
    [SOUNDS.PHASER]: {
        type: 'sliding',
        startFreq: 1200,
        endFreq: 400,
        volume: EFFECT_VOLUME,
        length: 0.06
    },
    [SOUNDS.PHOTON]: {
        type: 'sliding',
        startFreq: 600,
        endFreq: 200,
        volume: EFFECT_VOLUME,
        length: 0.12
    },
    [SOUNDS.EXPLOSION]: {
        type: 'sliding',
        startFreq: 200,
        endFreq: 28,
        volume: VICTORY_VOLUME * 1.5,
        length: 1.0
    },
    [SOUNDS.HIT]: {
        type: 'sliding',
        startFreq: 360,
        endFreq: 65,
        volume: EFFECT_VOLUME * 1.1,
        length: 0.18
    },
    [SOUNDS.HYPERSPACE]: {
        type: 'sliding',
        startFreq: 80,
        endFreq: 2000,
        volume: EFFECT_VOLUME * 0.9,
        length: 0.4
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
            // Ascending fanfare
            { t: 0, p: 440, d: 1.5 },
            { t: 0.12, p: 554, d: 1.5 },
            { t: 0.24, p: 659, d: 2 },
            // Resolving chord
            { t: 0.4, p: 523, d: 1 },
            { t: 0.4, p: 659, d: 2 },
            { t: 0.4, p: 784, d: 3 }
        ],
        volume: VICTORY_VOLUME,
        length: 0.85
    },
    [SOUNDS.CLICK]: {
        type: 'note',
        frequencies: [{ t: 0, p: 880, d: 0.5 }],
        volume: VOLUME_LEVELS.UI,
        length: 0.08
    }
};
