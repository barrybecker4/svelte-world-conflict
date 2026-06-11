import { describe, expect, it, vi } from 'vitest';
import type { GameRecord } from '@dnd/game-core/types';
import { persistGameUpdate } from './persistGameUpdate';
import type { DmTurnHost } from '../dmTurn/types';

function minimalGame(): GameRecord {
    return {
        gameId: 'g1',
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
        lastUpdateAt: 1
    };
}

describe('persistGameUpdate', () => {
    it('saves, remembers, broadcasts, and notifies', async () => {
        const game = minimalGame();
        const rememberGame = vi.fn();
        const broadcastGameUpdate = vi.fn();
        const kvStore = new Map<string, string>();
        const host = {
            env: {
                SHARED_STATE_WORKER_URL: 'http://127.0.0.1:8787',
                PAGES_APP_URL: 'http://127.0.0.1:5177',
                DND_KV: {
                    put: async (key: string, value: string) => {
                        kvStore.set(key, value);
                    }
                }
            },
            rememberGame,
            broadcastGameUpdate
        } as unknown as DmTurnHost;

        vi.stubGlobal(
            'fetch',
            vi.fn(async () =>
                Response.json({ lastUpdateAt: 99 }, { status: 200 })
            )
        );

        await persistGameUpdate(host, 'g1', game);

        expect(rememberGame).toHaveBeenCalledWith(game);
        expect(broadcastGameUpdate).toHaveBeenCalledWith(
            'g1',
            game,
            expect.objectContaining({ type: 'gameUpdate' })
        );
        vi.unstubAllGlobals();
    });
});
