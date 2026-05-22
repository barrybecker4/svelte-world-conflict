import { describe, it, expect } from 'vitest';
import type { GameRecord } from '../types';
import { createUnifiedPartyLayout } from '../party/partyLayout';
import { applyImplicitPartyFromPlayerBatch } from '../party/applyImplicitParty';
import { parseBookkeepingDiff } from './bookkeeping';
import {
    filterBookkeepingPartyRegroup,
    shouldApplyBookkeepingPartyRegroup
} from './partyRegroupBookkeeping';
import { applyBookkeepingDiff } from '../sheet/sheetUpdates';

function minimalGame(): GameRecord {
    return {
        gameId: 'g',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [
            { slotIndex: 0, name: 'K', color: '#f00' },
            { slotIndex: 1, name: 'B', color: '#0f0' }
        ],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 's0',
                    ownerSlot: 0,
                    name: 'Karlach',
                    class: 'Barbarian',
                    race: 'Tiefling',
                    gender: 'Female',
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
                },
                '1': {
                    id: 's1',
                    ownerSlot: 1,
                    name: 'Blibi',
                    class: 'Wizard',
                    race: 'Gnome',
                    gender: 'Female',
                    level: 1,
                    hp: { current: 8, max: 8 },
                    ac: 12,
                    abilities: { STR: 8, DEX: 12, CON: 10, INT: 16, WIS: 10, CHA: 10 },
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
            chatTail: [],
            party: createUnifiedPartyLayout([0, 1])
        },
        createdAt: Date.now()
    };
}

describe('partyRegroupBookkeeping', () => {
    it('does not regroup when one PC returns to town after a split', () => {
        const game = minimalGame();
        applyImplicitPartyFromPlayerBatch(game, [
            {
                id: 'a',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'Split up. Karlach descends, while Blibi goes back to town.',
                threadId: 'main'
            }
        ]);
        expect(game.dnd.party!.groups).toHaveLength(2);

        const narrative =
            'As Blibi returns to the surface village, she sees the familiar sights of the bustling market square.';
        const playerTurns = 'Blibi goes back to town.';

        expect(shouldApplyBookkeepingPartyRegroup(game, narrative, playerTurns)).toBe(false);

        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            partyRegroup: true
        })!;
        applyBookkeepingDiff(game, diff, Date.now(), 'thread-blibi', {
            narrative,
            playerTurns
        });

        expect(game.dnd.party!.groups).toHaveLength(2);
        expect(game.dnd.chatTail.some((m) => m.text === 'The party regroups.')).toBe(false);
    });

    it('allows regroup when transcript has explicit reunion language', () => {
        const game = minimalGame();
        applyImplicitPartyFromPlayerBatch(game, [
            {
                id: 'a',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'Karlach goes east while Blibi goes west',
                threadId: 'main'
            }
        ]);
        expect(game.dnd.party!.groups).toHaveLength(2);

        const narrative = 'Karlach and Blibi meet back at the fork and wait for each other.';
        const playerTurns = 'We regroup at the fork.';

        expect(shouldApplyBookkeepingPartyRegroup(game, narrative, playerTurns)).toBe(true);

        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            partyRegroup: true
        })!;
        const filtered = filterBookkeepingPartyRegroup(diff, game, narrative, playerTurns);
        expect(filtered.partyRegroup).toBe(true);
    });

    it('strips partyRegroup from diff when transcript does not justify it', () => {
        const game = minimalGame();
        game.dnd.party!.groups = [
            { id: 'a', memberSlots: [0], threadId: 't0', visibleThreadIds: ['t0'] },
            { id: 'b', memberSlots: [1], threadId: 't1', visibleThreadIds: ['t1'] }
        ];
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            partyRegroup: true
        })!;
        const filtered = filterBookkeepingPartyRegroup(
            diff,
            game,
            'Blibi walks into the tavern.',
            'Blibi goes back to town.'
        );
        expect(filtered.partyRegroup).toBeUndefined();
    });
});
