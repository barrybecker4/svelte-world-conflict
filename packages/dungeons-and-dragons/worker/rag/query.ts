import { logger } from 'multiplayer-framework/shared';
import type { DndWorkerEnv } from '../env';
import type { RagSnippet } from '../llm/types';
import { createEmbeddingProvider } from '../llm/index';
import chunks from '../../src/lib/data/srd/chunks.json';

interface SrdChunk {
    id: string;
    source: string;
    section: string;
    text: string;
}

const chunkMap = new Map((chunks as SrdChunk[]).map((c) => [c.id, c]));

export async function queryRules(env: DndWorkerEnv, queryText: string, topK = 5): Promise<RagSnippet[]> {
    const started = Date.now();
    const embedder = createEmbeddingProvider(env);
    const [vector] = await embedder.embed([queryText]);
    logger.info('[DndRAG] embed_done', { ms: Date.now() - started, queryChars: queryText.length });

    if (env.RULES_INDEX && vector) {
        try {
            const results = await env.RULES_INDEX.query(vector, { topK, returnMetadata: true });
            return (results.matches ?? []).map((m) => {
                const id = String(m.id);
                const stored = chunkMap.get(id);
                const meta = m.metadata as { section?: string } | undefined;
                return {
                    id,
                    section: stored?.section ?? meta?.section ?? 'SRD',
                    text: stored?.text ?? ''
                };
            }).filter((s) => s.text.length > 0);
        } catch {
            /* fall through to keyword */
        }
    }

    return keywordFallback(queryText, topK);
}

function keywordFallback(queryText: string, topK: number): RagSnippet[] {
    const terms = queryText.toLowerCase().split(/\W+/).filter((t) => t.length > 3);
    const scored = (chunks as SrdChunk[]).map((c) => {
        const hay = `${c.section} ${c.text}`.toLowerCase();
        let score = 0;
        for (const t of terms) {
            if (hay.includes(t)) score++;
        }
        return { chunk: c, score };
    });
    return scored
        .filter((s) => s.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, topK)
        .map((s) => ({ id: s.chunk.id, section: s.chunk.section, text: s.chunk.text }));
}
