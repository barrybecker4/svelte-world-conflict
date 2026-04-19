import { describe, it, expect } from 'vitest';
import { getPolicyImagePath } from '../policyImages';

describe('getPolicyImagePath', () => {
    it('uses .jpg for policy ids', () => {
        expect(getPolicyImagePath('ai_own_property')).toBe('/policy/ai_own_property.jpg');
        expect(getPolicyImagePath('strict_crypto_regulation')).toBe('/policy/strict_crypto_regulation.jpg');
        expect(getPolicyImagePath('debank_crypto')).toBe('/policy/debank_crypto.jpg');
    });
});
