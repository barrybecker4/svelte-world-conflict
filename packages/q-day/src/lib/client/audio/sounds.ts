/**
 * Sound definitions for Q-Day (synthesized; no sample files).
 */

import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    CLICK: 'click',
    GAME_WON: 'victory',
    GAME_LOST: 'defeat',
    MIGRATE: 'migrate',
    PLAN: 'plan',
    READY: 'ready',
    CLAIM: 'claim',
    RESEARCH: 'research',
    SHIELD: 'shield',
    BOOST: 'boost',
    PING: 'ping',
    CLOCK: 'clock',
    EVENT: 'event',
    WARNING: 'warning',
    SHOR_LOSS: 'shor-loss',
    COMPUTE: 'compute',
    FORGED: 'forged',
    BLOCKED: 'blocked',
    SIGN: 'sign',
    QUIZ_OK: 'quiz-ok',
    QUIZ_BAD: 'quiz-bad',
    LEVEL_DONE: 'level-done'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const VICTORY_VOLUME = VOLUME_LEVELS.VICTORY;
const EFFECT_VOLUME = VOLUME_LEVELS.EFFECT;
const UI_VOLUME = VOLUME_LEVELS.UI;
const TICK_VOLUME = 0.07;

export const SOUND_CONFIGS: Partial<Record<SoundType, SoundConfig>> = {
    [SOUNDS.CLICK]: {
        type: 'note',
        frequencies: [{ t: 0, p: 920, d: 0.45 }],
        volume: UI_VOLUME * 0.85,
        length: 0.05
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
    },
    [SOUNDS.MIGRATE]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 440, d: 1 },
            { t: 0.06, p: 660, d: 2 }
        ],
        volume: UI_VOLUME * 1.4,
        length: 0.18
    },
    [SOUNDS.PLAN]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 0.8 },
            { t: 0.05, p: 659, d: 1.1 }
        ],
        volume: UI_VOLUME,
        length: 0.12
    },
    [SOUNDS.READY]: {
        type: 'note',
        frequencies: [{ t: 0, p: 784, d: 1.5 }],
        volume: UI_VOLUME,
        length: 0.12
    },
    [SOUNDS.CLAIM]: {
        type: 'note',
        frequencies: [{ t: 0, p: 587, d: 1.2 }],
        volume: UI_VOLUME,
        length: 0.1
    },
    [SOUNDS.RESEARCH]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 698, d: 1 },
            { t: 0.07, p: 880, d: 1.4 }
        ],
        volume: UI_VOLUME * 1.2,
        length: 0.16
    },
    [SOUNDS.SHIELD]: {
        type: 'sliding',
        startFreq: 320,
        endFreq: 640,
        volume: EFFECT_VOLUME * 0.7,
        length: 0.14
    },
    [SOUNDS.BOOST]: {
        type: 'sliding',
        startFreq: 240,
        endFreq: 520,
        volume: EFFECT_VOLUME * 0.75,
        length: 0.16
    },
    [SOUNDS.PING]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 988, d: 0.6 },
            { t: 0.07, p: 740, d: 0.7 }
        ],
        volume: UI_VOLUME,
        length: 0.14
    },
    [SOUNDS.CLOCK]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 196, d: 1.4 },
            { t: 0.09, p: 147, d: 1.8 }
        ],
        volume: EFFECT_VOLUME,
        length: 0.28
    },
    [SOUNDS.EVENT]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 349, d: 1.2 },
            { t: 0.08, p: 466, d: 1.4 }
        ],
        volume: EFFECT_VOLUME * 0.9,
        length: 0.2
    },
    [SOUNDS.WARNING]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 440, d: 1.4 },
            { t: 0.14, p: 370, d: 1.4 },
            { t: 0.32, p: 440, d: 1.6 }
        ],
        volume: EFFECT_VOLUME * 1.15,
        length: 0.5
    },
    [SOUNDS.SHOR_LOSS]: {
        type: 'sliding',
        startFreq: 280,
        endFreq: 90,
        volume: EFFECT_VOLUME,
        length: 0.28
    },
    [SOUNDS.COMPUTE]: {
        type: 'note',
        frequencies: [{ t: 0, p: 1240, d: 0.35 }],
        volume: TICK_VOLUME,
        length: 0.035
    },
    [SOUNDS.FORGED]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 220, d: 2 },
            { t: 0.1, p: 185, d: 2.2 },
            { t: 0.22, p: 147, d: 2.4 }
        ],
        volume: EFFECT_VOLUME * 1.2,
        length: 0.42
    },
    [SOUNDS.BLOCKED]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 1.1 },
            { t: 0.08, p: 784, d: 1.6 }
        ],
        volume: EFFECT_VOLUME,
        length: 0.2
    },
    [SOUNDS.SIGN]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 659, d: 0.8 },
            { t: 0.05, p: 831, d: 1.2 }
        ],
        volume: UI_VOLUME * 1.15,
        length: 0.14
    },
    [SOUNDS.QUIZ_OK]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 659, d: 1.2 },
            { t: 0.08, p: 880, d: 1.8 }
        ],
        volume: UI_VOLUME * 1.4,
        length: 0.2
    },
    [SOUNDS.QUIZ_BAD]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 196, d: 2 },
            { t: 0.08, p: 165, d: 2.2 }
        ],
        volume: UI_VOLUME * 1.3,
        length: 0.2
    },
    [SOUNDS.LEVEL_DONE]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 1.4 },
            { t: 0.1, p: 659, d: 1.4 },
            { t: 0.2, p: 784, d: 2 }
        ],
        volume: EFFECT_VOLUME * 1.3,
        length: 0.4
    }
};
