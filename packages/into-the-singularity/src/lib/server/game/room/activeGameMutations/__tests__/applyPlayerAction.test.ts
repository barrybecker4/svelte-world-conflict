import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyPlayerAction } from '../applyPlayerAction';
import { createInitialGameState } from '#lib/game/state/gameStateFactory.js';
import type { GameConfiguration, GameRecord, PlayerSetup } from '#lib/game/types.js';
import type { MutationLoopContext } from '../types';

const persistMock = vi.hoisted(() => ({
    persistMutationWithAction: vi.fn()
}));

vi.mock('../persistAndBroadcast', () => ({
    persistMutationWithAction: persistMock.persistMutationWithAction
}));

function minimalConfig(): GameConfiguration {
    return {
        maxPlayers: 4,
        aiPlayerCount: 0,
        aiDifficulty: 'medium',
        startDate: new Date('2030-01-01'),
        endCondition: { type: 'lastPlayerStanding' },
        baseTimeRate: 1,
        startingTier: 'small',
        startingCapitalRange: [0, 0],
        startingEmployeeRange: [0, 0],
        initialAssetPrices: {
            stockIndex: 100,
            bondIndex: 100,
            goldPerOz: 2000,
            bitcoinPrice: 50000,
            realEstateIndex: 100
        },
        blackSwanMultiplier: 1,
        inflationVolatilityMultiplier: 1,
        btcPassiveAdoptionDailyK: 0.00042,
        wealthWeight: 0.7,
        humanityWeight: 0.3
    } as GameConfiguration;
}

function minimalSetup(): PlayerSetup {
    return {
        companyName: 'Co',
        industry: 'ai_ml',
        location: 'san_francisco',
        startingTier: 'small'
    };
}

function mutationContext(playerId: string): MutationLoopContext {
    const gameRecord: GameRecord = {
        gameId: 'its-action',
        status: 'ACTIVE',
        players: [{ playerId, name: 'P1', isAI: false, joinedAt: 0, slotIndex: 0 }],
        gameState: null,
        createdAt: 0,
        lastUpdateAt: 0
    };
    const state = createInitialGameState(minimalConfig(), minimalSetup(), playerId);
    gameRecord.gameState = state;
    return {
        gameRecord,
        state,
        broadcastState: null,
        lastSaveAt: 0,
        accumulatedDays: 0
    };
}

const storage = {
    saveGame: vi.fn(),
    getGame: vi.fn()
} as unknown as import('#lib/server/storage/GameStorage.js').GameStorage;

describe('applyPlayerAction', () => {
    beforeEach(() => {
        persistMock.persistMutationWithAction.mockReset();
        persistMock.persistMutationWithAction.mockResolvedValue(undefined);
    });

    it('persists and returns 200 for a valid time_vote', async () => {
        const playerId = 'player-1';
        const loop = mutationContext(playerId);

        const result = await applyPlayerAction(loop, storage, undefined, {
            action: 'time_vote',
            playerId,
            data: { rate: 2 }
        });

        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.status).toBe(200);
        }
        expect(persistMock.persistMutationWithAction).toHaveBeenCalledTimes(1);
    });
});
