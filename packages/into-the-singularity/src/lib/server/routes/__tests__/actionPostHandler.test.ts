import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleActionPost } from '../actionPostHandler';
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

vi.mock('#lib/server/storage/GameStorage.js', async importOriginal => {
    const actual = await importOriginal<typeof import('#lib/server/storage/GameStorage.js')>();
    return {
        ...actual,
        GameStorage: {
            create: () => ({
                getGame: storageMocks.getGame
            })
        }
    };
});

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

function makeActiveGame(): GameRecord {
    const playerId = 'player-1';
    const gameState = createInitialGameState(minimalConfig(), minimalSetup(), playerId);
    return {
        gameId: 'its-action',
        status: 'ACTIVE',
        players: [{ playerId, name: 'P1', isAI: false, joinedAt: 0, slotIndex: 0 }],
        gameState,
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

describe('handleActionPost', () => {
    beforeEach(() => {
        storageMocks.getGame.mockReset();
        forwardMocks.forwardActiveMutation.mockReset();
    });

    it('returns 400 for invalid action without loading game', async () => {
        const res = await handleActionPost({
            gameId: 'its-action',
            body: {
                action: 'not_a_valid_action',
                playerId: 'player-1',
                data: {}
            },
            platform: platform()
        });

        expect(res.status).toBe(400);
        expect(storageMocks.getGame).not.toHaveBeenCalled();
        expect(forwardMocks.forwardActiveMutation).not.toHaveBeenCalled();
    });

    it('returns 404 when game is missing', async () => {
        storageMocks.getGame.mockResolvedValue(null);

        const res = await handleActionPost({
            gameId: 'its-action',
            body: {
                action: 'rd_focus',
                playerId: 'player-1',
                data: { milestoneId: 'agi' }
            },
            platform: platform()
        });

        expect(res.status).toBe(404);
        expect(forwardMocks.forwardActiveMutation).not.toHaveBeenCalled();
    });

    it('returns 500 when game exists but gameState is null', async () => {
        const game = { ...makeActiveGame(), gameState: null };
        storageMocks.getGame.mockResolvedValue(game);

        const res = await handleActionPost({
            gameId: 'its-action',
            body: {
                action: 'rd_focus',
                playerId: 'player-1',
                data: { milestoneId: 'agi' }
            },
            platform: platform()
        });

        expect(res.status).toBe(500);
        expect(await res.json()).toEqual({ error: 'Game state not initialized' });
        expect(forwardMocks.forwardActiveMutation).not.toHaveBeenCalled();
    });

    it('returns 400 when game is not active', async () => {
        const game = { ...makeActiveGame(), status: 'PENDING' as const };
        storageMocks.getGame.mockResolvedValue(game);

        const res = await handleActionPost({
            gameId: 'its-action',
            body: {
                action: 'rd_focus',
                playerId: 'player-1',
                data: { milestoneId: 'agi' }
            },
            platform: platform()
        });

        expect(res.status).toBe(400);
        expect(forwardMocks.forwardActiveMutation).not.toHaveBeenCalled();
    });

    it('forwards ACTIVE games to GameRoom via forwardActiveMutation', async () => {
        const game = makeActiveGame();
        storageMocks.getGame.mockResolvedValue(game);
        forwardMocks.forwardActiveMutation.mockResolvedValue(
            new Response(JSON.stringify({ success: true }), { status: 200 })
        );

        const body = {
            action: 'time_vote',
            playerId: 'player-1',
            data: { rate: 2 }
        };

        const res = await handleActionPost({
            gameId: 'its-action',
            body,
            platform: platform()
        });

        expect(res.status).toBe(200);
        expect(forwardMocks.forwardActiveMutation).toHaveBeenCalledTimes(1);
        const [plat, gameId, forwardFn] = forwardMocks.forwardActiveMutation.mock.calls[0];
        expect(plat).toBeDefined();
        expect(gameId).toBe('its-action');
        const mockClient = { forwardAction: vi.fn().mockResolvedValue(new Response('{}', { status: 200 })) };
        await forwardFn(mockClient);
        expect(mockClient.forwardAction).toHaveBeenCalledWith('its-action', body);
    });

    it('returns 503 when GameRoom is unreachable', async () => {
        const game = makeActiveGame();
        storageMocks.getGame.mockResolvedValue(game);
        forwardMocks.forwardActiveMutation.mockResolvedValue(
            new Response(JSON.stringify({ error: 'Game room unavailable' }), { status: 503 })
        );

        const res = await handleActionPost({
            gameId: 'its-action',
            body: {
                action: 'rd_focus',
                playerId: 'player-1',
                data: { milestoneId: 'agi' }
            },
            platform: platform()
        });

        expect(res.status).toBe(503);
    });
});
