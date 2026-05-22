import type { DndWorkerEnv } from '../env';

/** `keyword` = chunks.json term search only (no embed). `vectorize` = embed + RULES_INDEX when bound. */
export type RagMode = 'keyword' | 'vectorize';

export function parseRagMode(raw: string | undefined): RagMode | undefined {
    const mode = raw?.trim().toLowerCase();
    if (mode === 'keyword' || mode === 'vectorize') return mode;
    return undefined;
}

/** True when RAG should skip Workers AI embeddings and use keyword search over chunks.json. */
export function useKeywordRag(env: Pick<DndWorkerEnv, 'RAG_MODE' | 'RULES_INDEX'>): boolean {
    const explicit = parseRagMode(env.RAG_MODE);
    if (explicit === 'keyword') return true;
    if (explicit === 'vectorize') return !env.RULES_INDEX;
    return !env.RULES_INDEX;
}

/** True when lore RAG should use keyword search over committed lore chunks.json. */
export function useKeywordLoreRag(env: Pick<DndWorkerEnv, 'RAG_MODE' | 'LORE_INDEX'>): boolean {
    const explicit = parseRagMode(env.RAG_MODE);
    if (explicit === 'keyword') return true;
    if (explicit === 'vectorize') return !env.LORE_INDEX;
    return !env.LORE_INDEX;
}
