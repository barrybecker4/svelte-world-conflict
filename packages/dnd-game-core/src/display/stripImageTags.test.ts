import { describe, it, expect } from 'vitest';
import { stripImageTagsForDisplay } from './stripImageTags';

describe('stripImageTagsForDisplay', () => {
    it('removes closed IMAGE tags', () => {
        const text = 'Hello\n<IMAGE>{"prompt":"dark hall"}</IMAGE>\nWorld';
        expect(stripImageTagsForDisplay(text)).toBe('Hello\n\nWorld');
    });

    it('removes malformed unclosed IMAGE lines', () => {
        const text = 'Narration\n<IMAGE>{"prompt:broken';
        expect(stripImageTagsForDisplay(text)).not.toContain('IMAGE');
    });

    it('removes bare prompt JSON lines without IMAGE tags', () => {
        const text =
            'The door opens.\n{"prompt:A throne room with flickering torches."}\nThey step inside.';
        expect(stripImageTagsForDisplay(text)).toBe('The door opens.\nThey step inside.');
    });
});
