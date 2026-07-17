import type { ResolvedRoll } from '@dnd/game-core/dice/resolveRolls';
import type { CharacterSheet, ChatMessage } from '@dnd/game-core/types';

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
    /** Combat scene mandate (party room + in-room enemies); duplicated in user content for small models. */
    combatSceneAuthority?: string;
    /** Compact exit lock from COMPASS NAV; duplicated in user content for small models. */
    spatialLock?: string;
    /** Hard token ceiling for this request; derived from NarrativeVerbosity. Overrides provider defaults. */
    maxTokens?: number;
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

export type LlmProvider = LLMProvider;
