import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleJoinGame } from '../joinHandler';
import type { GameConfiguration, PlayerSetup } from '#lib/game/types.js';

const mocks = vi.hoisted(() => ({
    getGame: vi.fn(),
    saveGame: vi.fn(),
    startGameRoom: vi.fn(),
    playerJoined: vi.fn(),
    gameUpdate: vi.fn(),
    gameStarted: vi.fn(),
    lobbyGameUpdated: vi.fn(),
    lobbyGameRemoved: vi.fn()
}));

vi.mock('#lib/server/storage/GameStorage.js', () => ({
    GameStorage: {
        create: () => ({
            getGame: mocks.getGame,
            saveGame: mocks.saveGame
        })
    }
}));

vi.mock('#lib/server/game/room/gameRoomClient.js', () => ({
    tryStartGameRoom: (...args: unknown[]) => mocks.startGameRoom(...args)
}));

vi.mock('#lib/server/websocket/WebSocketNotifications.js', () => ({
    WebSocketNotifications: {
        gameUpdate: mocks.gameUpdate,
        playerJoined: (...args: unknown[]) => mocks.playerJoined(...args),
        gameStarted: (...args: unknown[]) => mocks.gameStarted(...args),
        lobbyGameUpdated: (...args: unknown[]) => mocks.lobbyGameUpdated(...args),
        lobbyGameRemoved: (...args: unknown[]) => mocks.lobbyGameRemoved(...args)
    }
}));

vi.mock('multiplayer-framework/shared', async importOriginal => {
    const mod = await importOriginal<typeof import('multiplayer-framework/shared')>();
    return {
        ...mod,
        logger: { info: vi.fn() }
    };
});

const validSetup: PlayerSetup = {
    companyName: 'Joiner Co',
    industry: 'ai_ml',
    location: 'san_francisco',
    startingTier: 'small'
};

const minimalConfig = {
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

function platform(): App.Platform {
    return {
        env: {} as App.Platform['env'],
        context: { waitUntil: vi.fn() },
        caches: {} as App.Platform['caches']
    };
}

function pendingGameWithOpenSlots(openCount: number) {
    const slots = [
        { slotIndex: 0, type: 'Set' as const, name: 'Host' },
        ...Array.from({ length: openCount }, (_, i) => ({
            slotIndex: i + 1,
            type: 'Open' as const,
            name: ''
        }))
    ];
    return {
        gameId: 'its-join',
        status: 'PENDING' as const,
        players: [{ playerId: 'host', name: 'Host', isAI: false, joinedAt: 1, slotIndex: 0 }],
        pendingConfiguration: {
            playerSlots: slots,
            settings: minimalConfig
        },
        playerSetups: new Map([[0, validSetup]])
    };
}

describe('handleJoinGame', () => {
    beforeEach(() => {
        mocks.getGame.mockReset();
        mocks.saveGame.mockReset();
        mocks.startGameRoom.mockReset();
        mocks.playerJoined.mockReset();
        mocks.gameUpdate.mockReset();
        mocks.gameStarted.mockReset();
        mocks.lobbyGameUpdated.mockReset();
        mocks.lobbyGameRemoved.mockReset();
    });

    it('returns 404 when game does not exist', async () => {
        mocks.getGame.mockResolvedValue(null);
        const res = await handleJoinGame(
            { playerName: 'Bob', playerSetup: validSetup, slotIndex: 1 },
            'its-missing',
            platform()
        );
        expect(res.status).toBe(404);
    });

    it('returns 400 when slot is not open', async () => {
        const game = pendingGameWithOpenSlots(1);
        game.pendingConfiguration!.playerSlots[1].type = 'Set';
        mocks.getGame.mockResolvedValue(game);
        const res = await handleJoinGame(
            { playerName: 'Bob', playerSetup: validSetup, slotIndex: 1 },
            'its-join',
            platform()
        );
        expect(res.status).toBe(400);
    });

    it('does not substitute a free seat for an occupied choice', async () => {
        const game = pendingGameWithOpenSlots(2);
        game.players.push({ ...game.players[0], name: 'Alice', slotIndex: 2 });
        mocks.getGame.mockResolvedValue(game);
        const res = await handleJoinGame({ playerName: 'Bob', playerSetup: validSetup, slotIndex: 2 }, 'its-join', platform());
        expect(res.status).toBe(409);
        expect(mocks.saveGame).not.toHaveBeenCalled();
    });

    it('waits for mandatory setup even when every seat is occupied', async () => {
        const game = pendingGameWithOpenSlots(1);
        game.playerSetups.clear();
        mocks.getGame.mockResolvedValue(game);
        const res = await handleJoinGame({ playerName: 'Bob', playerSetup: validSetup, slotIndex: 1 }, 'its-join', platform());
        expect(res.status).toBe(200);
        expect(mocks.gameStarted).not.toHaveBeenCalled();
        expect(mocks.gameUpdate).toHaveBeenCalledWith(expect.objectContaining({ status: 'PENDING' }));
    });

    it('saves game without starting when open slots remain', async () => {
        mocks.getGame.mockResolvedValue(pendingGameWithOpenSlots(2));
        const res = await handleJoinGame(
            { playerName: 'Bob', playerSetup: validSetup, slotIndex: 1 },
            'its-join',
            platform()
        );
        expect(res.status).toBe(200);
        expect(mocks.saveGame).toHaveBeenCalledTimes(1);
        expect(mocks.startGameRoom).not.toHaveBeenCalled();
        expect(mocks.gameStarted).not.toHaveBeenCalled();
        expect(mocks.playerJoined).toHaveBeenCalled();
        expect(mocks.lobbyGameUpdated).toHaveBeenCalledTimes(1);
        expect(mocks.gameUpdate).toHaveBeenCalledTimes(1);
    });

    it('starts loop when last open slot is filled', async () => {
        mocks.getGame.mockResolvedValue(pendingGameWithOpenSlots(1));
        const res = await handleJoinGame(
            { playerName: 'Bob', playerSetup: validSetup, slotIndex: 1 },
            'its-join',
            platform()
        );
        expect(res.status).toBe(200);
        expect(mocks.startGameRoom).toHaveBeenCalledWith(
            expect.objectContaining({ gameId: 'its-join' }),
            expect.anything()
        );
        expect(mocks.gameStarted).toHaveBeenCalled();
        expect(mocks.lobbyGameUpdated).not.toHaveBeenCalled();
        expect(mocks.lobbyGameRemoved).toHaveBeenCalledWith('its-join');
    });

    it('starts when the last human seat fills and unused seats are Off', async () => {
        const game = pendingGameWithOpenSlots(1);
        game.pendingConfiguration!.playerSlots.push(
            { slotIndex: 2, type: 'Off', name: '' },
            { slotIndex: 3, type: 'Off', name: '' }
        );
        mocks.getGame.mockResolvedValue(game);
        const res = await handleJoinGame(
            { playerName: 'Bob', playerSetup: validSetup, slotIndex: 1 },
            'its-join',
            platform()
        );
        expect(res.status).toBe(200);
        expect(mocks.startGameRoom).toHaveBeenCalled();
        expect(mocks.gameStarted).toHaveBeenCalled();
        expect(mocks.lobbyGameRemoved).toHaveBeenCalledWith('its-join');
    });
});
