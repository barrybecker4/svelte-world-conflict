import { describe, it, expect } from 'vitest';
import { parseImageTag, batchNarrativeTokens, recoverNarrationAfterImageParse } from './parseImageTag';

describe('parseImageTag', () => {
    it('extracts image prompt and strips tag', () => {
        const n = 'The door opens.\n<IMAGE>{"prompt":"dark hall"}</IMAGE>';
        const { clean, prompt } = parseImageTag(n);
        expect(prompt).toBe('dark hall');
        expect(clean).toContain('The door opens.');
        expect(clean).not.toContain('IMAGE');
    });

    it('strips malformed unclosed tag at end and recovers prompt from loose JSON', () => {
        const n =
            'The vines hold them.\n<IMAGE>{"prompt:The kobolds are trapped in thorny vines"}';
        const { clean, prompt } = parseImageTag(n);
        expect(clean).toContain('The vines hold them.');
        expect(clean).not.toContain('IMAGE');
        expect(prompt).toContain('kobolds');
    });

    it('strips orphan tag without extracting prompt when unparseable', () => {
        const n = 'End.\n<IMAGE>not json at all';
        const { clean, prompt } = parseImageTag(n);
        expect(clean).toContain('End.');
        expect(clean).not.toContain('IMAGE');
        expect(prompt).toBeNull();
    });

    it('does not swallow a long stream after an unclosed leading IMAGE tag', () => {
        const narration =
            'Druidica finds a crack in the wall where cold air escapes, hinting at a hidden entrance.';
        const leak = 'RELEVANT RULES:\n[SRD §1]\nRules.\n\nPLAYER TURN(S):\n[Druidica / action] look';
        const raw = `<IMAGE>{"prompt":"hidden door"}\n${leak}\n\n${narration}`;
        const { clean, prompt } = parseImageTag(raw);
        expect(prompt).toContain('hidden door');
        expect(clean).toContain('Druidica finds a crack');
        expect(clean.length).toBeGreaterThan(40);
    });

    it('preserves body when a closed IMAGE tag wraps prompt-leak content', () => {
        const inner = `{"prompt":"torchlit hall"}\nRELEVANT RULES:\nrules\n\nPLAYER TURN(S):\n[PC / action] look\n\nThe hall opens.`;
        const raw = `Before.\n<IMAGE>${inner}</IMAGE>\nAfter.`;
        const { clean, prompt } = parseImageTag(raw);
        expect(prompt).toBe('torchlit hall');
        expect(clean).toContain('Before.');
        expect(clean).toContain('The hall opens.');
    });
});

describe('recoverNarrationAfterImageParse', () => {
    it('recovers text when a leading IMAGE tag wraps the stream', () => {
        const narration = 'The passage opens into a mossy chamber.';
        const raw = `<IMAGE>{"prompt":"mossy chamber"}\nRELEVANT RULES:\nrules\n\n${narration}`;
        expect(recoverNarrationAfterImageParse(raw)).toContain(narration);
        expect(parseImageTag(raw).clean).toContain(narration);
    });
});

describe('batchNarrativeTokens', () => {
    it('returns at least one batch', () => {
        const batches = batchNarrativeTokens('hello world');
        expect(batches.length).toBeGreaterThan(0);
    });
});
