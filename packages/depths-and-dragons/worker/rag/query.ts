import { logger } from 'multiplayer-framework/shared';
import type { DndWorkerEnv } from '../env';
import type { RagSnippet } from '../llm/types';
import { createEmbeddingProvider } from '../llm/index';
import { useKeywordRag } from './ragMode';
import { keywordSearchChunks } from './keywordSearch';
import chunks from '../../src/lib/data/srd/chunks.json';

interface SrdChunk {
    id: string;
    source: string;
    section: string;
    text: string;
}

const chunkMap = new Map((chunks as SrdChunk[]).map((c) => [c.id, c]));
const allChunks = chunks as SrdChunk[];

export async function queryRules(env: DndWorkerEnv, queryText: string, topK = 5): Promise<RagSnippet[]> {
    if (useKeywordRag(env)) {
        logger.info('[DndRAG] keyword_only', {
            queryChars: queryText.length,
            ragMode: env.RAG_MODE ?? 'default',
            hasRulesIndex: Boolean(env.RULES_INDEX)
        });
        return keywordSearch(queryText, topK);
    }

    const started = Date.now();
    const embedder = createEmbeddingProvider(env);
    const [vector] = await embedder.embed([queryText]);
    logger.info('[DndRAG] embed_done', { ms: Date.now() - started, queryChars: queryText.length });

    if (vector) {
        try {
            const results = await env.RULES_INDEX!.query(vector, { topK, returnMetadata: true });
            const snippets = (results.matches ?? [])
                .map((m) => {
                    const id = String(m.id);
                    const stored = chunkMap.get(id);
                    const meta = m.metadata as { section?: string } | undefined;
                    return {
                        id,
                        section: stored?.section ?? meta?.section ?? 'SRD',
                        text: stored?.text ?? ''
                    };
                })
                .filter((s) => s.text.length > 0);
            if (snippets.length > 0) return snippets;
        } catch {
            /* fall through to keyword */
        }
    }

    logger.info('[DndRAG] vectorize_fallback_keyword', { queryChars: queryText.length });
    return keywordSearch(queryText, topK);
}

/** Term overlap search over committed SRD chunks.json. */
export function keywordSearch(queryText: string, topK: number): RagSnippet[] {
    return keywordSearchChunks(allChunks, queryText, topK);
}
