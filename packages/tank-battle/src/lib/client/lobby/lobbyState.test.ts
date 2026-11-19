import { describe, expect, it } from 'vitest';
import {
    apiRowToTankLobbyGame,
    maxPlayersFromSlots,
    mergeFetchedTankGamesWithExisting,
    sortTankLobbyGames,
    type TankLobbyGame
} from '#lib/client/lobby/lobbyState.js';

function makeLobbyGame(overrides: Partial<TankLobbyGame> = {}): TankLobbyGame {
    return {
        gameId: 'tb-1',
        status: 'PENDING',
        createdAt: 1000,
        playerCount: 1,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'Pilot' }],
        playerSlots: [
            { slotIndex: 0, type: 'Set', name: 'Pilot' },
            { slotIndex: 1, type: 'Open' }
        ],
        ...overrides
    };
}

describe('apiRowToTankLobbyGame', () => {
    it('counts maxPlayers from non-disabled slots', () => {
        const game = apiRowToTankLobbyGame({
            gameId: 'tb-2',
            status: 'PENDING',
            createdAt: 500,
            players: [{ slotIndex: 0, name: 'Pilot' }],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Pilot' },
                    { slotIndex: 1, type: 'Disabled' },
                    { slotIndex: 2, type: 'Open' }
                ]
            }
        });

        expect(game.maxPlayers).toBe(3);
        expect(game.playerCount).toBe(1);
    });

    it('falls back to player count when all slots are disabled', () => {
        expect(
            maxPlayersFromSlots(
                [
                    { slotIndex: 0, type: 'Disabled' },
                    { slotIndex: 1, type: 'Disabled' }
                ],
                3
            )
        ).toBe(3);
    });
});

describe('sortTankLobbyGames', () => {
    it('sorts newest games first', () => {
        const sorted = sortTankLobbyGames([
            makeLobbyGame({ gameId: 'old', createdAt: 100 }),
            makeLobbyGame({ gameId: 'new', createdAt: 900 })
        ]);

        expect(sorted.map(g => g.gameId)).toEqual(['new', 'old']);
    });
});

describe('mergeFetchedTankGamesWithExisting', () => {
    it('keeps fetched-only PENDING games not in current list', () => {
        const current = [makeLobbyGame({ gameId: 'tb-existing' })];
        const fetched = [
            makeLobbyGame({ gameId: 'tb-existing', playerCount: 2 }),
            makeLobbyGame({ gameId: 'tb-new', status: 'PENDING' })
        ];

        const merged = mergeFetchedTankGamesWithExisting(current, fetched);
        expect(merged.some(g => g.gameId === 'tb-new')).toBe(true);
        expect(merged.find(g => g.gameId === 'tb-existing')?.playerCount).toBe(2);
    });
});
