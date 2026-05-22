import { describe, it, expect } from 'vitest';
import { queryLore } from './queryLore';
import type { DndWorkerEnv } from '../env';

describe('queryLore', () => {
    it('returns snippets for bundled pack in keyword mode', async () => {
        const env = { RAG_MODE: 'keyword' } as DndWorkerEnv;
        const snippets = await queryLore(env, 'sunless-citadel', 'Belak druid sapling grove', 3);
        expect(snippets.length).toBeGreaterThan(0);
        expect(snippets[0]!.text.length).toBeGreaterThan(0);
    });

    it('returns empty for unknown pack', async () => {
        const env = { RAG_MODE: 'keyword' } as DndWorkerEnv;
        const snippets = await queryLore(env, 'unknown-pack', 'query', 3);
        expect(snippets).toEqual([]);
    });

    it('returns empty for blank lorePackId', async () => {
        const env = { RAG_MODE: 'keyword' } as DndWorkerEnv;
        const snippets = await queryLore(env, '', 'query', 3);
        expect(snippets).toEqual([]);
    });
});
