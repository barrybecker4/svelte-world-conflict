import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    VICTORY: 'victory',
    CLICK: 'click',
    SCORE_TICK: 'score_tick'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const VICTORY_VOLUME = VOLUME_LEVELS.VICTORY;

export const SOUND_CONFIGS: Partial<Record<SoundType, SoundConfig>> = {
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
    [SOUNDS.CLICK]: {
        type: 'note',
        frequencies: [{ t: 0, p: 880, d: 0.5 }],
        volume: VOLUME_LEVELS.UI,
        length: 0.08
    },
    [SOUNDS.SCORE_TICK]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 660, d: 0.8 },
            { t: 0.04, p: 880, d: 1.1 }
        ],
        volume: VOLUME_LEVELS.EFFECT,
        length: 0.16
    }
};
