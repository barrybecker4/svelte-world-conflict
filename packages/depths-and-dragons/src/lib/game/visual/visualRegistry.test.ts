import { describe, it, expect } from 'vitest';
import {
    normalizeVisualEntityId,
    mergeVisualEntities,
    entityMatchesPrompt,
    formatVisualRegistryForPrompt
} from './visualRegistry';

describe('normalizeVisualEntityId', () => {
    it('slugifies labels', () => {
        expect(normalizeVisualEntityId('Goblin Scout')).toBe('goblin-scout');
    });
});

describe('mergeVisualEntities', () => {
    it('adds new entities', () => {
        const registry = mergeVisualEntities(
            undefined,
            [{ id: 'goblin-scout', label: 'Goblin scout', appearance: 'Small green humanoid.' }],
            1000
        );
        expect(registry['goblin-scout']?.appearance).toBe('Small green humanoid.');
    });

    it('keeps appearance on duplicate id with same text', () => {
        const first = mergeVisualEntities(
            undefined,
            [{ id: 'goblin-scout', label: 'Goblin scout', appearance: 'Small green humanoid.' }],
            1000
        );
        const second = mergeVisualEntities(
            first,
            [{ id: 'goblin-scout', label: 'Goblin scout', appearance: 'Small green humanoid.' }],
            2000
        );
        expect(second['goblin-scout']?.appearance).toBe('Small green humanoid.');
    });

    it('updates appearance when explicitly changed', () => {
        const first = mergeVisualEntities(
            undefined,
            [{ id: 'goblin-scout', label: 'Goblin scout', appearance: 'Small green humanoid.' }],
            1000
        );
        const second = mergeVisualEntities(
            first,
            [{ id: 'goblin-scout', label: 'Goblin scout', appearance: 'Wounded, bandaged arm.' }],
            2000
        );
        expect(second['goblin-scout']?.appearance).toBe('Wounded, bandaged arm.');
    });

    it('clears referenceImageUrl when appearance changes', () => {
        const first = mergeVisualEntities(
            undefined,
            [{ id: 'goblin-scout', label: 'Goblin scout', appearance: 'Small green humanoid.' }],
            1000
        );
        first['goblin-scout']!.referenceImageUrl = 'https://example.com/scene.jpeg';
        const second = mergeVisualEntities(
            first,
            [{ id: 'goblin-scout', label: 'Goblin scout', appearance: 'Wounded, bandaged arm.' }],
            2000
        );
        expect(second['goblin-scout']?.referenceImageUrl).toBeUndefined();
    });
});

describe('entityMatchesPrompt', () => {
    it('matches label substring', () => {
        expect(
            entityMatchesPrompt(
                { id: 'goblin-scout', label: 'Goblin scout', appearance: 'green' },
                'Three goblin scouts attack the bridge'
            )
        ).toBe(true);
    });

    it('does not match unrelated entities', () => {
        expect(
            entityMatchesPrompt(
                { id: 'dragon', label: 'Ancient red dragon', appearance: 'huge' },
                'Goblin scouts in the tunnel'
            )
        ).toBe(false);
    });
});

describe('formatVisualRegistryForPrompt', () => {
    it('returns placeholder when empty', () => {
        expect(formatVisualRegistryForPrompt(undefined)).toBe('(none yet)');
    });
});
