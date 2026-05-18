import { describe, it, expect } from 'vitest';
import { parseStructuredResponse } from './parseStructuredResponse';
import { parseCompressedSummary } from '../../src/lib/game/bookkeeping';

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
});
