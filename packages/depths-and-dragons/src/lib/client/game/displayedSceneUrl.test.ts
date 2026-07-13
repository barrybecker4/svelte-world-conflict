import { describe, it, expect } from 'vitest';
import {
    isScenarioCoverSceneUrl,
    pickFresherSceneUrl,
    resolveDisplayedSceneUrl,
    shouldReplaceSceneUrl
} from './displayedSceneUrl';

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

    it('prefers fresher pending art over a stale thread cache after room change', () => {
        expect(
            resolveDisplayedSceneUrl({
                threadSceneUrl: 'https://session.example/scene-images/g/100.jpeg',
                pendingSceneUrl: 'https://session.example/scene-images/g/200.jpeg',
                scenarioInitialSceneUrl: '/scenarios/sunless-citadel.webp',
                lastSceneUrl: 'https://session.example/scene-images/g/100.jpeg'
            })
        ).toBe('https://session.example/scene-images/g/200.jpeg');
    });
});

describe('pickFresherSceneUrl', () => {
    it('picks the url with the later embedded timestamp', () => {
        expect(
            pickFresherSceneUrl(
                'https://session.example/scene-images/g/100.jpeg',
                'https://session.example/scene-images/g/200.jpeg'
            )
        ).toBe('https://session.example/scene-images/g/200.jpeg');
    });

    it('keeps the first url when recency is unknown', () => {
        expect(pickFresherSceneUrl('/scene-images/a.webp', '/scene-images/b.webp')).toBe('/scene-images/a.webp');
    });
});

describe('shouldReplaceSceneUrl', () => {
    const cover = '/scenarios/sunless-citadel.webp';

    it('upgrades from scenario cover to generated art', () => {
        expect(shouldReplaceSceneUrl(cover, 'https://session.example/scene-images/g/100.jpeg', cover)).toBe(true);
    });

    it('never regresses to scenario cover', () => {
        expect(shouldReplaceSceneUrl('https://session.example/scene-images/g/100.jpeg', cover, cover)).toBe(false);
    });

    it('replaces older generated art with fresher art', () => {
        expect(
            shouldReplaceSceneUrl(
                'https://session.example/scene-images/g/100.jpeg',
                'https://session.example/scene-images/g/200.jpeg',
                cover
            )
        ).toBe(true);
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
