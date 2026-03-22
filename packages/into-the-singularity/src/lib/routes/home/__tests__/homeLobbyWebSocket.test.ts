import { describe, expect, it } from 'vitest';
import {
    asLobbyGamesForSharedUi,
    isGameCreatedMessage,
    reduceLobbyGamesAfterWebSocketMessage
} from '../homeLobbyWebSocket';
import type { LobbyGame } from '../lobbyState';

describe('reduceLobbyGamesAfterWebSocketMessage', () => {
    it('adds a created game when message is gameCreated', () => {
        const currentGames: LobbyGame[] = [
            { gameId: 'its-1', status: 'PENDING', playerCount: 1, maxPlayers: 4, createdAt: 100 }
        ];
        const next = reduceLobbyGamesAfterWebSocketMessage(currentGames, {
            event: 'gameCreated',
            game: { gameId: 'its-2', status: 'PENDING', playerCount: 1, maxPlayers: 4, createdAt: 200 }
        } as never);

        expect(next.map(game => game.gameId)).toEqual(['its-2', 'its-1']);
    });

    it('returns current games when message is not gameCreated', () => {
        const currentGames: LobbyGame[] = [
            { gameId: 'its-1', status: 'PENDING', playerCount: 1, maxPlayers: 4, createdAt: 100 }
        ];
        const next = reduceLobbyGamesAfterWebSocketMessage(currentGames, { event: 'other' } as never);
        expect(next).toEqual(currentGames);
    });
});

describe('isGameCreatedMessage', () => {
    it('identifies gameCreated events with payload', () => {
        expect(isGameCreatedMessage({ event: 'gameCreated', game: { gameId: 'its-1' } } as never)).toBe(true);
        expect(isGameCreatedMessage({ event: 'gameCreated' } as never)).toBe(false);
    });
});

describe('asLobbyGamesForSharedUi', () => {
    it('filters malformed players and keeps valid players', () => {
        const result = asLobbyGamesForSharedUi([
            {
                gameId: 'its-1',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 4,
                createdAt: 100,
                players: [{ slotIndex: 0, name: 'A' }, { name: 'Bad' }]
            }
        ]);

        expect(result[0].players).toEqual([{ slotIndex: 0, name: 'A' }]);
    });

    it('preserves pendingConfiguration for lobby join slot buttons', () => {
        const pendingConfiguration = {
            playerSlots: [
                { slotIndex: 0, type: 'Set' },
                { slotIndex: 1, type: 'AI' },
                { slotIndex: 2, type: 'Open' }
            ]
        };
        const result = asLobbyGamesForSharedUi([
            {
                gameId: 'its-1',
                status: 'PENDING',
                playerCount: 2,
                maxPlayers: 3,
                createdAt: 100,
                pendingConfiguration
            }
        ]);

        expect(result[0].pendingConfiguration).toEqual(pendingConfiguration);
    });
});
