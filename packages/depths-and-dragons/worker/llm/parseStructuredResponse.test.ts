import { describe, it, expect } from 'vitest';
import { parseStructuredResponse } from './parseStructuredResponse';
import { StructuredLlmParseError } from './structuredLlmDebug';
import { parseCompressedSummary } from '@dnd/game-core/bookkeeping/bookkeeping';

describe('parseStructuredResponse', () => {
    it('parses direct summary JSON', () => {
        const result = parseStructuredResponse(
            { summary: 'The heroes cleared the goblin nest.' },
            parseCompressedSummary
        );
        expect(result.summary).toContain('goblin nest');
    });

    it('parses response string envelope', () => {
        const result = parseStructuredResponse(
            { response: '{"summary":"Compact recap."}' },
            parseCompressedSummary
        );
        expect(result).toEqual({ summary: 'Compact recap.' });
    });

    it('parses response object envelope', () => {
        const result = parseStructuredResponse(
            { response: { summary: 'Goblins cleared the cellar.' } },
            parseCompressedSummary
        );
        expect(result.summary).toContain('Goblins');
    });

    it('rejects plain prose without JSON', () => {
        expect(() =>
            parseStructuredResponse(
                'The heroes cleared the goblin nest and found a silver key.',
                parseCompressedSummary
            )
        ).toThrow(StructuredLlmParseError);
    });

    it('rejects result envelope without response', () => {
        expect(() =>
            parseStructuredResponse(
                { result: { summary: 'Goblins cleared the cellar.' } },
                parseCompressedSummary
            )
        ).toThrow(StructuredLlmParseError);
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
