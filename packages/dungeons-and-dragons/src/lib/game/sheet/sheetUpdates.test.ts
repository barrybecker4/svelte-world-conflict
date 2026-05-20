import { describe, it, expect } from 'vitest';
import type { GameRecord } from '../types';
import { parseBookkeepingDiff } from '../bookkeeping/bookkeeping';
import { applyBookkeepingDiff } from './sheetUpdates';
import { createUnifiedPartyLayout } from '../party/partyLayout';

function minimalGame(): GameRecord {
    return {
        gameId: 'g',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'P', color: '#f00' }],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 's0',
                    ownerSlot: 0,
                    name: 'Barry',
                    class: 'Fighter',
                    race: 'Human',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 10, max: 10 },
                    ac: 14,
                    abilities: { STR: 14, DEX: 10, CON: 12, INT: 10, WIS: 10, CHA: 10 },
                    savingThrows: [],
                    skills: [],
                    inventory: [],
                    spells: [],
                    spellSlots: { byLevel: {} },
                    languages: ['Common'],
                    features: [],
                    conditions: [],
                    xp: 0,
                    gold: 0,
                    notes: ''
                }
            },
            log: { compressedSummary: '', recentEvents: [] },
            party: createUnifiedPartyLayout([0]),
            chatTail: []
        },
        createdAt: Date.now()
    };
}

describe('applyBookkeepingDiff threadId', () => {
    it('stamps events with the active thread', () => {
        const game = minimalGame();
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [{ kind: 'combat', text: 'Goblin slain', actors: ['Barry'] }]
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'thread-east');
        expect(game.dnd.log.recentEvents[0]!.threadId).toBe('thread-east');
    });
});
