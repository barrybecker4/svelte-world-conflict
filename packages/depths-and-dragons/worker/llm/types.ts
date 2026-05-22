import type { ResolvedRoll } from '../../src/lib/game/dice/resolveRolls';
import type { CharacterSheet, ChatMessage } from '../../src/lib/game/types';

export interface RagSnippet {
    id: string;
    section: string;
    text: string;
}

export interface NarrativeRequest {
    system: string;
    rules: RagSnippet[];
    lore: RagSnippet[];
    history: ChatMessage[];
    userBatch: ChatMessage[];
    sheets: Record<string, CharacterSheet>;
    resolvedRolls?: ResolvedRoll[];
}

export interface NarrativeChunk {
    type: 'text' | 'image_signal' | 'done';
    data: string;
}

export interface StructuredRequest<T> {
    system: string;
    user: string;
    schemaHint: string;
    parse: (raw: unknown) => T | null;
}

export interface LLMProvider {
    name: string;
    /** Model id used for DM narrative streaming. */
    narrativeModel: string;
    streamNarrative(req: NarrativeRequest): AsyncIterable<NarrativeChunk>;
    generateStructured<T>(req: StructuredRequest<T>): Promise<T>;
    embed(texts: string[]): Promise<number[][]>;
}
