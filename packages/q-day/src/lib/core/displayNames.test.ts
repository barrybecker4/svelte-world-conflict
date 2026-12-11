import { describe, expect, it } from 'vitest';
import { archetypeDisplayName, schemeDisplayName } from './displayNames';

describe('displayNames', () => {
    it('formats scheme ids with consistent casing', () => {
        expect(schemeDisplayName('ml-dsa')).toBe('ML-DSA');
        expect(schemeDisplayName('shrincs')).toBe('SHRINCS');
        expect(schemeDisplayName('slh-dsa')).toBe('SLH-DSA');
        expect(schemeDisplayName('falcon')).toBe('Falcon');
        expect(schemeDisplayName('schnorr')).toBe('Schnorr');
    });

    it('maps archetype ids to short display names', () => {
        expect(archetypeDisplayName('cold-vault')).toBe('Cold vault');
        expect(archetypeDisplayName('exchange-hot')).toBe('Exchange (hot)');
        expect(archetypeDisplayName('lightning')).toBe('Lightning');
    });
});
