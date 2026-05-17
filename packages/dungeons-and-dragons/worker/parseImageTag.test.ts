import { describe, it, expect } from 'vitest';
import { parseImageTag, batchNarrativeTokens } from './parseImageTag';

describe('parseImageTag', () => {
    it('extracts image prompt and strips tag', () => {
        const n = 'The door opens.\n<IMAGE>{"prompt":"dark hall"}</IMAGE>';
        const { clean, prompt } = parseImageTag(n);
        expect(prompt).toBe('dark hall');
        expect(clean).not.toContain('IMAGE');
    });

    it('strips malformed unclosed tag and recovers prompt from loose JSON', () => {
        const n =
            'The vines hold them.\n<IMAGE>{"prompt:The kobolds are trapped in thorny vines"}';
        const { clean, prompt } = parseImageTag(n);
        expect(clean).not.toContain('IMAGE');
        expect(prompt).toContain('kobolds');
    });

    it('strips orphan tag without extracting prompt when unparseable', () => {
        const n = 'End.\n<IMAGE>not json at all';
        const { clean, prompt } = parseImageTag(n);
        expect(clean).not.toContain('IMAGE');
        expect(prompt).toBeNull();
    });
});

describe('batchNarrativeTokens', () => {
    it('returns at least one batch', () => {
        const batches = batchNarrativeTokens('hello world');
        expect(batches.length).toBeGreaterThan(0);
    });
});
