/**
 * Optional sound file URLs for specific sounds.
 * If a file is present at the URL it is played; otherwise the game falls back to synthesized sound.
 * Uses absolute URLs (origin + path) so static assets resolve correctly in deployed/SPA environments.
 */

import { SOUNDS, type SoundType } from './sounds';

const base =
    (typeof import.meta !== 'undefined' && (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) || '';
const pathPrefix = base.endsWith('/') ? base : base + '/';

function absoluteUrl(path: string): string {
    if (typeof window === 'undefined') return (pathPrefix + path).replace(/^\/+/, '/');
    const origin = window.location.origin;
    const pathPart = '/' + (pathPrefix + path).replace(/^\/+/, '');
    return pathPrefix.startsWith('http') ? pathPrefix + path : origin + pathPart;
}

export const SOUND_FILE_URLS: Partial<Record<SoundType, string[]>> = {
    [SOUNDS.BLACK_SWAN_EXPLOSION]: [absoluteUrl('sounds/explosion.mp3')],
    [SOUNDS.BLACK_SWAN_ALARM_BELL]: [absoluteUrl('sounds/alarm-bell.mp3')]
};
