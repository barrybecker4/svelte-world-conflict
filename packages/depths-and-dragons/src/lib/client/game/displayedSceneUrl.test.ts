import { describe, it, expect } from 'vitest';
import { isScenarioCoverSceneUrl, resolveDisplayedSceneUrl } from './displayedSceneUrl';

describe('resolveDisplayedSceneUrl', () => {
    it('prefers thread scene url over pending and scenario starter', () => {
        expect(
            resolveDisplayedSceneUrl({
                threadSceneUrl: '/scene-images/thread.webp',
                pendingSceneUrl: '/scene-images/pending.webp',
                scenarioInitialSceneUrl: '/scenarios/sunless-citadel.webp'
            })
        ).toBe('/scene-images/thread.webp');
    });

    it('falls back to pending scene url when thread url is missing', () => {
        expect(
            resolveDisplayedSceneUrl({
                pendingSceneUrl: '/scene-images/pending.webp',
                scenarioInitialSceneUrl: '/scenarios/sunless-citadel.webp'
            })
        ).toBe('/scene-images/pending.webp');
    });

    it('falls back to scenario starter image when no generated art exists', () => {
        expect(
            resolveDisplayedSceneUrl({
                scenarioInitialSceneUrl: '/scenarios/sunless-citadel.webp'
            })
        ).toBe('/scenarios/sunless-citadel.webp');
    });

    it('returns null when no scene urls are available', () => {
        expect(resolveDisplayedSceneUrl({})).toBeNull();
    });

    it('skips empty strings and falls back to scenario starter image', () => {
        expect(
            resolveDisplayedSceneUrl({
                threadSceneUrl: '',
                pendingSceneUrl: '   ',
                scenarioInitialSceneUrl: '/scenarios/sunless-citadel.webp'
            })
        ).toBe('/scenarios/sunless-citadel.webp');
    });

    it('keeps last generated scene art when stale sync restores the scenario cover', () => {
        const cover = '/scenarios/sunless-citadel.webp';
        const crypt = '/scene-images/crypt.jpeg';
        expect(
            resolveDisplayedSceneUrl({
                pendingSceneUrl: cover,
                scenarioInitialSceneUrl: cover,
                lastSceneUrl: crypt
            })
        ).toBe(crypt);
    });

    it('ignores scenario cover in thread cache once generated art exists', () => {
        const cover = '/scenarios/sunless-citadel.webp';
        const hall = '/scene-images/hall.jpeg';
        expect(
            resolveDisplayedSceneUrl({
                threadSceneUrl: cover,
                scenarioInitialSceneUrl: cover,
                lastSceneUrl: hall
            })
        ).toBe(hall);
    });
});

describe('isScenarioCoverSceneUrl', () => {
    it('returns true when url matches scenario cover', () => {
        expect(isScenarioCoverSceneUrl('/scenarios/a.webp', '/scenarios/a.webp')).toBe(true);
    });

    it('returns false for generated scene art', () => {
        expect(isScenarioCoverSceneUrl('/scene-images/a.jpeg', '/scenarios/a.webp')).toBe(false);
    });
});
