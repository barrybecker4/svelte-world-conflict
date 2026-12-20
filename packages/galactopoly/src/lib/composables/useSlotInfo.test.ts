import { describe, expect, it } from 'vitest';
import { useSlotInfo } from './useSlotInfo';
import type { PendingGameData } from '#lib/game/entities/gameTypes.js';

describe('invite seat choices', () => {
    it('excludes occupied token seats by configured index, not list position', () => {
        const game: PendingGameData = {
            gameId: 'game-1',
            status: 'PENDING',
            players: [
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 4, name: 'Guest' }
            ],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set' },
                    { slotIndex: 4, type: 'Open' },
                    { slotIndex: 5, type: 'Open' }
                ]
            }
        };
        const slots = useSlotInfo(game.gameId, { value: game });
        expect(slots.getAllSlots().filter(s => s.type === 'open').map(s => s.slotIndex)).toEqual([5]);
        expect(slots.countSeatedPlayers()).toBe(2);
    });
});
