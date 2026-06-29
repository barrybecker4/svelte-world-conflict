import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleActionPost } from '../actionPostHandler';
import { createInitialGameState } from '$lib/game/state/gameStateFactory';
import type { GameConfiguration, GameRecord, PlayerSetup } from '$lib/game/types';
import { VersionConflictError } from '$lib/server/storage/versionConflict';
import { broadcastGameAction, broadcastGameSnapshot } from '$lib/server/websocket/gameBroadcast';
import { notifyGameRoom } from '$lib/server/game/room/gameRoomClient';

vi.mock('$lib/server/websocket/gameBroadcast', () => ({
    broadcastGameAction: vi.fn(() => Promise.resolve()),
    broadcastGameSnapshot: vi.fn(() => Promise.resolve())
}));

vi.mock('$lib/server/game/room/gameRoomClient', () => ({
    notifyGameRoom: vi.fn(() => Promise.resolve())
}));

const loopMocks = vi.hoisted(() => ({
    refresh: vi.fn()
}));

vi.mock('$lib/server/game/loop/GameLoopService', () => ({
    refreshGameLoopCacheAfterExternalSave: (...a: unknown[]) => loopMocks.refresh(...a)
}));

const storageMocks = vi.hoisted(() => ({
    getGame: vi.fn(),
    saveGame: vi.fn()
}));

vi.mock('$lib/server/storage/GameStorage', async importOriginal => {
    const actual = await importOriginal<typeof import('$lib/server/storage/GameStorage')>();
    return {
        ...actual,
        GameStorage: {
            create: () => ({
                getGame: storageMocks.getGame,
                saveGame: storageMocks.saveGame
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
        storageMocks.saveGame.mockReset();
        vi.mocked(broadcastGameSnapshot).mockClear();
        vi.mocked(broadcastGameAction).mockClear();
        vi.mocked(notifyGameRoom).mockClear();
        loopMocks.refresh.mockReset();
    });

    it('retries once on version conflict then returns 200', async () => {
        const game = makeActiveGame();
        let saveCount = 0;
        storageMocks.getGame.mockResolvedValue(game);
        storageMocks.saveGame.mockImplementation(async () => {
            saveCount++;
            if (saveCount === 1) {
                throw new VersionConflictError('its-action', game.lastUpdateAt ?? 0, 999, 'conflict');
            }
        });

        const res = await handleActionPost({
            gameId: 'its-action',
            body: {
                action: 'rd_focus',
                playerId: 'player-1',
                data: { milestoneId: 'agi' }
            },
            platform: platform()
        });

        expect(res.status).toBe(200);
        expect(storageMocks.saveGame).toHaveBeenCalledTimes(2);
        expect(storageMocks.getGame).toHaveBeenCalledTimes(2);
    });

    it('returns 409 when reload after conflict has no state', async () => {
        const game = makeActiveGame();
        storageMocks.getGame.mockResolvedValueOnce(game).mockResolvedValueOnce({ ...game, gameState: null });
        storageMocks.saveGame.mockRejectedValue(
            new VersionConflictError('its-action', game.lastUpdateAt ?? 0, 999, 'conflict')
        );

        const res = await handleActionPost({
            gameId: 'its-action',
            body: {
                action: 'rd_focus',
                playerId: 'player-1',
                data: { milestoneId: null }
            },
            platform: platform()
        });

        expect(res.status).toBe(409);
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
        expect(storageMocks.saveGame).not.toHaveBeenCalled();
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
    });

    it('returns 409 when retry save also conflicts', async () => {
        const game = makeActiveGame();
        const freshGame = { ...game, lastUpdateAt: 1 };
        storageMocks.getGame.mockResolvedValueOnce(game).mockResolvedValueOnce(freshGame);
        storageMocks.saveGame.mockImplementation(async () => {
            throw new VersionConflictError('its-action', game.lastUpdateAt ?? 0, 999, 'conflict');
        });

        const res = await handleActionPost({
            gameId: 'its-action',
            body: {
                action: 'rd_focus',
                playerId: 'player-1',
                data: { milestoneId: 'agi' }
            },
            platform: platform()
        });

        expect(res.status).toBe(409);
        expect(storageMocks.saveGame).toHaveBeenCalledTimes(2);
    });

    it('broadcasts snapshot on successful action', async () => {
        const game = makeActiveGame();
        storageMocks.getGame.mockResolvedValue(game);
        storageMocks.saveGame.mockResolvedValue(undefined);

        const res = await handleActionPost({
            gameId: 'its-action',
            body: {
                action: 'rd_focus',
                playerId: 'player-1',
                data: { milestoneId: 'agi' }
            },
            platform: platform()
        });

        expect(res.status).toBe(200);
        expect(broadcastGameSnapshot).toHaveBeenCalledTimes(1);
        expect(broadcastGameAction).toHaveBeenCalledTimes(1);
    });
});
