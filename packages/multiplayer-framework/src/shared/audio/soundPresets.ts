/**
 * Reusable sound-effect presets for dialogs and events.
 * Explosion: war, nuclear, meteor. Alarm bell: climate, flash crash, etc.
 */

import type { SoundConfig } from './audioTypes';
import { VOLUME_LEVELS } from './audioTypes';

const EFFECT_VOLUME = VOLUME_LEVELS.EFFECT;
const VICTORY_VOLUME = VOLUME_LEVELS.VICTORY;

export function getExplosionSoundConfig(): SoundConfig {
    return {
        type: 'noise',
        volume: VICTORY_VOLUME * 1.1,
        length: 0.85,
        rumble: 0.75
    };
}

export function getAlarmBellSoundConfig(): SoundConfig {
    return {
        type: 'note',
        frequencies: [
            { t: 0, p: 440, d: 1.5 },
            { t: 0.15, p: 370, d: 1.5 },
            { t: 0.45, p: 440, d: 1.5 },
            { t: 0.6, p: 370, d: 1.5 }
        ],
        volume: EFFECT_VOLUME * 1.2,
        length: 1.0
    };
}
