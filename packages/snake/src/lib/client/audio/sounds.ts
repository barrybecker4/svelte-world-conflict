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
        type: 'note',
        frequencies: [
            { t: 0, p: 520, d: 0.7 },
            { t: 0.04, p: 780, d: 0.9 }
        ],
        volume: EFFECT_VOLUME * 0.85,
        length: 0.12
    },
    [SOUNDS.WALL_HIT]: {
        type: 'sliding',
        startFreq: 220,
        endFreq: 55,
        volume: EFFECT_VOLUME * 1.15,
        length: 0.16
    },
    [SOUNDS.BODY_HIT]: {
        type: 'noise',
        volume: EFFECT_VOLUME * 1.3,
        length: 0.22,
        rumble: 0.55
    },
    [SOUNDS.SNAKE_CRASH]: {
        type: 'noise',
        volume: EFFECT_VOLUME * 1.7,
        length: 0.35,
        rumble: 0.72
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
