import { describe, expect, it, vi, afterEach } from 'vitest';
import { loadGame, saveGame } from './saveGame';
import type { MqWorkerEnv } from '../env';
import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';

function envWithKv(kvGet: string | null = null): MqWorkerEnv {
    return {
        MQ_KV: {
            get: vi.fn().mockResolvedValue(kvGet),
            put: vi.fn().mockResolvedValue(undefined)
        },
        SHARED_STATE_WORKER_URL: 'http://127.0.0.1:8787',
        PAGES_APP_URL: 'http://127.0.0.1:5178',
        SESSION_PUBLIC_URL: 'http://127.0.0.1:8790'
    } as unknown as MqWorkerEnv;
}

/** Never resolves unless AbortSignal fires — mirrors a hung workerd. */
function hangingFetch(_url: string | URL | Request, init?: RequestInit): Promise<Response> {
    return new Promise((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) return;
        if (signal.aborted) {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
            return;
        }
        signal.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
    });
}

describe('shared worker fetch timeout', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('loadGame falls back to KV when shared fetch hangs past timeout', async () => {
        vi.stubGlobal('fetch', vi.fn(hangingFetch));
        const game = { gameId: 'g1', status: 'PENDING' } as MasteryQuestGameRecord;
        const env = envWithKv(JSON.stringify(game));

        const result = await loadGame(env, 'g1');
        expect(result?.gameId).toBe('g1');
    }, 10_000);

    it('saveGame falls back to KV locally when shared fetch hangs', async () => {
        vi.stubGlobal('fetch', vi.fn(hangingFetch));
        const game = { gameId: 'g1', status: 'PENDING' } as MasteryQuestGameRecord;
        const env = envWithKv();

        const ts = await saveGame(env, game);
        expect(ts).toBeGreaterThan(0);
        expect(env.MQ_KV.put).toHaveBeenCalled();
    }, 10_000);
});
