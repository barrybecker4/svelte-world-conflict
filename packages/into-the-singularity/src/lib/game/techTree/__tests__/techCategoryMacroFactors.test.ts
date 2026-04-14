import { describe, expect, it } from 'vitest';
import { regulatoryFactorForCategory } from '../techCategoryMacroFactors';
import type { MacroState } from '../../types';

describe('regulatoryFactorForCategory', () => {
    it('does not throw when regulatoryEnvironment is undefined', () => {
        const macro = {
            regulatoryEnvironment: undefined
        } as unknown as MacroState;
        const f = regulatoryFactorForCategory(macro, 'ai');
        expect(Number.isFinite(f)).toBe(true);
        expect(f).toBeGreaterThan(0);
    });
});
