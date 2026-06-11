import type { DndWorkerEnv } from '../env';

export const GAME_KV_PREFIX = 'dnd_game:';

export function gameKvKey(gameId: string): string {
    return `${GAME_KV_PREFIX}${gameId}`;
}

export function sharedStateBase(env: DndWorkerEnv): string {
    return env.SHARED_STATE_WORKER_URL ?? 'http://localhost:8787';
}

export function isLocalWorkerDev(env: DndWorkerEnv): boolean {
    const url = env.PAGES_APP_URL ?? env.SESSION_PUBLIC_URL ?? '';
    return url.includes('127.0.0.1') || url.includes('localhost');
}
