import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { DndWorkerEnv } from '../env';

const embed = vi.fn();

vi.mock('../llm/index', () => ({
    createEmbeddingProvider: () => ({ embed })
}));

import { keywordSearch, queryRules } from './query';

describe('keywordSearch', () => {
    it('ranks chunks by term overlap', () => {
        const snippets = keywordSearch('attack roll damage', 3);
        expect(snippets.length).toBeGreaterThan(0);
        expect(snippets[0]?.text).toMatch(/attack/i);
    });

    it('returns default chunks when no terms match', () => {
        const snippets = keywordSearch('xyzzy', 2);
        expect(snippets).toHaveLength(2);
    });
});

describe('queryRules', () => {
    beforeEach(() => {
        embed.mockReset();
    });

    it('skips embedding without RULES_INDEX', async () => {
        const snippets = await queryRules({} as DndWorkerEnv, 'attack roll damage');
        expect(embed).not.toHaveBeenCalled();
        expect(snippets.length).toBeGreaterThan(0);
    });

    it('skips embedding when RAG_MODE=keyword even with RULES_INDEX', async () => {
        const query = vi.fn();
        const env = { RAG_MODE: 'keyword', RULES_INDEX: { query } } as unknown as DndWorkerEnv;
        await queryRules(env, 'attack roll');
        expect(embed).not.toHaveBeenCalled();
        expect(query).not.toHaveBeenCalled();
    });

    it('embeds when RAG_MODE=vectorize and RULES_INDEX is configured', async () => {
        embed.mockResolvedValue([[0.1, 0.2]]);
        const query = vi.fn().mockResolvedValue({ matches: [] });
        const env = { RAG_MODE: 'vectorize', RULES_INDEX: { query } } as unknown as DndWorkerEnv;
        await queryRules(env, 'attack');
        expect(embed).toHaveBeenCalledWith(['attack']);
        expect(query).toHaveBeenCalled();
    });

    it('hydrates snippet text from Vectorize metadata when not in chunks.json', async () => {
        embed.mockResolvedValue([[0.1, 0.2]]);
        const query = vi.fn().mockResolvedValue({
            matches: [
                {
                    id: 'srd-chunk-full-only',
                    metadata: {
                        section: 'Concentration',
                        text: 'If you take damage while concentrating, make a Constitution save.'
                    }
                }
            ]
        });
        const env = { RAG_MODE: 'vectorize', RULES_INDEX: { query } } as unknown as DndWorkerEnv;
        const snippets = await queryRules(env, 'concentration damage');
        expect(snippets).toHaveLength(1);
        expect(snippets[0]?.section).toBe('Concentration');
        expect(snippets[0]?.text).toMatch(/Constitution save/i);
    });
});
