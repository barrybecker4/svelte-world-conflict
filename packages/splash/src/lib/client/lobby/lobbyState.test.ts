import { describe, expect, it } from 'vitest';
import { sortSplashLobbyGames, type SplashLobbyGame } from './lobbyState';

function game(id: string, createdAt: number): SplashLobbyGame {
    return {
        gameId: id,
        status: 'PENDING',
        createdAt,
        playerCount: 1,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'Host' }],
        playerSlots: [{ type: 'Set', slotIndex: 0, name: 'Host' }]
    };
}

describe('sortSplashLobbyGames', () => {
    it('sorts newest first without mutating the input', () => {
        const older = game('old', 10);
        const newer = game('new', 20);
        const input = [older, newer];
        expect(sortSplashLobbyGames(input).map(g => g.gameId)).toEqual(['new', 'old']);
        expect(input.map(g => g.gameId)).toEqual(['old', 'new']);
    });
});
