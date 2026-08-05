import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    EAT: 'eat',
    WALL_HIT: 'wall_hit',
    BODY_HIT: 'body_hit',
    SNAKE_CRASH: 'snake_crash',
    COUNTDOWN_TICK: 'countdown_tick',
    GO: 'go',
    ROUND_END: 'round_end',
    VICTORY: 'victory',
    DEFEAT: 'defeat',
    CLICK: 'click'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const EFFECT_VOLUME = VOLUME_LEVELS.EFFECT;
const VICTORY_VOLUME = VOLUME_LEVELS.VICTORY;

export const SOUND_CONFIGS: Partial<Record<SoundType, SoundConfig>> = {
    [SOUNDS.EAT]: {
        type: 'crunch',
        volume: EFFECT_VOLUME * 1.35,
        length: 0.28
    },
    [SOUNDS.WALL_HIT]: {
        type: 'raspberry',
        volume: EFFECT_VOLUME * 1.35,
        length: 0.28,
        frequency: 165,
        flutterRate: 26
    },
    [SOUNDS.BODY_HIT]: {
        type: 'raspberry',
        volume: EFFECT_VOLUME * 1.45,
        length: 0.3,
        frequency: 190,
        flutterRate: 30
    },
    [SOUNDS.SNAKE_CRASH]: {
        type: 'raspberry',
        volume: EFFECT_VOLUME * 1.6,
        length: 0.34,
        frequency: 210,
        flutterRate: 32
    },
    [SOUNDS.COUNTDOWN_TICK]: {
        type: 'note',
        frequencies: [{ t: 0, p: 440, d: 0.5 }],
        volume: VOLUME_LEVELS.UI,
        length: 0.06
    },
    [SOUNDS.GO]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 1 },
            { t: 0.08, p: 784, d: 1.4 }
        ],
        volume: EFFECT_VOLUME * 1.1,
        length: 0.28
    },
    [SOUNDS.ROUND_END]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 659, d: 1 },
            { t: 0.12, p: 523, d: 1.2 }
        ],
        volume: EFFECT_VOLUME * 0.9,
        length: 0.35
    },
    [SOUNDS.VICTORY]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 440, d: 1.5 },
            { t: 0.12, p: 554, d: 1.5 },
            { t: 0.24, p: 659, d: 2 },
            { t: 0.4, p: 784, d: 3 }
        ],
        volume: VICTORY_VOLUME,
        length: 0.75
    },
    [SOUNDS.DEFEAT]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 392, d: 1.6 },
            { t: 0.22, p: 311, d: 1.6 },
            { t: 0.45, p: 247, d: 2.2 }
        ],
        volume: VICTORY_VOLUME * 0.85,
        length: 0.9
    },
    [SOUNDS.CLICK]: {
        type: 'note',
        frequencies: [{ t: 0, p: 880, d: 0.5 }],
        volume: VOLUME_LEVELS.UI,
        length: 0.08
    }
};
