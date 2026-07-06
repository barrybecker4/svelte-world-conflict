import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import type { GameRecord } from '@dnd/game-core/types';
import { saveGame } from './saveGame';
import type { DndWorkerEnv } from '../env';

function minimalGame(): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'A', color: '#f00' }],
        dnd: {
            scenarioId: 's',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: 0,
        lastUpdateAt: 100
    };
}

describe('saveGame fail-fast', () => {
    const kvStore = new Map<string, string>();

    beforeEach(() => {
        kvStore.clear();
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response(null, { status: 503 }))
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    function env(pagesUrl?: string): DndWorkerEnv {
        return {
            DND_KV: {
                get: async (key: string) => kvStore.get(key) ?? null,
                put: async (key: string, value: string) => {
                    kvStore.set(key, value);
                }
            },
            PAGES_APP_URL: pagesUrl
        } as unknown as DndWorkerEnv;
    }

    it('throws when shared worker fails outside local dev', async () => {
        const game = minimalGame();
        await expect(saveGame(env('https://depths.example.com'), game)).rejects.toThrow(
            'Shared state worker save failed'
        );
        expect(kvStore.size).toBe(0);
    });

    it('falls back to KV when shared worker fails in local dev', async () => {
        const game = minimalGame();
        const ts = await saveGame(env('http://127.0.0.1:5177'), game);
        expect(ts).toBeGreaterThan(0);
        expect(kvStore.has('dnd_game:dnd-test')).toBe(true);
    });
});
