import { describe, it, expect } from 'vitest';
import { isGameStale, filterValidatedOpenGame } from './openGamesListing';
import type { GameRecord } from './types';

function openPending(createdAt = 1000): GameRecord {
    return {
        gameId: 'sp-open',
        status: 'PENDING',
        createdAt,
        lastUpdateAt: createdAt,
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
                { slotIndex: 1, type: 'Open' }
            ],
            settings: {}
        }
    };
}

describe('isGameStale', () => {
    it('compares createdAt against threshold', () => {
        expect(isGameStale(100, 200)).toBe(true);
        expect(isGameStale(300, 200)).toBe(false);
    });
});

describe('filterValidatedOpenGame', () => {
    it('drops missing games', () => {
        expect(filterValidatedOpenGame(null, 0)).toEqual({ drop: true });
    });

    it('marks stale games', () => {
        expect(filterValidatedOpenGame(openPending(50), 100)).toEqual({ stale: 'sp-open' });
    });

    it('drops non-pending or full games', () => {
        const active = { ...openPending(), status: 'ACTIVE' as const };
        expect(filterValidatedOpenGame(active, 0)).toEqual({ drop: true });

        const full = openPending();
        full.pendingConfiguration!.playerSlots[1]!.type = 'Set';
        full.players.push({
            slotIndex: 1,
            name: 'Guest',
            color: '#FF6B6B',
            isAI: false,
            stealVolume: 0,
            ownDrained: 0
        });
        expect(filterValidatedOpenGame(full, 0)).toEqual({ drop: true });
    });

    it('keeps pending games with open slots', () => {
        const game = openPending(500);
        expect(filterValidatedOpenGame(game, 100)).toEqual({ keep: game });
    });
});
