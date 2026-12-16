import { describe, expect, it } from 'vitest';
import { archetypeDisplayName, schemeAlias, schemeDisplayName } from './displayNames';

describe('displayNames', () => {
    it('shows both names when a scheme is known under two', () => {
        expect(schemeDisplayName('ml-dsa')).toBe('ML-DSA (Dilithium)');
        expect(schemeDisplayName('slh-dsa')).toBe('SLH-DSA (SPHINCS+)');
        expect(schemeDisplayName('falcon')).toBe('Falcon (FN-DSA)');
        expect(schemeAlias('ml-dsa')).toBe('Dilithium');
        expect(schemeAlias('slh-dsa')).toBe('SPHINCS+');
        expect(schemeAlias('falcon')).toBe('FN-DSA');
        expect(schemeAlias('shrincs')).toBeUndefined();
    });

    it('formats scheme ids with consistent casing', () => {
        expect(schemeDisplayName('shrincs')).toBe('SHRINCS');
        expect(schemeDisplayName('schnorr')).toBe('Schnorr');
        expect(schemeDisplayName('unknown-scheme')).toBe('unknown-scheme');
    });

    it('maps archetype ids to short display names', () => {
        expect(archetypeDisplayName('cold-vault')).toBe('Cold vault');
        expect(archetypeDisplayName('exchange-hot')).toBe('Exchange (hot)');
        expect(archetypeDisplayName('lightning')).toBe('Lightning');
    });
});
