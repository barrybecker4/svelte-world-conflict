import { beforeEach, describe, expect, it, vi } from 'vitest';

const saveGame = vi.fn(async (game: { roomCode?: string; status: string }) => {
    if (game.status === 'PENDING') game.roomCode = 'ABCD';
});
const lobbyGameCreated = vi.fn();
const requirePlatform = vi.fn((platform: unknown) => platform);

vi.mock('#lib/server/storage/GameStorage.js', () => ({
    GameStorage: {
        create: () => ({ saveGame })
    }
}));

vi.mock('#lib/server/websocket/WebSocketNotifier.js', () => ({
    WebSocketNotifications: {
        lobbyGameCreated: (...args: unknown[]) => lobbyGameCreated(...args)
    }
}));

vi.mock('multiplayer-framework/server', () => ({
    requirePlatform: (platform: unknown) => requirePlatform(platform),
    recordPlatformPlay: vi.fn()
}));

import { createGameFromRequest } from './createGameHandler';

describe('createGameFromRequest', () => {
    beforeEach(() => {
        saveGame.mockClear();
        lobbyGameCreated.mockReset();
        requirePlatform.mockClear();
        lobbyGameCreated.mockResolvedValue(undefined);
    });

    it('rejects missing player name', async () => {
        const response = await createGameFromRequest({}, { env: {} } as App.Platform);
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'Player name is required' });
        expect(saveGame).not.toHaveBeenCalled();
    });

    it('creates a pending game and notifies lobby', async () => {
        const response = await createGameFromRequest(
            {
                playerName: 'Alpha',
                gameType: 'MULTIPLAYER',
                playerSlots: []
            },
            { env: {} } as App.Platform
        );

        expect(response.status).toBe(200);
        const body = (await response.json()) as {
            status: string;
            gameId: string;
            roomCode: string;
            player: { name: string };
        };
        expect(body.status).toBe('PENDING');
        expect(body.player.name).toBe('Alpha');
        expect(typeof body.gameId).toBe('string');
        expect(body.roomCode).toBe('ABCD');
        expect(saveGame).toHaveBeenCalledOnce();
        expect(lobbyGameCreated).toHaveBeenCalledWith(expect.objectContaining({ roomCode: 'ABCD' }));
        expect(saveGame).toHaveBeenCalledBefore(lobbyGameCreated);
    });

    it('continues when lobby notify fails', async () => {
        lobbyGameCreated.mockRejectedValue(new Error('ws down'));
        const response = await createGameFromRequest(
            { playerName: 'Alpha', gameType: 'MULTIPLAYER', playerSlots: [] },
            { env: {} } as App.Platform
        );
        expect(response.status).toBe(200);
        expect(saveGame).toHaveBeenCalledOnce();
    });
});
