import type { RagSnippet } from '../llm/types';

export interface VectorizeChunkMetadata {
    source?: string;
    section?: string;
    text?: string;
    lorePackId?: string;
}

export interface StoredChunk {
    section: string;
    text: string;
}

export function hydrateRagSnippet(
    id: string,
    stored: StoredChunk | undefined,
    meta: VectorizeChunkMetadata | undefined,
    fallbackSection: string
): RagSnippet {
    return {
        id,
        section: stored?.section ?? meta?.section ?? fallbackSection,
        text: stored?.text ?? meta?.text ?? ''
    };
}
