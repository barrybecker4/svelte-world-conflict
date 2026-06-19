import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    MOVE: 'move',
    CAPTURE: 'capture',
    CASTLE: 'castle',
    DROP: 'drop',
    VICTORY: 'victory'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const EFFECT = VOLUME_LEVELS.EFFECT;
const VICTORY = VOLUME_LEVELS.VICTORY;

export const SOUND_CONFIGS: Record<SoundType, SoundConfig> = {
    [SOUNDS.MOVE]: {
        type: 'sliding',
        startFreq: 380,
        endFreq: 190,
        volume: EFFECT,
        length: 0.065
    },
    [SOUNDS.CAPTURE]: {
        type: 'note',
        frequencies: [
            { t: 0.00, p: 330, d: 2 },
            { t: 0.00, p: 165, d: 4 },
            { t: 0.04, p: 110, d: 5 }
        ],
        volume: EFFECT * 2.0,
        length: 0.5
    },
    [SOUNDS.CASTLE]: {
        type: 'sliding',
        startFreq: 420,
        endFreq: 200,
        volume: EFFECT * 1.1,
        length: 0.09
    },
    [SOUNDS.DROP]: {
        type: 'sliding',
        startFreq: 290,
        endFreq: 110,
        volume: EFFECT * 1.2,
        length: 0.11
    },
    // Triumphant fanfare: fast rising arpeggio then staggered held chord
    [SOUNDS.VICTORY]: {
        type: 'note',
        frequencies: [
            { t: 0.00, p: 392,  d: 5 },
            { t: 0.11, p: 523,  d: 5 },
            { t: 0.22, p: 659,  d: 5 },
            { t: 0.33, p: 784,  d: 5 },
            { t: 0.50, p: 523,  d: 26 },
            { t: 0.54, p: 659,  d: 26 },
            { t: 0.58, p: 784,  d: 26 },
            { t: 0.62, p: 1047, d: 26 }
        ],
        volume: VICTORY * 0.60,
        length: 2.4
    }
};
