import { describe, it, expect } from 'vitest';
import { resolveDisplayedSceneUrl } from './displayedSceneUrl';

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
});
