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
    it('lists sunless-citadel static variants', () => {
        expect(hasStaticMapBank('sunless-citadel')).toBe(true);
        expect(hasStaticMapBank('forge-of-fury')).toBe(false);
        expect(listVariants('sunless-citadel', 'citadel_l1')).toEqual(['a']);
    });

    it('selects variant deterministically per game and level', () => {
        expect(selectVariantId('game-1', 'citadel_l1', 'sunless-citadel')).toBe('a');
        expect(selectVariantId('game-2', 'citadel_l1', 'sunless-citadel')).toBe('a');
    });

    it('loads blueprints that satisfy level constraints', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        const result = validateStaticMapBank('sunless-citadel', (blueprint) =>
            validateBlueprintAgainstConstraints(blueprint, constraints)
        );
        expect(result.ok, !result.ok ? result.errors.join('\n') : '').toBe(true);
    });

    it('places ravine-stairs south of collapsed-courtyard in variant-a', () => {
        const blueprint = loadStaticBlueprint('sunless-citadel', 'ravine_approach', 'a');
        const stairs = blueprint.rooms.find((r) => r.id === 'ravine-stairs');
        const collapsed = blueprint.rooms.find((r) => r.id === 'collapsed-courtyard');
        expect(stairs!.y).toBeGreaterThan(collapsed!.y);
    });
});
