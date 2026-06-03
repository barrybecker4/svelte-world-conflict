import { describe, expect, it } from 'vitest';
import { createInMemoryRagService, createRagService } from './index';
import { queryRules } from './query';
import type { DndWorkerEnv } from '../env';

const stubEnv = {
    DND_KV: {} as KVNamespace,
    DND_SESSION: {} as DurableObjectNamespace,
    AI: {} as Ai
} satisfies DndWorkerEnv;

describe('createRagService', () => {
    it('delegates queryRules to the keyword implementation', async () => {
        const service = createRagService(stubEnv);
        const direct = await queryRules(stubEnv, 'attack roll', 2);
        const viaService = await service.queryRules('attack roll', { topK: 2 });
        expect(viaService).toEqual(direct);
    });
});

describe('createInMemoryRagService', () => {
    it('returns fixed snippets without env bindings', async () => {
        const service = createInMemoryRagService(
            [{ id: 'r1', section: 'Combat', text: 'Roll d20.' }],
            [{ id: 'l1', section: 'Lore', text: 'Ancient grove.' }]
        );
        await expect(service.queryRules('anything')).resolves.toEqual([
            { id: 'r1', section: 'Combat', text: 'Roll d20.' }
        ]);
        await expect(service.queryLore('anything', { lorePackId: 'pack' })).resolves.toEqual([
            { id: 'l1', section: 'Lore', text: 'Ancient grove.' }
        ]);
    });
});
