import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    DICE_ROLL: 'dice-roll',
    DICE_DAMAGE: 'dice-damage',
    DICE_CRIT: 'dice-crit',
    DICE_FUMBLE: 'dice-fumble',
    LEVEL_UP: 'level-up'
} as const;

export type DndSoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const EFFECT = VOLUME_LEVELS.EFFECT;

export const SOUND_CONFIGS: Record<DndSoundType, SoundConfig> = {
    [SOUNDS.DICE_ROLL]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 280, d: 0.7 },
            { t: 0.04, p: 320, d: 0.8 },
            { t: 0.09, p: 260, d: 0.9 },
            { t: 0.14, p: 340, d: 1 }
        ],
        volume: EFFECT * 0.85,
        length: 0.22
    },
    [SOUNDS.DICE_DAMAGE]: {
        type: 'sliding',
        startFreq: 180,
        endFreq: 90,
        volume: EFFECT * 0.7,
        length: 0.14
    },
    [SOUNDS.DICE_CRIT]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 1 },
            { t: 0.08, p: 784, d: 1.2 },
            { t: 0.16, p: 988, d: 1.4 }
        ],
        volume: EFFECT,
        length: 0.35
    },
    [SOUNDS.DICE_FUMBLE]: {
        type: 'sliding',
        startFreq: 220,
        endFreq: 55,
        volume: EFFECT * 0.75,
        length: 0.28
    },
    [SOUNDS.LEVEL_UP]: {
        type: 'note',
        frequencies: [
            { t: 0.00, p: 392.00, d: 0.8 },
            { t: 0.10, p: 523.25, d: 0.9 },
            { t: 0.20, p: 659.25, d: 1.0 },
            { t: 0.30, p: 783.99, d: 1.1 },
            { t: 0.46, p: 1046.50, d: 2.5 }
        ],
        volume: VOLUME_LEVELS.VICTORY,
        length: 1.4
    }
};
