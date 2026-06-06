import { describe, expect, it } from 'vitest';
import { HybridLlmProvider } from './HybridLlmProvider';
import type { LLMProvider, NarrativeChunk, NarrativeRequest, StructuredRequest } from './types';

function stubProvider(name: string, narrativeModel: string): LLMProvider {
    return {
        name,
        narrativeModel,
        async *streamNarrative(_req: NarrativeRequest): AsyncIterable<NarrativeChunk> {
            yield { type: 'text', data: 'narrative' };
        },
        async generateStructured<T>(req: StructuredRequest<T>): Promise<T> {
            return req.parse({ ok: true }) as T;
        },
        async embed(texts: string[]) {
            return texts.map(() => [0.1]);
        }
    };
}

describe('HybridLlmProvider', () => {
    it('routes narrative to claude and structured to workers-ai', async () => {
        const narrative = stubProvider('claude', 'claude-sonnet-4-6');
        const structured = stubProvider('workers-ai', 'llama');
        const hybrid = new HybridLlmProvider(narrative, structured);

        expect(hybrid.name).toBe('claude+workers-ai');
        expect(hybrid.narrativeModel).toBe('claude-sonnet-4-6');

        const chunks: string[] = [];
        for await (const c of hybrid.streamNarrative({} as NarrativeRequest)) {
            if (c.type === 'text') chunks.push(c.data);
        }
        expect(chunks).toEqual(['narrative']);

        const parsed = await hybrid.generateStructured({
            system: '',
            user: '',
            schemaHint: '',
            parse: (raw) => raw as { ok: boolean }
        });
        expect(parsed).toEqual({ ok: true });

        const embed = await hybrid.embed(['a']);
        expect(embed).toEqual([[0.1]]);
    });
});
