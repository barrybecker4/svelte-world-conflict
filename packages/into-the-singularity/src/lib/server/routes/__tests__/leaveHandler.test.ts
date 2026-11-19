import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleLeaveGame } from '../leaveHandler';

const mocks = vi.hoisted(() => ({
    getGame: vi.fn(),
    deleteGame: vi.fn(),
    saveGame: vi.fn(),
    playerLeft: vi.fn(),
    lobbyGameUpdated: vi.fn(),
    lobbyGameRemoved: vi.fn(),
    loggerInfo: vi.fn()
}));

vi.mock('#lib/server/storage/GameStorage.js', () => ({
    GameStorage: {
        create: () => ({
            getGame: mocks.getGame,
            deleteGame: mocks.deleteGame,
            saveGame: mocks.saveGame
        })
    }
}));

vi.mock('#lib/server/websocket/WebSocketNotifications.js', () => ({
    WebSocketNotifications: {
        playerLeft: mocks.playerLeft,
        lobbyGameUpdated: mocks.lobbyGameUpdated,
        lobbyGameRemoved: mocks.lobbyGameRemoved
    }
}));

vi.mock('multiplayer-framework/shared', () => ({
    logger: {
        info: mocks.loggerInfo
    }
}));

function makePlatform(): App.Platform {
    return {
        env: {} as App.Platform['env'],
        context: { waitUntil: vi.fn() },
        caches: {} as App.Platform['caches']
    };
}

function makeGame(status: 'PENDING' | 'ACTIVE' | 'COMPLETED') {
    return {
        gameId: 'its-1',
        status,
        players: [
            { playerId: 'p1', name: 'One', isAI: false, slotIndex: 0, joinedAt: 1 },
            { playerId: 'p2', name: 'Two', isAI: false, slotIndex: 1, joinedAt: 1 }
        ]
    } as unknown;
}

async function parseBody(response: Response): Promise<Record<string, unknown>> {
    return (await response.json()) as Record<string, unknown>;
}

describe('handleLeaveGame', () => {
    beforeEach(() => {
        mocks.getGame.mockReset();
        mocks.deleteGame.mockReset();
        mocks.saveGame.mockReset();
        mocks.playerLeft.mockReset();
        mocks.lobbyGameUpdated.mockReset();
        mocks.lobbyGameRemoved.mockReset();
        mocks.loggerInfo.mockReset();
    });

    it('returns 400 when playerId is missing', async () => {
        const response = await handleLeaveGame({ playerId: '' }, 'its-1', makePlatform());
        expect(response.status).toBe(400);
        expect(await parseBody(response)).toEqual({ error: 'Player ID is required' });
    });

    it('returns 404 when player is not part of an active game', async () => {
        mocks.getGame.mockResolvedValue(makeGame('ACTIVE'));
        const response = await handleLeaveGame({ playerId: 'missing' }, 'its-1', makePlatform());
        expect(response.status).toBe(404);
        expect(mocks.deleteGame).not.toHaveBeenCalled();
    });

    it('deletes active game only for a valid player', async () => {
        mocks.getGame.mockResolvedValue(makeGame('ACTIVE'));
        const response = await handleLeaveGame({ playerId: 'p1' }, 'its-1', makePlatform());
        const body = await parseBody(response);

        expect(response.status).toBe(200);
        expect(body.success).toBe(true);
        expect(body.gameDeleted).toBe(true);
        expect(mocks.deleteGame).toHaveBeenCalledWith('its-1');
    });

    it('deletes pending game when last human leaves', async () => {
        mocks.getGame.mockResolvedValue({
            gameId: 'its-1',
            status: 'PENDING',
            players: [{ playerId: 'p1', name: 'One', isAI: false, slotIndex: 0, joinedAt: 1 }]
        });

        const response = await handleLeaveGame({ playerId: 'p1' }, 'its-1', makePlatform());
        const body = await parseBody(response);

        expect(response.status).toBe(200);
        expect(body.gameDeleted).toBe(true);
        expect(mocks.deleteGame).toHaveBeenCalledWith('its-1');
        expect(mocks.playerLeft).not.toHaveBeenCalled();
        expect(mocks.lobbyGameRemoved).toHaveBeenCalledWith('its-1');
        expect(mocks.lobbyGameUpdated).not.toHaveBeenCalled();
    });

    it('removes one pending player and notifies others', async () => {
        mocks.getGame.mockResolvedValue(makeGame('PENDING'));
        const response = await handleLeaveGame({ playerId: 'p1' }, 'its-1', makePlatform());
        const body = await parseBody(response);

        expect(response.status).toBe(200);
        expect((body.game as { players: unknown[] }).players).toHaveLength(1);
        expect(mocks.saveGame).toHaveBeenCalledTimes(1);
        expect(mocks.playerLeft).toHaveBeenCalledTimes(1);
        expect(mocks.lobbyGameUpdated).toHaveBeenCalledTimes(1);
        expect(mocks.lobbyGameRemoved).not.toHaveBeenCalled();
    });

    it('removes playerSetups entry for leaver slot on pending leave', async () => {
        const playerSetups = new Map([
            [
                0,
                {
                    companyName: 'Co0',
                    industry: 'ai_ml',
                    location: 'san_francisco',
                    startingTier: 'small'
                }
            ],
            [
                1,
                {
                    companyName: 'Co1',
                    industry: 'ai_ml',
                    location: 'san_francisco',
                    startingTier: 'small'
                }
            ]
        ]);
        mocks.getGame.mockResolvedValue({
            gameId: 'its-1',
            status: 'PENDING',
            players: [
                { playerId: 'p1', name: 'One', isAI: false, slotIndex: 0, joinedAt: 1 },
                { playerId: 'p2', name: 'Two', isAI: false, slotIndex: 1, joinedAt: 1 }
            ],
            playerSetups
        });

        await handleLeaveGame({ playerId: 'p1' }, 'its-1', makePlatform());

        const saved = mocks.saveGame.mock.calls[0][0] as { playerSetups?: Map<number, unknown> };
        expect(saved.playerSetups?.has(0)).toBe(false);
        expect(saved.playerSetups?.has(1)).toBe(true);
    });
});
