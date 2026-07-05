import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    GAME_STARTED: 'game-started',
    COUNTDOWN_TICK: 'countdown-tick',
    TIME_UP: 'time-up',
    PUZZLE_COMPLETE: 'puzzle-complete',
    GAME_WON: 'game-won',
    GAME_LOST: 'game-lost'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const TICK_VOLUME = 0.08;
const CHIME_VOLUME = VOLUME_LEVELS.EFFECT * 1.4;
const BUZZER_VOLUME = VOLUME_LEVELS.EFFECT * 1.4;
const VICTORY_VOLUME = VOLUME_LEVELS.VICTORY;

export const SOUND_CONFIGS: Partial<Record<SoundType, SoundConfig>> = {
    [SOUNDS.GAME_STARTED]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 2 },
            { t: 0.1, p: 659, d: 2 },
            { t: 0.2, p: 784, d: 2.5 },
            { t: 0.35, p: 1047, d: 3 }
        ],
        volume: CHIME_VOLUME,
        length: 0.55
    },
    [SOUNDS.COUNTDOWN_TICK]: {
        type: 'note',
        frequencies: [{ t: 0, p: 440, d: 0.5 }],
        volume: TICK_VOLUME,
        length: 0.05
    },
    [SOUNDS.TIME_UP]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 452, d: 2 },
            { t: 0.1, p: 339, d: 2 },
            { t: 0.2, p: 452, d: 2 },
            { t: 0.3, p: 309, d: 2 }
        ],
        volume: BUZZER_VOLUME,
        length: 0.5
    },
    [SOUNDS.PUZZLE_COMPLETE]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 5 },
            { t: 0.12, p: 659, d: 5 },
            { t: 0.24, p: 784, d: 5 },
            { t: 0.4, p: 523, d: 26 },
            { t: 0.44, p: 659, d: 26 },
            { t: 0.48, p: 784, d: 26 }
        ],
        volume: VICTORY_VOLUME * 0.65,
        length: 1.2
    },
    [SOUNDS.GAME_WON]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 392, d: 5 },
            { t: 0.11, p: 523, d: 5 },
            { t: 0.22, p: 659, d: 5 },
            { t: 0.33, p: 784, d: 5 },
            { t: 0.5, p: 523, d: 26 },
            { t: 0.54, p: 659, d: 26 },
            { t: 0.58, p: 784, d: 26 },
            { t: 0.62, p: 1047, d: 26 }
        ],
        volume: VICTORY_VOLUME * 0.6,
        length: 2.0
    },
    [SOUNDS.GAME_LOST]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 392, d: 3 },
            { t: 0.2, p: 311, d: 2 },
            { t: 0.4, p: 262, d: 1 }
        ],
        volume: VICTORY_VOLUME * 0.55,
        length: 0.6
    }
};
