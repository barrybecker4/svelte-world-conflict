import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    WALL_HIT: 'wall_hit',
    MALLET_HIT: 'mallet_hit',
    SCORE: 'score',
    VICTORY: 'victory',
    CLICK: 'click'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const EFFECT_VOLUME = VOLUME_LEVELS.EFFECT;
const VICTORY_VOLUME = VOLUME_LEVELS.VICTORY;

export const SOUND_CONFIGS: Partial<Record<SoundType, SoundConfig>> = {
    // Hard plastic / rail knock
    [SOUNDS.WALL_HIT]: {
        type: 'sliding',
        startFreq: 420,
        endFreq: 90,
        volume: EFFECT_VOLUME * 1.15,
        length: 0.07
    },
    // Mid rubber/wood thwack (loudness ~wall; distinct from bright rail knock)
    [SOUNDS.MALLET_HIT]: {
        type: 'sliding',
        startFreq: 320,
        endFreq: 70,
        volume: EFFECT_VOLUME * 1.25,
        length: 0.09
    },
    // Goal chime
    [SOUNDS.SCORE]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 1.2 },
            { t: 0.08, p: 659, d: 1.2 },
            { t: 0.16, p: 784, d: 1.6 }
        ],
        volume: VICTORY_VOLUME * 0.85,
        length: 0.45
    },
    [SOUNDS.VICTORY]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 440, d: 1.5 },
            { t: 0.15, p: 554, d: 1.5 },
            { t: 0.3, p: 659, d: 2 }
        ],
        volume: VICTORY_VOLUME,
        length: 0.5
    },
    [SOUNDS.CLICK]: {
        type: 'note',
        frequencies: [{ t: 0, p: 880, d: 0.5 }],
        volume: VOLUME_LEVELS.UI,
        length: 0.08
    }
};
