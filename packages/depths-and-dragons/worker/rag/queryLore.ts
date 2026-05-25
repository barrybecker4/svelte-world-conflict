import { logger } from 'multiplayer-framework/shared';
import type { DndWorkerEnv } from '../env';
import type { RagSnippet } from '../llm/types';
import { createEmbeddingProvider } from '../llm/index';
import { useKeywordLoreRag } from './ragMode';
import { keywordSearchChunks } from './keywordSearch';
import { hydrateRagSnippet, type VectorizeChunkMetadata } from './hydrateSnippet';
import { getAllLoreChunkMaps, getLoreChunksForPack } from '../../src/lib/data/lore/loreChunks';

const globalChunkMap = getAllLoreChunkMaps();

export async function queryLore(
    env: DndWorkerEnv,
    lorePackId: string,
    queryText: string,
    topK = 3
): Promise<RagSnippet[]> {
    if (!lorePackId.trim()) return [];

    const packChunks = getLoreChunksForPack(lorePackId);
    if (packChunks.length === 0) return [];

    if (useKeywordLoreRag(env)) {
        logger.info('[DndLoreRAG] keyword_only', {
            lorePackId,
            queryChars: queryText.length,
            chunks: packChunks.length
        });
        return keywordSearchChunks(packChunks, queryText, topK);
    }

    const started = Date.now();
    const embedder = createEmbeddingProvider(env);
    const [vector] = await embedder.embed([queryText]);
    logger.info('[DndLoreRAG] embed_done', { ms: Date.now() - started, lorePackId });

    if (vector) {
        try {
            const results = await env.LORE_INDEX!.query(vector, {
                topK,
                returnMetadata: true,
                filter: { lorePackId }
            });
            const snippets = (results.matches ?? [])
                .map((m) => {
                    const id = String(m.id);
                    const stored = globalChunkMap.get(id);
                    const meta = m.metadata as VectorizeChunkMetadata | undefined;
                    if (meta?.lorePackId && meta.lorePackId !== lorePackId) return null;
                    const snippet = hydrateRagSnippet(id, stored, meta, 'Lore');
                    return snippet.text.length > 0 ? snippet : null;
                })
                .filter((s): s is RagSnippet => s !== null);
            if (snippets.length > 0) return snippets;
        } catch {
            /* fall through */
        }
    }

    logger.info('[DndLoreRAG] vectorize_fallback_keyword', { lorePackId });
    return keywordSearchChunks(packChunks, queryText, topK);
}
