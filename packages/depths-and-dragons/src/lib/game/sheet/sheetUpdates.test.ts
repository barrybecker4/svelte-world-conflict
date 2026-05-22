import { describe, it, expect } from 'vitest';
import type { GameRecord } from '../types';
import { parseBookkeepingDiff } from '../bookkeeping/bookkeeping';
import { applyBookkeepingDiff } from './sheetUpdates';
import { createUnifiedPartyLayout } from '../party/partyLayout';
import { applyImplicitPartyFromPlayerBatch } from '../party/applyImplicitParty';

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
                    spellSlots: {
                        byLevel: {
                            '1': { max: 2, used: 0 }
                        }
                    },
                    languages: ['Common'],
                    features: [],
                    conditions: ['prone'],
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

describe('applyBookkeepingDiff sheet deltas', () => {
    it('applies condition add and remove', () => {
        const game = minimalGame();
        const diff = parseBookkeepingDiff({
            deltas: [
                {
                    sheetId: '0',
                    conditionAdd: ['grappled'],
                    conditionRemove: ['prone']
                }
            ],
            events: []
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main');
        expect(game.dnd.sheets['0']!.conditions).toContain('grappled');
        expect(game.dnd.sheets['0']!.conditions).not.toContain('prone');
    });

    it('applies spell slot use and long rest recovery', () => {
        const game = minimalGame();
        const useDiff = parseBookkeepingDiff({
            deltas: [{ sheetId: '0', spellSlotUse: { level: 1, count: 1 } }],
            events: []
        });
        applyBookkeepingDiff(game, useDiff!, Date.now(), 'main');
        expect(game.dnd.sheets['0']!.spellSlots.byLevel['1']!.used).toBe(1);

        const restDiff = parseBookkeepingDiff({
            deltas: [{ sheetId: '0', longRest: true }],
            events: []
        });
        applyBookkeepingDiff(game, restDiff!, Date.now(), 'main');
        expect(game.dnd.sheets['0']!.spellSlots.byLevel['1']!.used).toBe(0);
    });

    it('merges split party when partyRegroup is true', () => {
        const game = minimalGame();
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 's1',
            ownerSlot: 1,
            name: 'Withers'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        applyImplicitPartyFromPlayerBatch(game, [
            {
                id: 'a',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'Barry goes east while Withers goes west',
                threadId: 'main'
            }
        ]);
        expect(game.dnd.party!.groups).toHaveLength(2);

        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            partyRegroup: true
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main', {
            narrative: 'Barry and Withers meet back at the fork and wait together.',
            playerTurns: 'We regroup at the fork.'
        });
        expect(game.dnd.party!.groups).toHaveLength(1);
        expect(game.dnd.chatTail.some((m) => m.text === 'The party regroups.')).toBe(true);
    });
});
