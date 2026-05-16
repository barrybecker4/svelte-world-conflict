import { describe, it, expect } from 'vitest';
import { parseImageTag, batchNarrativeTokens } from './parseImageTag';

describe('parseImageTag', () => {
    it('extracts image prompt and strips tag', () => {
        const n = 'The door opens.\n<IMAGE>{"prompt":"dark hall"}</IMAGE>';
        const { clean, prompt } = parseImageTag(n);
        expect(prompt).toBe('dark hall');
        expect(clean).not.toContain('IMAGE');
    });
});

describe('batchNarrativeTokens', () => {
    it('returns at least one batch', () => {
        const batches = batchNarrativeTokens('hello world');
        expect(batches.length).toBeGreaterThan(0);
    });
});
