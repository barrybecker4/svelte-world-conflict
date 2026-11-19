import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handlePlayerEventPost } from '../playerEventPostHandler';
import { createInitialGameState } from '#lib/game/state/gameStateFactory.js';
import type { GameConfiguration, GameRecord, PlayerSetup } from '#lib/game/types.js';

const forwardMocks = vi.hoisted(() => ({
    forwardActiveMutation: vi.fn()
}));

const storageMocks = vi.hoisted(() => ({
    getGame: vi.fn()
}));

vi.mock('#lib/server/game/room/gameRoomClient.js', () => ({
    forwardActiveMutation: forwardMocks.forwardActiveMutation
}));

vi.mock('#lib/server/storage/GameStorage.js', () => ({
    GameStorage: {
        create: () => ({
            getGame: storageMocks.getGame
        })
    }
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

describe('handlePlayerEventPost', () => {
    beforeEach(() => {
        storageMocks.getGame.mockReset();
        forwardMocks.forwardActiveMutation.mockReset();
    });

    it('returns success when game is not found', async () => {
        storageMocks.getGame.mockResolvedValue(null);

        const res = await handlePlayerEventPost({
            gameId: 'its-pe',
            body: { type: 'disconnect', playerId: 'player-1' },
            platform: platform()
        });

        expect(res.status).toBe(200);
        expect(await res.json()).toMatchObject({ success: true });
        expect(forwardMocks.forwardActiveMutation).not.toHaveBeenCalled();
    });

    it('returns success for pending games without forwarding', async () => {
        storageMocks.getGame.mockResolvedValue({
            gameId: 'its-pe',
            status: 'PENDING',
            players: []
        });

        const res = await handlePlayerEventPost({
            gameId: 'its-pe',
            body: { type: 'disconnect', playerId: 'p1' },
            platform: platform()
        });

        expect(res.status).toBe(200);
        expect(await res.json()).toMatchObject({ success: true });
        expect(forwardMocks.forwardActiveMutation).not.toHaveBeenCalled();
    });

    it('ignores events when game is not active or has no state', async () => {
        storageMocks.getGame.mockResolvedValue({
            gameId: 'its-pe',
            status: 'COMPLETED',
            players: [],
            gameState: null
        });

        const res = await handlePlayerEventPost({
            gameId: 'its-pe',
            body: { type: 'reconnect', playerId: 'p1' },
            platform: platform()
        });

        expect(res.status).toBe(200);
        expect(forwardMocks.forwardActiveMutation).not.toHaveBeenCalled();
    });

    it('forwards ACTIVE player events to GameRoom', async () => {
        const playerId = 'player-1';
        storageMocks.getGame.mockResolvedValue(activeGame(playerId));
        forwardMocks.forwardActiveMutation.mockResolvedValue(
            new Response(JSON.stringify({ success: true }), { status: 200 })
        );

        const body = { type: 'reconnect' as const, playerId };

        const res = await handlePlayerEventPost({
            gameId: 'its-pe',
            body,
            platform: platform()
        });

        expect(res.status).toBe(200);
        expect(forwardMocks.forwardActiveMutation).toHaveBeenCalledTimes(1);
        const [, gameId, forwardFn] = forwardMocks.forwardActiveMutation.mock.calls[0];
        expect(gameId).toBe('its-pe');
        const mockClient = {
            forwardPlayerEvent: vi.fn().mockResolvedValue(new Response('{}', { status: 200 }))
        };
        await forwardFn(mockClient);
        expect(mockClient.forwardPlayerEvent).toHaveBeenCalledWith('its-pe', body);
    });
});
