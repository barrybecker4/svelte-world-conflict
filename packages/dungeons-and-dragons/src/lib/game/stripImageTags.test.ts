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
});
