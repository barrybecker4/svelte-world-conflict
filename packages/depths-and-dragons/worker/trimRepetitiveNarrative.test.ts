import { describe, it, expect } from 'vitest';
import { narrativeHasRepeatedParagraph, trimRepetitiveNarrative } from './trimRepetitiveNarrative';

describe('trimRepetitiveNarrative', () => {
    it('keeps unique paragraphs', () => {
        const narrative = 'The kobold stumbles.\n\nWithers swings his warhammer.';
        expect(trimRepetitiveNarrative(narrative)).toBe(narrative);
        expect(narrativeHasRepeatedParagraph(narrative)).toBe(false);
    });

    it('cuts when the model loops the same paragraph', () => {
        const opening = 'You and Withers trade blows with the kobolds.';
        const loop =
            'The kobolds are now just a few feet away from you, and they are starting to close in on you once more. You must decide how to react next.';
        const narrative = [opening, loop, loop, loop].join('\n\n');
        expect(trimRepetitiveNarrative(narrative)).toBe(`${opening}\n\n${loop}`);
        expect(narrativeHasRepeatedParagraph(narrative)).toBe(true);
    });

    it('ignores short lines so dice lines are not treated as loops', () => {
        const narrative = '* Attack roll: 18\n* Attack roll: 19';
        expect(trimRepetitiveNarrative(narrative)).toBe(narrative);
    });
});
