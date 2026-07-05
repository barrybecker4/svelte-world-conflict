import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createNewGameRecord } from '$lib/game/initialState';
import { PLAYER_COLORS } from '$lib/game/constants';
import { POST } from './+server';

const mockGetLobbyGame = vi.fn();
const mockSaveGame = vi.fn();
const mockRecordPlayersSeen = vi.fn();

vi.mock('$lib/server/GameStorage', () => ({
    GameStorage: {
        create: vi.fn(() => ({
            getLobbyGame: mockGetLobbyGame,
            saveGame: mockSaveGame
        }))
    }
}));

vi.mock('$lib/server/storage/GameStatsService', () => ({
    GameStatsService: {
        create: vi.fn(() => ({
            recordPlayersSeen: mockRecordPlayersSeen
        }))
    }
}));

vi.mock('$lib/server/WebSocketNotifier', () => ({
    WebSocketNotifications: {
        notifyLobbyRosterChange: vi.fn(async () => undefined)
    }
}));

import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';

describe('POST /api/game/[gameId]/join', () => {
    beforeEach(() => {
        mockGetLobbyGame.mockReset();
        mockSaveGame.mockReset();
        mockRecordPlayersSeen.mockReset();
        vi.mocked(WebSocketNotifications.notifyLobbyRosterChange).mockClear();
    });

    it('notifies in-room and lobby channels when join keeps game pending', async () => {
        const game = createNewGameRecord('boggle-join-1', 'Host', 3, PLAYER_COLORS, 120_000);
        game.lastUpdateAt = Date.now();
        mockGetLobbyGame.mockResolvedValue(structuredClone(game));
        mockSaveGame.mockResolvedValue(undefined);

        const response = await POST({
            params: { gameId: 'boggle-join-1' },
            request: new Request('http://localhost/join', {
                method: 'POST',
                body: JSON.stringify({ playerName: 'Bobo' })
            }),
            platform: {} as App.Platform
        } as Parameters<typeof POST>[0]);

        expect(response.status).toBe(200);
        expect(WebSocketNotifications.notifyLobbyRosterChange).toHaveBeenCalledWith(
            expect.objectContaining({
                gameId: 'boggle-join-1',
                status: 'PENDING',
                players: expect.arrayContaining([
                    expect.objectContaining({ name: 'Host' }),
                    expect.objectContaining({ name: 'Bobo' })
                ])
            }),
            false
        );
    });
});
