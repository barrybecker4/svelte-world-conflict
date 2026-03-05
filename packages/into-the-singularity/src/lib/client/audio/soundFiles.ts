/**
 * Optional sound file URLs for specific sounds.
 * If a file is present at the URL it is played; otherwise the game falls back to synthesized sound.
 * Uses BASE_URL so the app works when deployed under a subpath.
 */

import { SOUNDS, type SoundType } from './sounds';

const base =
    (typeof import.meta !== 'undefined' && (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) || '';
const prefix = base.endsWith('/') ? base : base + '/';

export const SOUND_FILE_URLS: Partial<Record<SoundType, string[]>> = {
    [SOUNDS.BLACK_SWAN_EXPLOSION]: [prefix + 'sounds/explosion.mp3', prefix + 'sounds/explosion.wav'],
    [SOUNDS.BLACK_SWAN_ALARM_BELL]: [prefix + 'sounds/alarm-bell.mp3', prefix + 'sounds/alarm-bell.wav']
};
