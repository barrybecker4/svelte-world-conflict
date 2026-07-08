import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    GAME_STARTED: 'game-started'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

const CHIME_VOLUME = VOLUME_LEVELS.EFFECT * 1.4;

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
    }
};
