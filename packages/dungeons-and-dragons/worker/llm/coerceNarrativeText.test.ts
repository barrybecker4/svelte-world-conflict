import { describe, it, expect } from 'vitest';
import { coerceToNarrativeText } from './coerceNarrativeText';

describe('coerceToNarrativeText', () => {
    it('passes through strings', () => {
        expect(coerceToNarrativeText('hello')).toBe('hello');
    });

    it('unwraps object response fields', () => {
        expect(coerceToNarrativeText({ response: 'token' })).toBe('token');
    });

    it('does not return raw objects', () => {
        expect(coerceToNarrativeText({ response: { name: 'India' } })).toBe('');
    });

    it('joins array fragments', () => {
        expect(coerceToNarrativeText(['a', 'b'])).toBe('ab');
    });
});
