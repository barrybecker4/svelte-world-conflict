/**
 * Optional sound file URLs for specific sounds.
 * If a file is present at the URL it is played; otherwise the game falls back to synthesized sound.
 */

import { SOUNDS, type SoundType } from './sounds';

export const SOUND_FILE_URLS: Partial<Record<SoundType, string[]>> = {
    [SOUNDS.BLACK_SWAN_EXPLOSION]: ['/sounds/explosion.mp3', '/sounds/explosion.wav'],
    [SOUNDS.BLACK_SWAN_ALARM_BELL]: ['/sounds/alarm-bell.mp3', '/sounds/alarm-bell.wav']
};
