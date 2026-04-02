/**
 * Optional sound file URLs for specific sounds.
 * If a file is present at the URL it is played; otherwise the game falls back to synthesized sound.
 * Uses absolute URLs (origin + path) so static assets resolve correctly in deployed/SPA environments.
 */

import { SOUNDS, type SoundType } from './sounds';

const base =
    (typeof import.meta !== 'undefined' && (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) || '';
const pathPrefix = base.endsWith('/') ? base : base + '/';

/**
 * Pure URL resolution for static sound assets (testable without import.meta).
 * When origin is undefined (e.g. SSR), returns a root-relative style path from pathPrefix + relativePath.
 */
export function resolveSoundFileUrl(pathPrefixIn: string, origin: string | undefined, relativePath: string): string {
    if (origin === undefined) return (pathPrefixIn + relativePath).replace(/^\/+/, '/');
    const pathPart = '/' + (pathPrefixIn + relativePath).replace(/^\/+/, '');
    return pathPrefixIn.startsWith('http') ? pathPrefixIn + relativePath : origin + pathPart;
}

function absoluteUrl(relativePath: string): string {
    return resolveSoundFileUrl(
        pathPrefix,
        typeof window === 'undefined' ? undefined : window.location.origin,
        relativePath
    );
}

export const SOUND_FILE_URLS: Partial<Record<SoundType, string[]>> = {
    [SOUNDS.BLACK_SWAN_EXPLOSION]: [absoluteUrl('sounds/explosion.mp3')],
    [SOUNDS.BLACK_SWAN_ALARM_BELL]: [absoluteUrl('sounds/alarm-bell.mp3')]
};
