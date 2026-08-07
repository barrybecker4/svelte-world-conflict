import { describe, expect, it } from 'vitest';
import { isUnsuitableConceptImagePrompt, shouldSkipConceptImage } from './conceptImagePolicy';

describe('isUnsuitableConceptImagePrompt', () => {
    it('rejects fraction / exponent / equation prompts like the broken concept cards', () => {
        expect(isUnsuitableConceptImagePrompt('diagram explaining fraction exponents with 4^(1/2)')).toBe(true);
        expect(isUnsuitableConceptImagePrompt('cube root of 27 shown as an equation')).toBe(true);
        expect(isUnsuitableConceptImagePrompt('algebraic formula for multiplying exponents')).toBe(true);
        expect(isUnsuitableConceptImagePrompt('show that 2^3 × 2^4 = 2^7')).toBe(true);
    });

    it('allows clearly visual science / spatial diagrams', () => {
        expect(isUnsuitableConceptImagePrompt('labeled diagram comparing prokaryotic and eukaryotic cell structure')).toBe(
            false
        );
        expect(isUnsuitableConceptImagePrompt('cross-section of a plant leaf showing chloroplasts')).toBe(false);
        expect(isUnsuitableConceptImagePrompt('simple 3D cube shape illustrating volume, no text')).toBe(false);
    });

    it('shouldSkipConceptImage respects the generate flag', () => {
        expect(shouldSkipConceptImage(false, 'cell diagram')).toBe(true);
        expect(shouldSkipConceptImage(true, null)).toBe(true);
        expect(shouldSkipConceptImage(true, 'fraction exponent equation')).toBe(true);
        expect(shouldSkipConceptImage(true, 'labeled diagram of a neuron')).toBe(false);
    });
});
