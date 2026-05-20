import { describe, it, expect } from 'vitest';
import { parseStructuredResponse } from './parseStructuredResponse';
import { StructuredLlmParseError } from './structuredLlmDebug';
import { parseCompressedSummary } from '../../src/lib/game/bookkeeping/bookkeeping';

describe('parseStructuredResponse', () => {
    it('accepts plain prose for log compression', () => {
        const result = parseStructuredResponse(
            'The heroes cleared the goblin nest and found a silver key.',
            parseCompressedSummary
        );
        expect(result.summary).toContain('goblin nest');
    });

    it('still parses JSON envelopes', () => {
        const result = parseStructuredResponse(
            { response: '{"summary":"Compact recap."}' },
            parseCompressedSummary
        );
        expect(result).toEqual({ summary: 'Compact recap.' });
    });

    it('parses nested object envelopes without JSON braces', () => {
        const result = parseStructuredResponse(
            { result: { summary: 'Goblins cleared the cellar.' } },
            parseCompressedSummary
        );
        expect(result.summary).toContain('Goblins');
    });

    it('throws StructuredLlmParseError with debug when empty', () => {
        expect(() => parseStructuredResponse({}, parseCompressedSummary)).toThrow(StructuredLlmParseError);
        try {
            parseStructuredResponse({}, parseCompressedSummary);
        } catch (e) {
            expect(e).toBeInstanceOf(StructuredLlmParseError);
            expect((e as StructuredLlmParseError).debug.responseType).toBe('object');
            expect((e as StructuredLlmParseError).debug.topLevelKeys).toEqual([]);
        }
    });
});
