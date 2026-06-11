import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { loadGame } from './loadGame';
import { mergeChatTails, mergeWorkerStateIntoGame } from './mergeWorkerState';
import type { DndWorkerEnv } from '../env';

function msg(id: string, t: number, text: string): ChatMessage {
    return { id, t, authorSlot: 0, kind: 'speech', text };
}

function minimalGame(chatTail: ChatMessage[]): GameRecord {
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
            chatTail
        },
        createdAt: 0,
        lastUpdateAt: 100
    };
}

describe('mergeChatTails', () => {
    it('keeps local messages missing from fresh', () => {
        const fresh = [msg('a', 1, 'old')];
        const local = [msg('a', 1, 'old'), msg('b', 2, 'dm reply')];
        expect(mergeChatTails(fresh, local)).toHaveLength(2);
    });
});

describe('mergeWorkerStateIntoGame', () => {
    it('prefers local chat tail union', () => {
        const fresh = minimalGame([msg('a', 1, 'x')]);
        const local = minimalGame([msg('a', 1, 'x'), msg('dm', 2, 'narrative')]);
        local.lastUpdateAt = 50;
        const merged = mergeWorkerStateIntoGame(fresh, local);
        expect(merged.dnd.chatTail).toHaveLength(2);
        expect(merged.lastUpdateAt).toBe(100);
    });
});

describe('loadGame', () => {
    const kvStore = new Map<string, string>();

    const env = {
        DND_KV: {
            get: async (key: string) => kvStore.get(key) ?? null,
            put: async (key: string, value: string) => {
                kvStore.set(key, value);
            }
        }
    } as unknown as DndWorkerEnv;

    beforeEach(() => {
        kvStore.clear();
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response(null, { status: 404 }))
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('falls back to DND_KV when shared state returns 404', async () => {
        const record = minimalGame([]);
        record.lastUpdateAt = 200;
        kvStore.set('dnd_game:dnd-test', JSON.stringify(record));

        const game = await loadGame(env, 'dnd-test');
        expect(game?.status).toBe('ACTIVE');
        expect(game?.lastUpdateAt).toBe(200);
    });
});
