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

/** Splash one-shots ordered small → large (intensity picks / blends). */
export const SPLASH_SAMPLE_URLS = [
    absoluteUrl('sounds/splash-hit.wav'),
    absoluteUrl('sounds/splash-sea.wav'),
    absoluteUrl('sounds/splash-jump.wav')
] as const;

export const FLOW_SAMPLE_URL = absoluteUrl('sounds/flow-running.wav');
export const DRAIN_SAMPLE_URL = absoluteUrl('sounds/drain-flush.wav');

/** Optional sample URLs for discrete SoundType playback. */
export const SOUND_FILE_URLS: Partial<Record<SoundType, string[]>> = {
    [SOUNDS.SCORE_TICK]: [DRAIN_SAMPLE_URL],
    [SOUNDS.SPLASH]: [...SPLASH_SAMPLE_URLS],
    [SOUNDS.FLOW]: [FLOW_SAMPLE_URL]
};

export const SOUND_FILE_VOLUME: Partial<Record<SoundType, number>> = {
    [SOUNDS.SCORE_TICK]: VOLUME_LEVELS.EFFECT * 0.85,
    [SOUNDS.SPLASH]: VOLUME_LEVELS.EFFECT * 1.4,
    [SOUNDS.FLOW]: VOLUME_LEVELS.EFFECT * 0.45
};
