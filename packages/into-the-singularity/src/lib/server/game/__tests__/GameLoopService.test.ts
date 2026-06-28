import { beforeEach, describe, expect, it, vi } from 'vitest';
import { processGameTick, stopGameLoop } from '../loop/GameLoopService';
import { VersionConflictError } from '$lib/server/storage/GameStorage';
import type { GameRecord } from '$lib/game/types';

const mockReloadAndMerge = vi.fn();

vi.mock('$lib/game/state/gameStateDeserializer', () => ({
    deserializeGameState: (state: unknown) => state
}));
vi.mock('$lib/game/simulation/hydrateGameState', () => ({
    hydrateGameState: vi.fn(),
    createSharePriceSidecar: () => ({
        previousSharePriceByCompany: new Map(),
        lastSharePriceWarningDayByCompany: new Map()
    })
}));
vi.mock('$lib/game/simulation/advanceSimulation', () => ({
    advanceSimulation: vi.fn().mockReturnValue({
        accumulatedDays: 0,
        daysProcessed: 0,
        policyResolved: false,
        stateMutated: false,
        gameCompleted: false
    })
}));
vi.mock('$lib/game/actions/reduce', () => ({
    reduceSingularity: vi.fn().mockReturnValue({ extra: {}, presentation: undefined }),
    makeMinimalGameRecord: (state: unknown, players: unknown) => ({ gameId: '', status: 'ACTIVE', players, gameState: state, createdAt: 0, lastUpdateAt: 0 })
}));
vi.mock('$lib/server/actions/serverContext', () => ({
    createSingularityServerContext: vi.fn().mockReturnValue({})
}));
vi.mock('$lib/server/game/loop/memoryPressureLogger', () => ({ logIfMemoryPressure: vi.fn() }));
vi.mock('$lib/server/game/loop/gameLoopMerge', () => ({
    reloadAndMergeGameStateAfterConflict: (...args: unknown[]) => mockReloadAndMerge(...args),
    mergeMacroHistoryIfLonger: (a: unknown) => a,
    reloadActiveLoopIfStorageIsNewer: vi.fn().mockResolvedValue(undefined)
}));
vi.mock('$lib/server/websocket/WebSocketNotifications', () => ({
    WebSocketNotifications: {
        gameUpdate: vi.fn().mockResolvedValue(undefined),
        gameAction: vi.fn().mockResolvedValue(undefined),
        gameSnapshot: vi.fn().mockResolvedValue(undefined),
        gameEnded: vi.fn().mockResolvedValue(undefined)
    }
}));

function createGame(): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players: [{ playerId: 'p1', name: 'P1', isAI: false, joinedAt: 0, slotIndex: 0 }],
        gameState: {
            macro: {},
            companies: new Map(),
            currentDate: new Date('2030-01-01'),
            tickCount: 0,
            simulationAccumulatedDays: 0
        } as any,
        createdAt: 0,
        lastUpdateAt: 100
    };
}

describe('GameLoopService', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        stopGameLoop('g1');
    });

    it('returns game record when tick runs', async () => {
        const game = createGame();
        game.lastTickAt = Date.now() - 2000;
        const storage = {
            getGame: vi.fn().mockResolvedValue(game),
            getGameMeta: vi.fn().mockResolvedValue({ lastUpdateAt: 100 }),
            saveGame: vi.fn().mockResolvedValue(undefined)
        } as any;
        const result = await processGameTick('g1', storage);
        expect(result?.gameId).toBe('g1');
    });

    it('reloads fresh game after version conflict', async () => {
        const game = createGame();
        game.lastTickAt = Date.now() - 2000;
        const storage = {
            getGame: vi.fn().mockResolvedValue(game),
            getGameMeta: vi.fn().mockResolvedValue({ lastUpdateAt: 100 }),
            saveGame: vi.fn().mockRejectedValue(new VersionConflictError('g1', 1, 2, 'conflict'))
        } as any;
        const fresh = { ...game, gameId: 'fresh-1' };
        mockReloadAndMerge.mockResolvedValue(fresh);
        const result = await processGameTick('g1', storage);
        expect(result?.gameId).toBe('fresh-1');
    });
});
