import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { chunkText, chunkMarkdownSrd } from './chunkText';

const fixturePath = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/srd-excerpt.md');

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

describe('chunkMarkdownSrd', () => {
    it('chunks fixture by heading with section labels', () => {
        const markdown = readFileSync(fixturePath, 'utf8');
        const chunks = chunkMarkdownSrd(markdown);
        expect(chunks.length).toBeGreaterThanOrEqual(3);
        expect(chunks.some((c) => c.section === 'Making an Attack')).toBe(true);
        expect(chunks.some((c) => c.section === 'Concentration')).toBe(true);
        expect(chunks.every((c) => c.source === 'SRD 5.2')).toBe(true);
    });

    it('assigns sequential ids', () => {
        const markdown = readFileSync(fixturePath, 'utf8');
        const chunks = chunkMarkdownSrd(markdown);
        expect(chunks.map((c) => c.id)).toEqual(chunks.map((_, i) => `srd-chunk-${i}`));
    });

    it('respects max text length', () => {
        const body = 'x'.repeat(3000);
        const chunks = chunkMarkdownSrd(`# Long Section\n\n${body}`);
        expect(chunks[0]!.text).toHaveLength(2000);
    });

    it('merges short paragraphs within a section', () => {
        const markdown = [
            '# Test',
            '',
            'First short paragraph that is still long enough to pass.',
            '',
            'Second short paragraph that is also long enough to pass filter.'
        ].join('\n');
        const chunks = chunkMarkdownSrd(markdown);
        expect(chunks).toHaveLength(1);
        expect(chunks[0]!.text).toContain('First short');
        expect(chunks[0]!.text).toContain('Second short');
    });
});
