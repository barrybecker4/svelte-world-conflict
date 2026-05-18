import { describe, expect, it } from 'vitest';
import { segmentGlossaryText } from './segmentGlossaryText';

describe('segmentGlossaryText', () => {
    it('leaves plain text unchanged when no glossary hits', () => {
        expect(segmentGlossaryText('How many trees are on Earth?')).toEqual([
            { kind: 'text', text: 'How many trees are on Earth?' }
        ]);
    });

    it('marks mole and IPv4 without matching inside molecules', () => {
        const segments = segmentGlossaryText(
            'How many water molecules are in one mole of water? How many possible IPv4 internet addresses are there?'
        );
        expect(segments.some((s) => s.kind === 'term' && s.text.toLowerCase() === 'mole')).toBe(true);
        expect(segments.some((s) => s.kind === 'term' && s.text.toLowerCase() === 'ipv4')).toBe(true);
        expect(segments.some((s) => s.kind === 'term' && /molecules?/i.test(s.text))).toBe(true);
        const joined = segments.map((s) => (s.kind === 'text' ? s.text : s.text)).join('');
        expect(joined).toBe(
            'How many water molecules are in one mole of water? How many possible IPv4 internet addresses are there?'
        );
    });

    it('prefers SHA-256 over hash', () => {
        const segments = segmentGlossaryText('How many possible SHA-256 hash values are there?');
        const terms = segments.filter((s) => s.kind === 'term').map((s) => s.text);
        expect(terms).toEqual(['SHA-256']);
    });

    it('handles CO₂ spelling variants', () => {
        const segments = segmentGlossaryText('How many moles of CO₂ are in the atmosphere?');
        expect(segments.some((s) => s.kind === 'term' && /co/i.test(s.text))).toBe(true);
    });
});
