import { SOUNDS, type SoundType } from './sounds';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

const base =
    (typeof import.meta !== 'undefined' && (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
    '';
const pathPrefix = base.endsWith('/') ? base : `${base}/`;

export function resolveSoundFileUrl(
    pathPrefixIn: string,
    origin: string | undefined,
    relativePath: string
): string {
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

/** Optional sample URLs — first successful fetch wins; otherwise synth fallback. */
export const SOUND_FILE_URLS: Partial<Record<SoundType, string[]>> = {
    [SOUNDS.EAT]: [absoluteUrl('sounds/eat.wav')]
};

/** Gain for file playback (aligned with synth eat volume). */
export const SOUND_FILE_VOLUME: Partial<Record<SoundType, number>> = {
    [SOUNDS.EAT]: VOLUME_LEVELS.EFFECT * 1.5
};
