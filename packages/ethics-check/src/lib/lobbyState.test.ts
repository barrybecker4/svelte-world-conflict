import { describe, expect, it } from 'vitest';
import { createEthicsCheckLobbyMergeOptions, toOpenGameDisplay } from './lobbyState';

describe('lobbyState', () => {
    it('maps open game info to display', () => {
        const display = toOpenGameDisplay({
            gameId: 'abc',
            roomCode: 'WXYZ',
            status: 'PENDING',
            hostSlotIndex: 0,
            createdAt: 1,
            playerCount: 1,
            maxPlayers: 4,
            players: [{ slotIndex: 0, name: 'Alice', color: '#fff' }]
        });
        expect(display.creator).toBe('Alice');
        expect(display.maxPlayers).toBe(4);
        expect(display.roomCode).toBe('WXYZ');
    });

    it('creates merge options', () => {
        expect(createEthicsCheckLobbyMergeOptions()).toBeTruthy();
    });
});
