import { describe, expect, it } from 'vitest';
import {
    hasStaticMapBank,
    listVariants,
    loadStaticBlueprint,
    selectVariantId,
    validateStaticMapBank
} from './mapBank';
import { validateBlueprintAgainstConstraints } from './blueprintValidator';
import { requireLevelConstraints } from './levelConstraints';

describe('mapBank', () => {
    it('lists static variants for all blueprint scenarios', () => {
        expect(hasStaticMapBank('sunless-citadel')).toBe(true);
        expect(hasStaticMapBank('forge-of-fury')).toBe(true);
        expect(hasStaticMapBank('crypt-of-the-ember-king')).toBe(true);
        expect(listVariants('sunless-citadel', 'citadel_l1')).toEqual(['a', 'b', 'c', 'd']);
        expect(listVariants('forge-of-fury', 'forge_l1')).toEqual(['a', 'b', 'c', 'd']);
    });

    it('selects variant deterministically per game and level', () => {
        const a = selectVariantId('game-1', 'citadel_l1', 'sunless-citadel');
        const b = selectVariantId('game-1', 'citadel_l1', 'sunless-citadel');
        expect(a).toBe(b);
        expect(['a', 'b', 'c', 'd']).toContain(a);
    });

    it('can pick different variants for different games', () => {
        const picked = new Set<string>();
        for (let i = 0; i < 40; i++) {
            picked.add(selectVariantId(`game-${i}`, 'citadel_l1', 'sunless-citadel'));
        }
        expect(picked.size).toBeGreaterThan(1);
    });

    it('validates all scenario map banks', () => {
        for (const scenarioId of ['sunless-citadel', 'forge-of-fury', 'crypt-of-the-ember-king']) {
            const constraints = requireLevelConstraints(scenarioId);
            const result = validateStaticMapBank(scenarioId, (blueprint) =>
                validateBlueprintAgainstConstraints(blueprint, constraints)
            );
            expect(result.ok, !result.ok ? result.errors.join('\n') : '').toBe(true);
        }
    });

    it('places ravine-stairs south of collapsed-courtyard in variant-a', () => {
        const blueprint = loadStaticBlueprint('sunless-citadel', 'ravine_approach', 'a');
        const stairs = blueprint.rooms.find((r) => r.id === 'ravine-stairs');
        const collapsed = blueprint.rooms.find((r) => r.id === 'collapsed-courtyard');
        expect(stairs!.y).toBeGreaterThan(collapsed!.y);
    });
});
