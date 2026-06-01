import type { DndWorkerEnv } from '../env';
import type { RagSnippet } from '../llm/types';
import { queryRules as queryRulesImpl } from './query';
import { queryLore as queryLoreImpl } from './queryLore';

export type { RagSnippet } from '../llm/types';

export interface RagQueryOpts {
    topK?: number;
    /** Required for lore retrieval; omit or empty pack returns no lore snippets. */
    lorePackId?: string;
}

export interface RagService {
    queryRules(query: string, opts?: RagQueryOpts): Promise<RagSnippet[]>;
    queryLore(query: string, opts?: RagQueryOpts): Promise<RagSnippet[]>;
}

export function createRagService(env: DndWorkerEnv): RagService {
    return {
        queryRules(query, opts) {
            return queryRulesImpl(env, query, opts?.topK ?? 5);
        },
        queryLore(query, opts) {
            const lorePackId = opts?.lorePackId ?? '';
            return queryLoreImpl(env, lorePackId, query, opts?.topK ?? 3);
        }
    };
}

/** In-memory RAG for unit tests (no Vectorize / embed). */
export function createInMemoryRagService(
    rules: RagSnippet[] = [],
    lore: RagSnippet[] = []
): RagService {
    return {
        async queryRules() {
            return rules;
        },
        async queryLore() {
            return lore;
        }
    };
}

export { queryRules, keywordSearch } from './query';
export { queryLore } from './queryLore';
