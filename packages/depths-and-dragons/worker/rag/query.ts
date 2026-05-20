import { logger } from 'multiplayer-framework/shared';
import type { DndWorkerEnv } from '../env';
import type { RagSnippet } from '../llm/types';
import { createEmbeddingProvider } from '../llm/index';
import { useKeywordRag } from './ragMode';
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

/** Term overlap search over committed chunks.json; returns generic snippets if nothing matches. */
export function keywordSearch(queryText: string, topK: number): RagSnippet[] {
    const terms = queryText.toLowerCase().split(/\W+/).filter((t) => t.length > 3);
    const scored = allChunks.map((c) => {
        const hay = `${c.section} ${c.text}`.toLowerCase();
        let score = 0;
        for (const t of terms) {
            if (hay.includes(t)) score++;
        }
        return { chunk: c, score };
    });
    const ranked = scored
        .filter((s) => s.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, topK);
    const picks = ranked.length > 0 ? ranked : scored.slice(0, topK);
    return picks.map((s) => ({
        id: s.chunk.id,
        section: s.chunk.section,
        text: s.chunk.text
    }));
}
