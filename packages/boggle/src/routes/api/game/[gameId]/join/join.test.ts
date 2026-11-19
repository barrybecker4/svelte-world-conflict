import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createNewGameRecord } from '#lib/game/initialState.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { POST } from './+server';

const mockLoadLobbyGame = vi.fn();
const mockSaveGame = vi.fn();
const mockRecordPlayersSeen = vi.fn();

vi.mock('#lib/server/GameStorage.js', () => ({
    GameStorage: {
        create: vi.fn(() => ({
            loadLobbyGame: mockLoadLobbyGame,
            saveGame: mockSaveGame
        }))
    }
}));

vi.mock('#lib/server/storage/GameStatsService.js', () => ({
    GameStatsService: {
        create: vi.fn(() => ({
            recordPlayersSeen: mockRecordPlayersSeen
        }))
    }
}));

vi.mock('#lib/server/WebSocketNotifier.js', () => ({
    WebSocketNotifications: {
        notifyLobbyRosterChange: vi.fn(async () => undefined)
    }
}));

import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';

describe('POST /api/game/[gameId]/join', () => {
    beforeEach(() => {
        mockLoadLobbyGame.mockReset();
        mockSaveGame.mockReset();
        mockRecordPlayersSeen.mockReset();
        vi.mocked(WebSocketNotifications.notifyLobbyRosterChange).mockClear();
    });

    it('notifies in-room and lobby channels when join keeps game pending', async () => {
        const game = createNewGameRecord('boggle-join-1', 'Host', 3, PLAYER_COLORS, 120_000);
        game.lastUpdateAt = Date.now();
        mockLoadLobbyGame.mockResolvedValue(structuredClone(game));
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
