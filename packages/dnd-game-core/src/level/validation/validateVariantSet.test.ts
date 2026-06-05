import { describe, expect, it } from 'vitest';
import { loadAllVariantsForLevel } from '../generation/mapBank';
import { requireLevelConstraints } from '../constraints/levelConstraints';
import { validateVariantSetForLevel } from './validateVariantSet';

describe('validateVariantSetForLevel', () => {
    it('accepts sunless citadel_l1 variant pool', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        const variants = loadAllVariantsForLevel('sunless-citadel', 'citadel_l1');
        const issues = validateVariantSetForLevel(constraints, 'citadel_l1', variants);
        expect(issues).toEqual([]);
    });
});
