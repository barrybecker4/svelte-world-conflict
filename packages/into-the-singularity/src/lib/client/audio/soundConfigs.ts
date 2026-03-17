import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS, getExplosionSoundConfig, getAlarmBellSoundConfig } from 'multiplayer-framework/shared';
import { SOUNDS, type SoundType } from './sounds';

const UI_VOLUME = VOLUME_LEVELS.UI;
const EFFECT_VOLUME = VOLUME_LEVELS.EFFECT;
const VICTORY_VOLUME = VOLUME_LEVELS.VICTORY;
const ALARM_VOLUME = 0.3;
const TICK_VOLUME = 0.06;
const QUICK_LENGTH = 0.08;

function buildRiseFallFrequencies(
    risePitches: number[],
    fallPitches: number[],
    step: number,
    duration: number
): { t: number; p: number; d: number }[] {
    const frequencies: { t: number; p: number; d: number }[] = [];
    let time = 0;
    for (const pitch of risePitches) {
        frequencies.push({ t: time, p: pitch, d: duration });
        time += step;
    }
    for (const pitch of fallPitches) {
        frequencies.push({ t: time, p: pitch, d: duration });
        time += step;
    }
    return frequencies;
}

function buildBlackSwanAlarmConfig(): SoundConfig {
    const step = 0.05;
    const duration = 2.2;
    const rise = [320, 360, 400, 450, 500, 560, 620, 700, 780, 880, 980];
    const fall = [980, 880, 780, 700, 620, 560, 500, 450, 400, 360, 320];
    const firstCycle = buildRiseFallFrequencies(rise, fall, step, duration);
    const secondCycle = buildRiseFallFrequencies(rise, fall, step, duration);
    const thirdCycle = buildRiseFallFrequencies(rise, fall, step, duration);
    const frequencies = firstCycle.concat(secondCycle).concat(thirdCycle);
    const lastNote = frequencies[frequencies.length - 1];
    const length = lastNote.t + 0.2;
    return {
        type: 'note',
        frequencies,
        volume: ALARM_VOLUME * 1.6,
        length
    };
}

export const SOUND_CONFIGS: Partial<Record<SoundType, SoundConfig>> = {
    [SOUNDS.CLICK]: {
        type: 'note',
        frequencies: [{ t: 0, p: 660, d: 0.5 }],
        volume: UI_VOLUME,
        length: QUICK_LENGTH
    },
    [SOUNDS.HOVER]: {
        type: 'note',
        frequencies: [{ t: 0, p: 1320, d: 0.3 }],
        volume: UI_VOLUME * 0.5,
        length: 0.03
    },
    [SOUNDS.ERROR]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 220, d: 2 },
            { t: 0.1, p: 185, d: 2 }
        ],
        volume: EFFECT_VOLUME,
        length: 0.25
    },
    [SOUNDS.BLACK_SWAN_ALARM]: buildBlackSwanAlarmConfig(),
    [SOUNDS.BLACK_SWAN_EXPLOSION]: getExplosionSoundConfig(),
    [SOUNDS.BLACK_SWAN_ALARM_BELL]: getAlarmBellSoundConfig(),
    [SOUNDS.DEAL_POPUP]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 1 },
            { t: 0.08, p: 659, d: 1.2 },
            { t: 0.16, p: 784, d: 1.5 }
        ],
        volume: EFFECT_VOLUME * 0.9,
        length: 0.35
    },
    [SOUNDS.POLICY_VOTE]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 392, d: 1 },
            { t: 0.06, p: 494, d: 1.2 },
            { t: 0.12, p: 587, d: 1.5 }
        ],
        volume: EFFECT_VOLUME,
        length: 0.3
    },
    [SOUNDS.POLICY_RESULT]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 262, d: 2 },
            { t: 0, p: 330, d: 2 },
            { t: 0.12, p: 392, d: 2 },
            { t: 0.24, p: 494, d: 2.2 },
            { t: 0.36, p: 587, d: 2.5 }
        ],
        volume: EFFECT_VOLUME * 1.2,
        length: 0.65
    },
    [SOUNDS.MARKET_SPIKE]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 440, d: 1 },
            { t: 0.06, p: 554, d: 1.2 },
            { t: 0.12, p: 698, d: 1.5 },
            { t: 0.2, p: 880, d: 2 },
            { t: 0.32, p: 698, d: 1.5 },
            { t: 0.42, p: 554, d: 1.2 }
        ],
        volume: EFFECT_VOLUME * 1.1,
        length: 0.55
    },
    [SOUNDS.TIME_TICK]: {
        type: 'note',
        frequencies: [{ t: 0, p: 400, d: 0.4 }],
        volume: TICK_VOLUME,
        length: 0.04
    },
    [SOUNDS.MILESTONE_UNLOCKED]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 2 },
            { t: 0, p: 659, d: 2 },
            { t: 0.08, p: 784, d: 2.2 },
            { t: 0.16, p: 1047, d: 2.5 },
            { t: 0.28, p: 1319, d: 2.5 },
            { t: 0.4, p: 1047, d: 2 }
        ],
        volume: EFFECT_VOLUME * 1.25,
        length: 0.7
    },
    [SOUNDS.PATENT_ISSUED]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 440, d: 1 },
            { t: 0.12, p: 554, d: 1.5 },
            { t: 0.24, p: 659, d: 2 }
        ],
        volume: EFFECT_VOLUME,
        length: 0.4
    },
    [SOUNDS.GAME_CREATED]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 1 },
            { t: 0.08, p: 659, d: 1.5 },
            { t: 0.16, p: 784, d: 2 }
        ],
        volume: EFFECT_VOLUME,
        length: 0.4
    },
    [SOUNDS.GAME_STARTED]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 392, d: 1 },
            { t: 0.1, p: 523, d: 1 },
            { t: 0.2, p: 659, d: 1 },
            { t: 0.3, p: 784, d: 2 }
        ],
        volume: EFFECT_VOLUME,
        length: 0.5
    },
    [SOUNDS.GAME_WON]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 2 },
            { t: 0, p: 659, d: 2 },
            { t: 0, p: 784, d: 3 },
            { t: 0.25, p: 587, d: 2 },
            { t: 0.25, p: 784, d: 2 },
            { t: 0.25, p: 988, d: 3 }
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
    [SOUNDS.GAME_ENDED]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 330, d: 1 },
            { t: 0.12, p: 392, d: 1.5 },
            { t: 0.24, p: 262, d: 2 }
        ],
        volume: VICTORY_VOLUME,
        length: 0.4
    }
};
