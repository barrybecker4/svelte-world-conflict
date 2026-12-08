/**
 * Sound definitions for Q-Day (synthesized; no sample files).
 */

import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    GAME_WON: 'victory',
    GAME_LOST: 'defeat',
    MIGRATE: 'migrate',
    READY: 'ready'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const VICTORY_VOLUME = VOLUME_LEVELS.VICTORY;
const UI_VOLUME = VOLUME_LEVELS.UI;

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
    [SOUNDS.MIGRATE]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 440, d: 1 },
            { t: 0.06, p: 660, d: 2 }
        ],
        volume: UI_VOLUME,
        length: 0.18
    },
    [SOUNDS.READY]: {
        type: 'note',
        frequencies: [{ t: 0, p: 784, d: 1.5 }],
        volume: UI_VOLUME,
        length: 0.12
    }
};
