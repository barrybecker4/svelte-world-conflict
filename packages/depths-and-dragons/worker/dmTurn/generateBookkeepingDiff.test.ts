import { describe, expect, it, vi } from 'vitest';
import { generateBookkeepingDiffWithRetry } from './generateBookkeepingDiff';
import { StructuredLlmParseError } from '../llm/structuredLlmDebug';
import type { LLMProvider } from '../llm/types';

describe('generateBookkeepingDiffWithRetry', () => {
    it('retries once then returns empty diff when parse keeps failing', async () => {
        const generateStructured = vi
            .fn()
            .mockRejectedValue(
                new StructuredLlmParseError('Failed to parse structured LLM response', {
                    coercedPreview: '{ invalid'
                })
            );
        const provider = { name: 'test', generateStructured } as unknown as LLMProvider;

        const result = await generateBookkeepingDiffWithRetry('g1', 'main', provider, {
            system: 'sys',
            user: 'user',
            schemaHint: 'hint'
        });

        expect(generateStructured).toHaveBeenCalledTimes(2);
        expect(result.parseFailed).toBe(true);
        expect(result.diff).toEqual({ deltas: [], events: [] });
    });

    it('returns parsed diff on first success', async () => {
        const diff = { deltas: [], events: [{ kind: 'combat', text: 'hit', actors: [] }] };
        const generateStructured = vi.fn().mockResolvedValue(diff);
        const provider = { name: 'test', generateStructured } as unknown as LLMProvider;

        const result = await generateBookkeepingDiffWithRetry('g1', 'main', provider, {
            system: 'sys',
            user: 'user',
            schemaHint: 'hint'
        });

        expect(generateStructured).toHaveBeenCalledTimes(1);
        expect(result.parseFailed).toBe(false);
        expect(result.diff).toEqual(diff);
    });
});
