import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    GAME_WON: 'victory',
    GAME_LOST: 'defeat',
    MATCH: 'match',
    MISS: 'miss',
    COUNTDOWN_TICK: 'countdown-tick',
    YOUR_TURN: 'your-turn',
    QUESTION: 'question'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const VICTORY_VOLUME = VOLUME_LEVELS.VICTORY;
const TICK_VOLUME = 0.08;
const CUE_VOLUME = VOLUME_LEVELS.EFFECT * 1.15;

export const SOUND_CONFIGS: Partial<Record<SoundType, SoundConfig>> = {
    [SOUNDS.GAME_WON]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 2 },
            { t: 0, p: 659, d: 2 },
            { t: 0, p: 784, d: 3 },
            { t: 0.25, p: 523, d: 2 },
            { t: 0.25, p: 698, d: 2 },
            { t: 0.25, p: 880, d: 3 }
        ],
        volume: VICTORY_VOLUME,
        length: 0.6
    },
    [SOUNDS.GAME_LOST]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 392, d: 3 },
            { t: 0.2, p: 311, d: 2 },
            { t: 0.4, p: 262, d: 1 }
        ],
        volume: VICTORY_VOLUME,
        length: 0.6
    },
    [SOUNDS.MATCH]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 659, d: 2 },
            { t: 0.08, p: 784, d: 2 },
            { t: 0.16, p: 988, d: 3 }
        ],
        volume: VICTORY_VOLUME,
        length: 0.32
    },
    [SOUNDS.MISS]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 494, d: 2 },
            { t: 0.08, p: 392, d: 2 },
            { t: 0.16, p: 294, d: 3 }
        ],
        volume: VICTORY_VOLUME,
        length: 0.32
    },
    [SOUNDS.COUNTDOWN_TICK]: {
        type: 'note',
        frequencies: [{ t: 0, p: 880, d: 0.5 }],
        volume: TICK_VOLUME,
        length: 0.05
    },
    [SOUNDS.YOUR_TURN]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 1.2 },
            { t: 0.1, p: 659, d: 1.5 },
            { t: 0.22, p: 784, d: 2 }
        ],
        volume: CUE_VOLUME,
        length: 0.4
    },
    [SOUNDS.QUESTION]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 740, d: 1.4 },
            { t: 0.12, p: 988, d: 1.8 }
        ],
        volume: CUE_VOLUME,
        length: 0.28
    }
};
