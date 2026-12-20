import { describe, expect, it } from 'vitest';
import { apiRowToGalacticLobbyGame, summaryToGalacticLobbyGame } from './lobbyState';

describe('apiRowToGalacticLobbyGame', () => {
    it('keeps the room code from both HTTP and WebSocket lobby rows', () => {
        const row = {
            gameId: 'gc-1',
            roomCode: 'ABCD',
            status: 'PENDING',
            createdAt: 1,
            playerCount: 1,
            maxPlayers: 2
        };
        expect(apiRowToGalacticLobbyGame(row).roomCode).toBe('ABCD');
        expect(summaryToGalacticLobbyGame(row).roomCode).toBe('ABCD');
    });

    it('reads playerSlots from pendingConfiguration when absent on row', () => {
        const game = apiRowToGalacticLobbyGame({
            gameId: 'gc-abc123',
            status: 'PENDING',
            createdAt: 1,
            players: [{ slotIndex: 0, name: 'Host' }],
            pendingConfiguration: {
                playerSlots: [
                    { type: 'Set', slotIndex: 0, name: 'Host' },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Open', slotIndex: 2 }
                ],
                settings: { gameDuration: 15 }
            }
        });

        expect(game.playerSlots).toHaveLength(3);
        expect(game.maxPlayers).toBe(3);
        expect(game.settings).toEqual({ gameDuration: 15 });
    });
});
