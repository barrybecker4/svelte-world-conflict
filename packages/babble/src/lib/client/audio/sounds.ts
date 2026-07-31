import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    CLICK: 'click',
    TILE_PLACE: 'tile-place',
    GAME_STARTED: 'game-started',
    YOUR_TURN: 'your-turn',
    COUNTDOWN_TICK: 'countdown-tick',
    TIME_UP: 'time-up',
    SCORE_POP: 'score-pop'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const TICK_VOLUME = 0.08;
const TILE_PLACE_VOLUME = VOLUME_LEVELS.UI * 1.15;
const CHIME_VOLUME = VOLUME_LEVELS.EFFECT * 1.4;
const BUZZER_VOLUME = VOLUME_LEVELS.EFFECT * 1.4;
const TURN_VOLUME = VOLUME_LEVELS.EFFECT * 1.1;

export const SOUND_CONFIGS: Partial<Record<SoundType, SoundConfig>> = {
    // CLICK is synthesized in AudioSystem (IBM Model M–style keypress).
    // Heavy tile sliding into a square: brief ker, then lower chunk.
    [SOUNDS.TILE_PLACE]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 155, d: 1.1 },
            { t: 0.05, p: 68, d: 2.4 }
        ],
        volume: TILE_PLACE_VOLUME,
        length: 0.16
    },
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
    [SOUNDS.YOUR_TURN]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 1.2 },
            { t: 0.1, p: 659, d: 1.5 },
            { t: 0.22, p: 784, d: 2 }
        ],
        volume: TURN_VOLUME,
        length: 0.4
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
    // Short celebratory arpeggio when +N floats and the score increments.
    [SOUNDS.SCORE_POP]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 659, d: 1.4 },
            { t: 0.07, p: 784, d: 1.6 },
            { t: 0.14, p: 988, d: 2.2 }
        ],
        volume: CHIME_VOLUME,
        length: 0.35
    }
};
