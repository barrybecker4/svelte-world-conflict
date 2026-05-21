import type { DndWorkerEnv } from './env';

const GAME_KV_PREFIX = 'dnd_game:';

function gameKvKey(gameId: string): string {
    return `${GAME_KV_PREFIX}${gameId}`;
}

function sharedStateBase(env: DndWorkerEnv): string {
    return env.SHARED_STATE_WORKER_URL ?? 'http://localhost:8787';
}

async function deleteSharedGameState(env: DndWorkerEnv, gameId: string): Promise<void> {
    try {
        await fetch(`${sharedStateBase(env)}/state?gameId=${encodeURIComponent(gameId)}`, {
            method: 'DELETE'
        });
    } catch {
        /* shared worker may be offline */
    }
}

async function deleteR2SceneImages(env: DndWorkerEnv, gameId: string): Promise<number> {
    const bucket = env.SCENE_IMAGES;
    if (!bucket) return 0;

    const prefix = `images/${gameId}/`;
    let deleted = 0;
    let cursor: string | undefined;

    do {
        const page = await bucket.list({ prefix, cursor });
        await Promise.all(page.objects.map((obj) => bucket.delete(obj.key)));
        deleted += page.objects.length;
        cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);

    return deleted;
}

export interface DeleteGameArtifactsResult {
    kvDeleted: boolean;
    r2ObjectsDeleted: number;
}

/** Remove session-worker-owned artifacts for a game (KV mirror, R2 scenes, shared state). */
export async function deleteGameArtifacts(
    env: DndWorkerEnv,
    gameId: string
): Promise<DeleteGameArtifactsResult> {
    await env.DND_KV.delete(gameKvKey(gameId));
    const r2ObjectsDeleted = await deleteR2SceneImages(env, gameId);
    await deleteSharedGameState(env, gameId);
    return { kvDeleted: true, r2ObjectsDeleted };
}
