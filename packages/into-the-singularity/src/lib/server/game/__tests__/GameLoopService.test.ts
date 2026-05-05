import { beforeEach, describe, expect, it, vi } from 'vitest';
import { processGameTick, stopGameLoop } from '../loop/GameLoopService';
import { VersionConflictError } from '$lib/server/storage/GameStorage';
import type { GameRecord } from '$lib/game/types';

const mockReloadAndMerge = vi.fn();
const mockProcessTimeControl = vi.fn();
const mockResolvePolicy = vi.fn();
const mockGetState = vi.fn();

vi.mock('$lib/game/state/gameStateDeserializer', () => ({
    deserializeGameState: (state: unknown) => state
}));
vi.mock('$lib/server/game/loop/GameLoop', () => ({
    GameLoop: class {
        resolvePolicyVoteTimeouts = mockResolvePolicy;
        getState = mockGetState;
    }
}));
vi.mock('$lib/server/game/loop/TimeControlProcessor', () => ({
    processTimeControl: (...args: unknown[]) => mockProcessTimeControl(...args)
}));
vi.mock('$lib/game/policy/policyQueue', () => ({
    getActiveHumanPlayerIds: (_state: unknown, ids: Set<string>) => ids,
    hasUnvotedPendingPolicy: () => false
}));
vi.mock('$lib/game/proposals/proposals', () => ({ hasPendingProposalsInvolvingHumans: () => false }));
vi.mock('$lib/server/game/lifecycle/gameEndChecks', () => ({ applyGameEndChecks: () => false }));
vi.mock('$lib/server/game/lifecycle/appendGameEndEvent', () => ({ appendGameEndEvent: vi.fn() }));
vi.mock('$lib/server/game/loop/timeControlUtils', () => ({ processDaysWithEndYearCheck: vi.fn() }));
vi.mock('$lib/server/game/loop/memoryPressureLogger', () => ({ logIfMemoryPressure: vi.fn() }));
vi.mock('$lib/server/game/loop/gameLoopMerge', () => ({
    reloadAndMergeGameStateAfterConflict: (...args: unknown[]) => mockReloadAndMerge(...args),
    mergeMacroHistoryIfLonger: (a: unknown) => a,
    reloadActiveLoopIfStorageIsNewer: vi.fn().mockResolvedValue(undefined)
}));
vi.mock('$lib/server/websocket/WebSocketNotifications', () => ({
    WebSocketNotifications: {
        gameUpdate: vi.fn().mockResolvedValue(undefined),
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
            tickCount: 0
        } as any,
        createdAt: 0,
        lastUpdateAt: 100
    };
}

describe('GameLoopService', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        stopGameLoop('g1');
        mockResolvePolicy.mockReturnValue(false);
        mockGetState.mockReturnValue(createGame().gameState);
    });

    it('skips save when tick is throttled and no state changes', async () => {
        const game = createGame();
        game.lastTickAt = Date.now();
        mockProcessTimeControl.mockReturnValue({ daysThisTick: 0, humanPlayerIds: new Set<string>() });
        const storage = {
            getGame: vi.fn().mockResolvedValue(game),
            saveGame: vi.fn()
        } as any;
        const result = await processGameTick('g1', storage);
        expect(result?.gameId).toBe('g1');
        expect(storage.saveGame).not.toHaveBeenCalled();
    });

    it('reloads fresh game after version conflict', async () => {
        const game = createGame();
        game.lastTickAt = Date.now() - 2000;
        mockProcessTimeControl.mockReturnValue({ daysThisTick: 1, humanPlayerIds: new Set<string>() });
        const storage = {
            getGame: vi.fn().mockResolvedValue(game),
            saveGame: vi.fn().mockRejectedValue(new VersionConflictError('g1', 1, 2, 'conflict'))
        } as any;
        const fresh = { ...game, gameId: 'fresh-1' };
        mockReloadAndMerge.mockResolvedValue(fresh);
        const result = await processGameTick('g1', storage);
        expect(result?.gameId).toBe('fresh-1');
    });
});
