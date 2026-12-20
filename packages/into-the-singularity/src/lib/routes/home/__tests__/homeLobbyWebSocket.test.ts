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
            game: {
                gameId: 'its-2',
                roomCode: 'ABCD',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 4,
                createdAt: 200
            }
        } as never);

        expect(next.map(game => game.gameId)).toEqual(['its-2', 'its-1']);
        expect(asLobbyGamesForSharedUi(next)[0].roomCode).toBe('ABCD');
    });

    it('returns current games when message is not gameCreated', () => {
        const currentGames: LobbyGame[] = [
            { gameId: 'its-1', status: 'PENDING', playerCount: 1, maxPlayers: 4, createdAt: 100 }
        ];
        const next = reduceLobbyGamesAfterWebSocketMessage(currentGames, { event: 'other' } as never);
        expect(next).toEqual(currentGames);
    });

    it('merges gameUpdated for an existing pending game', () => {
        const currentGames: LobbyGame[] = [
            { gameId: 'its-1', status: 'PENDING', playerCount: 1, maxPlayers: 3, createdAt: 100, players: [] }
        ];
        const next = reduceLobbyGamesAfterWebSocketMessage(currentGames, {
            type: 'lobbyUpdate',
            event: 'gameUpdated',
            game: {
                gameId: 'its-1',
                status: 'PENDING',
                playerCount: 2,
                maxPlayers: 3,
                createdAt: 100,
                players: [
                    { slotIndex: 0, name: 'A' },
                    { slotIndex: 2, name: 'B' }
                ]
            }
        } as never);

        expect(next).toHaveLength(1);
        expect(next[0].playerCount).toBe(2);
        expect((next[0].players as { slotIndex: number }[]).map(p => p.slotIndex)).toEqual([0, 2]);
    });

    it('removes a game on gameRemoved', () => {
        const currentGames: LobbyGame[] = [
            { gameId: 'its-1', status: 'PENDING', playerCount: 1, maxPlayers: 4, createdAt: 100 },
            { gameId: 'its-2', status: 'PENDING', playerCount: 1, maxPlayers: 4, createdAt: 200 }
        ];
        const next = reduceLobbyGamesAfterWebSocketMessage(currentGames, {
            type: 'lobbyUpdate',
            event: 'gameRemoved',
            gameId: 'its-1'
        } as never);

        expect(next.map(g => g.gameId)).toEqual(['its-2']);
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
                players: [{ slotIndex: 0, name: 'A' }, { name: 'Bad' }] as unknown as LobbyGame['players']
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
