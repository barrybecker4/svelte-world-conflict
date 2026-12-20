import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameRecord } from '#lib/server/storage/GameStorage.js';

// In-memory stand-in for KV + Durable Object storage.
const store = new Map<string, GameRecord>();

vi.mock('#lib/server/storage/GameStorage.js', () => ({
    GameStorage: {
        create: () => ({
            getGame: async (id: string) => {
                const g = store.get(id);
                return g ? structuredClone(g) : null;
            },
            saveGame: async (g: GameRecord) => {
                store.set(g.gameId, structuredClone(g));
            }
        })
    }
}));

vi.mock('#lib/server/websocket/WebSocketNotifier.js', () => {
    const noop = async () => {};
    return {
        WebSocketNotifications: new Proxy({}, { get: () => noop })
    };
});

vi.mock('multiplayer-framework/shared', async importOriginal => {
    const actual = await importOriginal<typeof import('multiplayer-framework/shared')>();
    return { ...actual, notifyLobbyRosterChange: async () => {} };
});

const { createGameRecord } = await import('#lib/server/gameCreation.js');
const { handleWorldConflictJoin } = await import('./joinRouteHandler');
const { fillRemainingSlotsWithAI } = await import('./pendingRoster');

/** Same lobby shape as wc-2c3ace797177: host (Set), AI, two Open slots. */
function createLobby(): GameRecord {
    const record = createGameRecord({
        playerName: 'ChiefOfStaff',
        gameType: 'MULTIPLAYER',
        playerSlots: [
            { slotIndex: 0, type: 'Set', customName: 'ChiefOfStaff', name: 'ChiefOfStaff', defaultName: 'Emerald' },
            { slotIndex: 1, type: 'AI', customName: '', name: 'Crimson', defaultName: 'Crimson' },
            { slotIndex: 2, type: 'Open', customName: '', name: 'Amber', defaultName: 'Amber' },
            { slotIndex: 3, type: 'Open', customName: '', name: 'Lavender', defaultName: 'Lavender' }
        ],
        settings: { mapSize: 'Small', aiDifficulty: 'Nice', maxTurns: 15, timeLimit: 30 }
    });
    store.set(record.gameId, structuredClone(record));
    return record;
}

async function join(gameId: string, playerName: string, slotIndex?: number) {
    const res = await handleWorldConflictJoin({
        params: { gameId },
        request: new Request('http://test/join', { method: 'POST', body: JSON.stringify({ playerName, slotIndex }) }),
        platform: {} as App.Platform
    } as never);
    return { status: res.status, body: (await res.json()) as any };
}

describe('host + AI + two human joins', () => {
    beforeEach(() => store.clear());

    it('honors slotIndex and rejects a lost seat without substituting the first open slot', async () => {
        const { gameId } = createLobby();
        expect((await join(gameId, 'Ada', 3)).body.player.slotIndex).toBe(3);
        expect((await join(gameId, 'Bob', 3)).status).toBeGreaterThanOrEqual(400);
        expect(store.get(gameId)!.players.map(p => p.slotIndex)).toEqual([0, 1, 3]);
    });

    it('auto-starts with the host seated when the last open slot fills', async () => {
        const { gameId } = createLobby();
        expect(store.get(gameId)!.players.map(p => p.slotIndex)).toEqual([0, 1]);

        const s = await join(gameId, 'Strategizer');
        expect(s.status).toBe(200);
        expect(s.body.player.slotIndex).toBe(2);
        expect(store.get(gameId)!.status).toBe('PENDING');

        const r = await join(gameId, 'Researcher');
        expect(r.status).toBe(200);
        expect(r.body.gameStarted).toBe(true);
        expect(r.body.player.slotIndex).toBe(3);

        const started = store.get(gameId)!;
        expect(started.status).toBe('ACTIVE');
        const roster = started.players.map(p => [p.slotIndex, p.name]);
        expect(roster).toEqual([
            [0, 'ChiefOfStaff'],
            [1, 'Crimson'],
            [2, 'Strategizer'],
            [3, 'Researcher']
        ]);
        expect(started.worldConflictState.players.map(p => p.slotIndex)).toEqual([0, 1, 2, 3]);
        expect(Object.keys(started.worldConflictState.faithByPlayer).sort()).toEqual(['0', '1', '2', '3']);
    });

    it('auto-start restores a host missing from players instead of starting without them', async () => {
        const { gameId } = createLobby();
        await join(gameId, 'Strategizer');
        // Simulate the corrupted roster seen live: host gone from players before the last join.
        const g = store.get(gameId)!;
        store.set(gameId, { ...g, players: g.players.filter(p => p.slotIndex !== 0) });

        const r = await join(gameId, 'Researcher');
        expect(r.body.gameStarted).toBe(true);
        const started = store.get(gameId)!;
        expect(started.players.map(p => [p.slotIndex, p.name])).toEqual([
            [0, 'ChiefOfStaff'],
            [1, 'Crimson'],
            [2, 'Strategizer'],
            [3, 'Researcher']
        ]);
        expect(started.worldConflictState.players.map(p => p.slotIndex)).toEqual([0, 1, 2, 3]);
    });

    it('start-game roster helper agrees', () => {
        const lobby = createLobby();
        const roster = fillRemainingSlotsWithAI({ ...lobby, players: [lobby.players[1]] }, 'Nice');
        expect(roster.map(p => p.slotIndex)).toEqual([0, 1, 2, 3]);
        expect(roster[0]).toMatchObject({ name: 'ChiefOfStaff', isAI: false });
    });
});
