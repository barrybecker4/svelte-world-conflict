import { describe, it, expect } from 'vitest';
import { hasOpenSlots } from './gameSlots';
import type { GameRecord } from './types';

function pending(open = true): GameRecord {
    return {
        gameId: 'sp-1',
        status: 'PENDING',
        createdAt: 1,
        lastUpdateAt: 1,
        gameType: 'MULTIPLAYER',
        players: [
            {
                slotIndex: 0,
                name: 'Host',
                color: '#51B8FF',
                isAI: false,
                stealVolume: 0,
                ownDrained: 0
            }
        ],
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: open ? 'Open' : 'Set', name: open ? undefined : 'Guest' }
            ],
            settings: {}
        }
    };
}

describe('hasOpenSlots', () => {
    it('is true when an Open seat is empty', () => {
        expect(hasOpenSlots(pending(true))).toBe(true);
    });

    it('is false when no Open seats remain', () => {
        const game = pending(false);
        game.players.push({
            slotIndex: 1,
            name: 'Guest',
            color: '#FF6B6B',
            isAI: false,
            stealVolume: 0,
            ownDrained: 0
        });
        expect(hasOpenSlots(game)).toBe(false);
    });

    it('is false without pending configuration', () => {
        expect(hasOpenSlots({ players: [], pendingConfiguration: undefined })).toBe(false);
    });
});
