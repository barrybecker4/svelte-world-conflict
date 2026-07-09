import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    GAME_STARTED: 'game-started',
    MATCH_FOUND: 'match-found',
    GAME_OVER: 'game-over'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const CHIME_VOLUME = VOLUME_LEVELS.EFFECT * 1.4;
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
    [SOUNDS.MATCH_FOUND]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 659, d: 2 },
            { t: 0.08, p: 784, d: 2 },
            { t: 0.16, p: 988, d: 3 }
        ],
        volume: CHIME_VOLUME,
        length: 0.35
    },
    [SOUNDS.GAME_OVER]: {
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
    }
};
