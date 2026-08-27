import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    VICTORY: 'victory',
    CLICK: 'click',
    SCORE_TICK: 'score_tick',
    /** Large glob / wall splash (Mixkit samples + intensity distort). */
    SPLASH: 'splash',
    /** Continuous flow bed (Mixkit running water). */
    FLOW: 'flow',
    /** Occupancy wall build stroke. */
    BUILD: 'build',
    /** Occupancy wall erase stroke. */
    DESTROY: 'destroy'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const EFFECT_VOLUME = VOLUME_LEVELS.EFFECT;
const VICTORY_VOLUME = VOLUME_LEVELS.VICTORY;

/** Synth fallbacks when samples fail to load (UI / victory stay synth). */
export const SOUND_CONFIGS: Partial<Record<SoundType, SoundConfig>> = {
    [SOUNDS.VICTORY]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 440, d: 1.5 },
            { t: 0.12, p: 554, d: 1.5 },
            { t: 0.24, p: 659, d: 2 },
            { t: 0.4, p: 523, d: 1 },
            { t: 0.4, p: 659, d: 2 },
            { t: 0.4, p: 784, d: 3 }
        ],
        volume: VICTORY_VOLUME,
        length: 0.85
    },
    [SOUNDS.CLICK]: {
        type: 'note',
        frequencies: [{ t: 0, p: 880, d: 0.5 }],
        volume: VOLUME_LEVELS.UI,
        length: 0.08
    },
    [SOUNDS.SCORE_TICK]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 660, d: 0.8 },
            { t: 0.04, p: 880, d: 1.1 }
        ],
        volume: EFFECT_VOLUME,
        length: 0.16
    },
    [SOUNDS.SPLASH]: {
        type: 'noise',
        volume: EFFECT_VOLUME,
        length: 0.2,
        rumble: 0.5
    },
    [SOUNDS.FLOW]: {
        type: 'noise',
        volume: EFFECT_VOLUME * 0.3,
        length: 0.2,
        rumble: 0.7
    },
    [SOUNDS.BUILD]: {
        type: 'sliding',
        startFreq: 280,
        endFreq: 620,
        volume: EFFECT_VOLUME * 0.55,
        length: 0.09
    },
    [SOUNDS.DESTROY]: {
        type: 'crunch',
        volume: EFFECT_VOLUME * 0.65,
        length: 0.12
    }
};
