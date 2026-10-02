/**
 * Pawn travel, wall placement, and the same victory and defeat fanfares as the other two-player games.
 */

import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    PAWN_MOVE: 'pawn-move',
    WALL: 'wall',
    GAME_WON: 'victory',
    GAME_LOST: 'defeat'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const EFFECT_VOLUME = VOLUME_LEVELS.EFFECT;
const VICTORY_VOLUME = VOLUME_LEVELS.VICTORY;

export const SOUND_CONFIGS: Partial<Record<SoundType, SoundConfig>> = {
    [SOUNDS.PAWN_MOVE]: {
        type: 'sliding',
        startFreq: 520,
        endFreq: 240,
        volume: EFFECT_VOLUME,
        length: 0.08
    },
    [SOUNDS.WALL]: {
        type: 'noise',
        volume: EFFECT_VOLUME * 1.25,
        length: 0.09,
        rumble: 0.72
    },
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
    }
};
