import { describe, it, expect, vi, beforeEach } from 'vitest';
import { deleteGameArtifacts } from './deleteGameArtifacts';
import type { DndWorkerEnv } from './env';

describe('deleteGameArtifacts', () => {
    const kvDelete = vi.fn();
    const r2Delete = vi.fn();
    let listPages: Array<{ objects: { key: string }[]; truncated: boolean; cursor?: string }>;

    beforeEach(() => {
        kvDelete.mockReset();
        r2Delete.mockReset();
        listPages = [
            {
                objects: [{ key: 'images/dnd-abc/1.jpeg' }, { key: 'images/dnd-abc/2.jpeg' }],
                truncated: false
            }
        ];
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(new Response(null, { status: 200 }))
        );
    });

    it('deletes KV key, R2 prefix objects, and shared state', async () => {
        const list = vi.fn(async () => listPages.shift() ?? { objects: [], truncated: false });
        const env = {
            DND_KV: { delete: kvDelete },
            SCENE_IMAGES: { list, delete: r2Delete },
            SHARED_STATE_WORKER_URL: 'http://localhost:8787'
        } as unknown as DndWorkerEnv;

        const result = await deleteGameArtifacts(env, 'dnd-abc');

        expect(kvDelete).toHaveBeenCalledWith('dnd_game:dnd-abc');
        expect(r2Delete).toHaveBeenCalledTimes(2);
        expect(fetch).toHaveBeenCalledWith(
            'http://localhost:8787/state?gameId=dnd-abc',
            expect.objectContaining({ method: 'DELETE' })
        );
        expect(result.r2ObjectsDeleted).toBe(2);
    });

    it('skips R2 when bucket is not configured', async () => {
        const env = {
            DND_KV: { delete: kvDelete },
            SHARED_STATE_WORKER_URL: 'http://localhost:8787'
        } as unknown as DndWorkerEnv;

        const result = await deleteGameArtifacts(env, 'dnd-xyz');
        expect(result.r2ObjectsDeleted).toBe(0);
        expect(r2Delete).not.toHaveBeenCalled();
    });
});
