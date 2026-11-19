import { describe, it, expect, vi } from 'vitest';
import { reloadActiveLoopIfStorageIsNewer, type ActiveLoopEntry } from '../loop/gameLoopMerge';
import { deserializeGameState } from '#lib/game/state/gameStateDeserializer.js';
import { serializeGameState } from '#lib/game/state/gameStateSerializer.js';
import { minimalGameState, minimalCompany } from '#lib/game/ai/__tests__/aiTestHelpers.js';
import { TimeControlImpl } from '#lib/game/time/TimeControl.js';
import { hydrateGameState, createSharePriceSidecar } from '#lib/game/simulation/hydrateGameState.js';
import type { GameRecord } from '#lib/game/types.js';
import type { GameStorage } from '#lib/server/storage/GameStorage.js';

function makeActive(lastUpdateAt: number, tickCount: number): ActiveLoopEntry {
    const state = minimalGameState();
    state.timeControl = new TimeControlImpl(1);
    state.companies.set('c1', minimalCompany({ id: 'c1', founderId: 'p1' }));
    state.tickCount = tickCount;
    const serialized = serializeGameState(state);
    const game = {
        gameId: 'g1',
        status: 'ACTIVE' as const,
        players: [],
        gameState: serialized,
        createdAt: 0,
        lastUpdateAt
    } as unknown as GameRecord;
    const deserialized = deserializeGameState(serialized);
    hydrateGameState(deserialized);
    return {
        state: deserialized,
        broadcastState: createSharePriceSidecar(deserialized),
        game,
        lastTick: 0,
        lastBroadcast: 0,
        lastSaveAt: 0,
        accumulatedDays: 0
    };
}

describe('reloadActiveLoopIfStorageIsNewer', () => {
    it('reloads state and game when DO lastUpdateAt is ahead of cached record', async () => {
        const active = makeActive(100, 1);
        const freshTick = 42;
        const freshState = minimalGameState();
        freshState.timeControl = new TimeControlImpl(1);
        freshState.companies.set('c1', minimalCompany({ id: 'c1', founderId: 'p1' }));
        freshState.tickCount = freshTick;
        const freshSerialized = serializeGameState(freshState);

        const storage = {
            getGameMeta: vi.fn().mockResolvedValue({ lastUpdateAt: 200 }),
            getGame: vi.fn().mockResolvedValue({
                gameId: 'g1',
                status: 'ACTIVE' as const,
                players: [],
                gameState: freshSerialized,
                createdAt: 0,
                lastUpdateAt: 200
            } as unknown as GameRecord)
        } as unknown as GameStorage;

        await reloadActiveLoopIfStorageIsNewer('g1', storage, active);

        expect(storage.getGameMeta).toHaveBeenCalledWith('g1');
        expect(storage.getGame).toHaveBeenCalledWith('g1');
        expect(active.game.lastUpdateAt).toBe(200);
        expect(active.state.tickCount).toBe(freshTick);
    });

    it('does not load full game when meta is older or equal', async () => {
        const active = makeActive(200, 5);
        const storage = {
            getGameMeta: vi.fn().mockResolvedValue({ lastUpdateAt: 200 }),
            getGame: vi.fn()
        } as unknown as GameStorage;

        await reloadActiveLoopIfStorageIsNewer('g1', storage, active);

        expect(storage.getGame).not.toHaveBeenCalled();
        expect(active.state.tickCount).toBe(5);
    });

    it('no-ops when getGameMeta returns null', async () => {
        const active = makeActive(1, 1);
        const storage = {
            getGameMeta: vi.fn().mockResolvedValue(null),
            getGame: vi.fn()
        } as unknown as GameStorage;

        await reloadActiveLoopIfStorageIsNewer('g1', storage, active);

        expect(storage.getGame).not.toHaveBeenCalled();
    });
});
