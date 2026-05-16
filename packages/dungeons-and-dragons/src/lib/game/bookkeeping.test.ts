import { describe, it, expect } from 'vitest';
import { parseBookkeepingDiff } from './bookkeeping';
import { applyBookkeepingDiff } from './sheetUpdates';
import type { GameRecord } from './types';
import { createInitialDndState } from './phases';

function minimalGame(): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'Hero', color: '#f00' }],
        dnd: createInitialDndState('sunless-citadel', [{ slotIndex: 0, name: 'Hero', color: '#f00' }]),
        createdAt: Date.now()
    };
}

describe('bookkeeping', () => {
    it('parses valid diff', () => {
        const diff = parseBookkeepingDiff({
            deltas: [{ sheetId: 'sheet-0', hp: { current: 8 } }],
            events: [{ kind: 'combat', text: 'Goblin hit', actors: ['Goblin'] }]
        });
        expect(diff).not.toBeNull();
        expect(diff!.deltas[0].hp?.current).toBe(8);
    });

    it('applies hp delta', () => {
        const game = minimalGame();
        const diff = parseBookkeepingDiff({
            deltas: [{ sheetId: '0', hp: { current: 5 } }],
            events: []
        });
        applyBookkeepingDiff(game, diff!, Date.now());
        const sheet = game.dnd.sheets['0'];
        expect(sheet?.hp.current).toBe(5);
    });
});
