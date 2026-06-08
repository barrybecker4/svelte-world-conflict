import type { LLMProvider, NarrativeChunk, NarrativeRequest, StructuredRequest } from './types';

const EMPTY_BOOKKEEPING = { deltas: [], events: [] };

export class E2eStubLlmProvider implements LLMProvider {
    name = 'e2e-stub';
    narrativeModel = 'e2e-stub';

    async *streamNarrative(_req: NarrativeRequest): AsyncIterable<NarrativeChunk> {
        yield { type: 'text', data: 'The torchlight flickers as you take in your surroundings.' };
        yield { type: 'done', data: '' };
    }

    async generateStructured<T>(req: StructuredRequest<T>): Promise<T> {
        const candidates: unknown[] = [EMPTY_BOOKKEEPING, { deltas: [] }, {}];
        for (const candidate of candidates) {
            const parsed = req.parse(candidate);
            if (parsed !== null) {
                return parsed;
            }
        }
        throw new Error('E2E stub LLM could not produce valid structured output');
    }

    async embed(texts: string[]): Promise<number[][]> {
        return texts.map(() => [0]);
    }
}
