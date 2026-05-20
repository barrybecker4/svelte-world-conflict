import { describe, it, expect } from 'vitest';
import type { CharacterSheet, ChatMessage, GameRecord } from '../types';
import { applyImplicitPartyFromPlayerBatch } from './applyImplicitParty';
import { createUnifiedPartyLayout } from './partyLayout';

const sheets: Record<string, CharacterSheet> = {
    '0': {
        id: 's0',
        ownerSlot: 0,
        name: 'Barry',
        class: 'Druid',
        race: 'Human',
        gender: 'Male',
        level: 1,
        hp: { current: 10, max: 10 },
        ac: 12,
        abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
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
        name: 'Withers',
        class: 'Wizard',
        race: 'Elf',
        gender: 'Male',
        level: 1,
        hp: { current: 8, max: 8 },
        ac: 11,
        abilities: { STR: 8, DEX: 10, CON: 10, INT: 14, WIS: 10, CHA: 10 },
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
};

function gameWithParty(): GameRecord {
    return {
        gameId: 'split-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [
            { slotIndex: 0, name: 'P0', color: '#f00' },
            { slotIndex: 1, name: 'P1', color: '#0f0' }
        ],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets,
            log: { compressedSummary: '', recentEvents: [] },
            party: createUnifiedPartyLayout([0, 1]),
            chatTail: []
        },
        createdAt: Date.now()
    };
}

function action(slot: number, text: string): ChatMessage {
    return {
        id: crypto.randomUUID(),
        t: Date.now(),
        authorSlot: slot,
        kind: 'action',
        text,
        threadId: 'main'
    };
}

describe('applyImplicitPartyFromPlayerBatch', () => {
    it('splits into separate threads with independent visible history', () => {
        const game = gameWithParty();
        const batch = [action(0, 'Barry goes east while Withers goes west')];
        const result = applyImplicitPartyFromPlayerBatch(game, batch);

        expect(result.changed).toBe(true);
        expect(result.split).not.toBeNull();
        expect(game.dnd.party!.groups).toHaveLength(2);

        const threads = game.dnd.party!.groups.map((g) => g.threadId);
        expect(new Set(threads).size).toBe(2);
        for (const g of game.dnd.party!.groups) {
            expect(g.visibleThreadIds).toEqual([g.threadId]);
        }
        expect(result.followUpTurns).toHaveLength(2);
    });

    it('regroups and widens visibleThreadIds', () => {
        const game = gameWithParty();
        applyImplicitPartyFromPlayerBatch(game, [
            action(0, 'Barry goes east while Withers goes west')
        ]);
        const formerThreads = game.dnd.party!.groups.map((g) => g.threadId);

        const regroup = applyImplicitPartyFromPlayerBatch(game, [
            action(0, 'We meet back at the fork and wait to regroup')
        ]);

        expect(regroup.regrouped).toBe(true);
        expect(game.dnd.party!.groups).toHaveLength(1);
        const visible = game.dnd.party!.groups[0]!.visibleThreadIds;
        for (const tid of formerThreads) {
            expect(visible).toContain(tid);
        }
    });
});
