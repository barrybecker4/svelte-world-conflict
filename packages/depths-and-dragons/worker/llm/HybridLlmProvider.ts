import type { LLMProvider, NarrativeChunk, NarrativeRequest, StructuredRequest } from './types';

/**
 * Claude for narrative quality; Workers AI for structured JSON (beat plan, bookkeeping, sheet sync).
 * Cuts Anthropic calls per turn from ~5 to ~1 and reduces 429 rate-limit failures.
 */
export class HybridLlmProvider implements LLMProvider {
    readonly name: string;
    readonly narrativeModel: string;

    constructor(
        private narrative: LLMProvider,
        private structured: LLMProvider
    ) {
        this.narrativeModel = narrative.narrativeModel;
        this.name = `${narrative.name}+${structured.name}`;
    }

    streamNarrative(req: NarrativeRequest): AsyncIterable<NarrativeChunk> {
        return this.narrative.streamNarrative(req);
    }

    generateStructured<T>(req: StructuredRequest<T>): Promise<T> {
        return this.structured.generateStructured(req);
    }

    embed(texts: string[]): Promise<number[][]> {
        return this.structured.embed(texts);
    }
}
