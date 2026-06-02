import { describe, expect, it } from 'vitest';
import { normalizeDmNarrationParagraphs } from './normalizeDmNarrationParagraphs';

describe('normalizeDmNarrationParagraphs', () => {
    it('preserves existing blank-line paragraphs', () => {
        const text = 'First beat.\n\nSecond beat.';
        expect(normalizeDmNarrationParagraphs(text)).toBe(text);
    });

    it('splits a long wall of text into sentence paragraphs', () => {
        const wall =
            'Bari scans the room carefully. Fifi whispers about the trap. Grimbold studies the floor plates. The party edges toward the door.';
        expect(normalizeDmNarrationParagraphs(wall)).toBe(
            'Bari scans the room carefully.\n\nFifi whispers about the trap.\n\nGrimbold studies the floor plates.\n\nThe party edges toward the door.'
        );
    });

    it('leaves short narration unchanged', () => {
        const text = 'The door creaks open.';
        expect(normalizeDmNarrationParagraphs(text)).toBe(text);
    });

    it('during streaming, keeps the final incomplete sentence in one trailing paragraph', () => {
        const partial =
            'Bari scans the ancient forge room carefully for hidden traps and loose stonework. ' +
            'Fifi whispers urgently about the pressure plates near the bellows. ' +
            'Grimbold kneels to study the intricate floor mechanism';
        expect(normalizeDmNarrationParagraphs(partial, { streaming: true })).toBe(
            'Bari scans the ancient forge room carefully for hidden traps and loose stonework.\n\n' +
                'Fifi whispers urgently about the pressure plates near the bellows.\n\n' +
                'Grimbold kneels to study the intricate floor mechanism'
        );
    });
});
