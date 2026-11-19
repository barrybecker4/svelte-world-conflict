import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';
import type { GameRecord } from '@dnd/game-core/types';
import { handleJoinGame } from './joinGame';

const gameState = vi.hoisted(() => {
    let game: GameRecord | null = null;
    const storageMock = {
        getGame: vi.fn(async () => game),
        saveGame: vi.fn(async (next: GameRecord) => {
            game = next;
        })
    };
    return {
        setGame(next: GameRecord) {
            game = next;
        },
        getGame() {
            return game;
        },
        storageMock
    };
});

vi.mock('#lib/server/storage/GameStorage.js', () => ({
    GameStorage: {
        create: vi.fn(() => gameState.storageMock)
    }
}));

vi.mock('#lib/server/storage/GameStatsService.js', () => ({
    GameStatsService: {
        create: vi.fn(() => ({ recordLobbyUpdate: vi.fn(async () => undefined) }))
    }
}));

vi.mock('#lib/server/websocket/WebSocketNotifier.js', () => ({
    wsNotifyEnv: vi.fn(() => undefined),
    WebSocketNotifications: {
        lobbyGameRemoved: vi.fn(async () => undefined),
        lobbyGameUpdated: vi.fn(async () => undefined),
        gameStarted: vi.fn(async () => undefined),
        gameUpdate: vi.fn(async () => undefined)
    }
}));

describe('handleJoinGame', () => {
    beforeEach(() => {
        gameState.setGame(createNewGameRecord('dnd-join-test', 'Host', 2, PLAYER_COLORS));
        gameState.storageMock.getGame.mockClear();
        gameState.storageMock.saveGame.mockClear();
    });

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
        expect(gameState.getGame()?.players[1]?.name).toBe('Guest');
    });
});
