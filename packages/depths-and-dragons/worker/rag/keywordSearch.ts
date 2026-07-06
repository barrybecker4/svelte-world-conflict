import type { RagSnippet } from '../llm/types';

export interface SearchableChunk {
    id: string;
    section: string;
    text: string;
}

/** Term overlap search; returns generic snippets if nothing matches. */
export function keywordSearchChunks(chunks: SearchableChunk[], queryText: string, topK: number): RagSnippet[] {
    const terms = queryText
        .toLowerCase()
        .split(/\W+/)
        .filter(t => t.length > 3);
    const scored = chunks.map(c => {
        const hay = `${c.section} ${c.text}`.toLowerCase();
        let score = 0;
        for (const t of terms) {
            if (hay.includes(t)) score++;
        }
        return { chunk: c, score };
    });
    const ranked = scored
        .filter(s => s.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, topK);
    const picks = ranked.length > 0 ? ranked : scored.slice(0, topK);
    return picks.map(s => ({
        id: s.chunk.id,
        section: s.chunk.section,
        text: s.chunk.text
    }));
}
