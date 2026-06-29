import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleReconnect, handleDisconnect } from '../playerEventHandler';
import { createInitialGameState } from '$lib/game/state/gameStateFactory';
import type { GameConfiguration, GameRecord, PlayerSetup } from '$lib/game/types';
import * as apiUtils from '$lib/server/api-utils';
import { broadcastGameSnapshot } from '$lib/server/websocket/gameBroadcast';

const getGame = vi.fn();

vi.mock('$lib/server/storage/GameStorage', () => ({
    GameStorage: {
        create: () => ({ getGame })
    }
}));

vi.mock('$lib/server/websocket/gameBroadcast', () => ({
    broadcastGameSnapshot: vi.fn(() => Promise.resolve())
}));

vi.mock('$lib/server/game/room/gameRoomClient', () => ({
    notifyGameRoom: vi.fn().mockResolvedValue(undefined)
}));

function config(): GameConfiguration {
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

function setup(): PlayerSetup {
    return {
        companyName: 'Co',
        industry: 'ai_ml',
        location: 'san_francisco',
        startingTier: 'small'
    };
}

function activeGame(playerId: string): GameRecord {
    return {
        gameId: 'its-pe',
        status: 'ACTIVE',
        players: [{ playerId, name: 'P1', isAI: false, joinedAt: 0, slotIndex: 0 }],
        gameState: createInitialGameState(config(), setup(), playerId),
        createdAt: 0,
        lastUpdateAt: 0
    };
}

function platform(): App.Platform {
    return {
        env: {} as App.Platform['env'],
        context: { waitUntil: vi.fn() },
        caches: {} as App.Platform['caches']
    };
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('handleReconnect', () => {
    beforeEach(() => {
        getGame.mockReset();
        vi.mocked(broadcastGameSnapshot).mockClear();
        vi.spyOn(apiUtils, 'saveGameWithConflictHandling').mockResolvedValue(null);
    });

    it('clears away state and saves when player was away', async () => {
        const playerId = 'player-1';
        const game = activeGame(playerId);
        game.gameState!.macro.awayPlayerId = playerId;
        game.gameState!.macro.awayPlayerName = 'P1';
        getGame.mockResolvedValue(game);

        const res = await handleReconnect(platform(), 'its-pe', playerId);
        expect(res.status).toBe(200);
        expect(game.gameState!.macro.awayPlayerId).toBeNull();
        expect(apiUtils.saveGameWithConflictHandling).toHaveBeenCalled();
        expect(broadcastGameSnapshot).toHaveBeenCalled();
    });
});

describe('handleDisconnect', () => {
    beforeEach(() => {
        getGame.mockReset();
        vi.mocked(broadcastGameSnapshot).mockClear();
        vi.spyOn(apiUtils, 'saveGameWithConflictHandling').mockResolvedValue(null);
    });

    it('returns success without save for pending games', async () => {
        getGame.mockResolvedValue({
            gameId: 'its-pe',
            status: 'PENDING',
            players: []
        });
        const res = await handleDisconnect(platform(), 'its-pe', 'p1');
        expect(res.status).toBe(200);
        expect(apiUtils.saveGameWithConflictHandling).not.toHaveBeenCalled();
    });

    it('propagates conflict response when save fails with conflict', async () => {
        const conflict = new Response(null, { status: 409 });
        vi.spyOn(apiUtils, 'saveGameWithConflictHandling').mockResolvedValue(conflict);
        const playerId = 'player-1';
        const game = activeGame(playerId);
        getGame.mockResolvedValue(game);

        const res = await handleDisconnect(platform(), 'its-pe', playerId);
        expect(res.status).toBe(409);
    });
});
