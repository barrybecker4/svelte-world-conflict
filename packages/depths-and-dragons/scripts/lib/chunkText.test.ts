import { describe, expect, it } from 'vitest';
import { chunkText } from './chunkText';

describe('chunkText', () => {
    it('returns no chunks for empty input', () => {
        expect(chunkText('', 'SRD')).toEqual([]);
    });

    it('drops paragraphs shorter than 40 characters', () => {
        const text = 'short.\n\n' + 'x'.repeat(50);
        const chunks = chunkText(text, 'SRD');
        expect(chunks).toHaveLength(1);
        expect(chunks[0]!.text.startsWith('x')).toBe(true);
    });

    it('numbers chunks starting from 0 and tags them with source', () => {
        const text = ['a'.repeat(60), 'b'.repeat(60), 'c'.repeat(60)].join('\n\n');
        const chunks = chunkText(text, 'SRD');
        expect(chunks.map((c) => c.id)).toEqual(['srd-chunk-0', 'srd-chunk-1', 'srd-chunk-2']);
        for (const c of chunks) expect(c.source).toBe('SRD');
    });

    it('builds a single-line section preview of up to 60 chars', () => {
        const text = 'Header line one\nHeader line two ' + 'x'.repeat(80);
        const [chunk] = chunkText(text, 'SRD');
        expect(chunk!.section.length).toBeLessThanOrEqual(60);
        expect(chunk!.section).not.toContain('\n');
        expect(chunk!.section.startsWith('Header line one Header line two')).toBe(true);
    });

    it('truncates the text payload to 2000 characters', () => {
        const long = 'x'.repeat(3000);
        const [chunk] = chunkText(long, 'SRD');
        expect(chunk!.text).toHaveLength(2000);
    });

    it('splits on blank-line boundaries with multiple newlines', () => {
        const text = ['p'.repeat(60), 'q'.repeat(60)].join('\n\n\n\n');
        expect(chunkText(text, 'SRD')).toHaveLength(2);
    });

    it('uses the supplied source name for every chunk', () => {
        const text = ['a'.repeat(60), 'b'.repeat(60)].join('\n\n');
        const chunks = chunkText(text, 'PHB');
        expect(chunks.every((c) => c.source === 'PHB')).toBe(true);
    });
});
