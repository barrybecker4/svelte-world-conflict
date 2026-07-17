import { describe, it, expect } from 'vitest';
import { formatVerbosityLeadLine, formatVerbosityStyleLine } from './verbosityPrompts';

const FILLERS = ['just', 'really', 'basically', 'actually', 'simply'] as const;

describe('verbosityPrompts', () => {
    it('terse lead and style encode caveman article and filler rules', () => {
        const lead = formatVerbosityLeadLine('terse');
        const style = formatVerbosityStyleLine('terse');

        expect(lead).toMatch(/caveman/i);
        expect(lead).toContain('a/an/the');
        for (const filler of FILLERS) {
            expect(lead).toContain(filler);
        }
        expect(lead).toContain('40–100');

        expect(style).toMatch(/caveman/i);
        expect(style).toContain('a/an/the');
        for (const filler of FILLERS) {
            expect(style).toContain(filler);
        }
        expect(style).toContain('Not:');
        expect(style).toContain('Yes:');
        expect(style).toContain('Goblin lunges at Fighter');
    });

    it('normal and expressive do not claim caveman rules', () => {
        expect(formatVerbosityLeadLine('normal')).not.toMatch(/caveman/i);
        expect(formatVerbosityStyleLine('normal')).not.toMatch(/caveman/i);
        expect(formatVerbosityLeadLine('expressive')).not.toMatch(/caveman/i);
        expect(formatVerbosityStyleLine('expressive')).not.toMatch(/caveman/i);

        expect(formatVerbosityLeadLine('normal')).not.toContain('a/an/the');
        expect(formatVerbosityStyleLine('normal')).not.toContain('a/an/the');
        expect(formatVerbosityLeadLine('expressive')).not.toContain('a/an/the');
        expect(formatVerbosityStyleLine('expressive')).not.toContain('a/an/the');
    });
});
