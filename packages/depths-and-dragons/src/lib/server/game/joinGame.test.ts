import { describe, expect, it, vi } from 'vitest';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';
import { handleJoinGame } from './joinGame';

vi.mock('$lib/server/storage/GameStorage', () => ({
    GameStorage: {
        create: vi.fn(() => ({
            getGame: vi.fn(async () => createNewGameRecord('dnd-join-test', 'Host', 2, PLAYER_COLORS)),
            saveGame: vi.fn(async () => undefined)
        }))
    }
}));

vi.mock('$lib/server/storage/GameStatsService', () => ({
    GameStatsService: {
        create: vi.fn(() => ({ recordLobbyUpdate: vi.fn(async () => undefined) }))
    }
}));

vi.mock('$lib/server/websocket/WebSocketNotifier', () => ({
    wsNotifyEnv: vi.fn(() => undefined),
    WebSocketNotifications: {
        lobbyGameRemoved: vi.fn(async () => undefined),
        lobbyGameUpdated: vi.fn(async () => undefined),
        gameStarted: vi.fn(async () => undefined),
        gameUpdate: vi.fn(async () => undefined)
    }
}));

describe('handleJoinGame', () => {
    it('rejects invalid character setup', async () => {
        const response = await handleJoinGame('dnd-join-test', {}, {} as App.Platform);
        expect(response.status).toBe(400);
    });

    it('joins a valid guest into lobby', async () => {
        const response = await handleJoinGame(
            'dnd-join-test',
            {
                playerSetup: {
                    characterName: 'Guest',
                    race: 'Human',
                    charClass: 'Fighter',
                    gender: 'Male'
                }
            },
            {} as App.Platform
        );
        expect(response.status).toBe(200);
        const body = (await response.json()) as { playerSlotIndex: number; started: boolean };
        expect(body.playerSlotIndex).toBe(1);
        expect(body.started).toBe(true);
    });
});
