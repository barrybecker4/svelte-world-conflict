import { describe, it, expect } from 'vitest';
import type { CharacterSheet, ChatMessage, GameRecord } from '../types';
import { applyImplicitPartyFromPlayerBatch } from './applyImplicitParty';
import { createUnifiedPartyLayout } from './partyLayout';

function sheet(slot: number, name: string, cls = 'Druid'): CharacterSheet {
    return {
        id: `s${slot}`,
        ownerSlot: slot,
        name,
        class: cls,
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
    };
}

const sheets: Record<string, CharacterSheet> = {
    '0': sheet(0, 'Barry', 'Druid'),
    '1': sheet(1, 'Withers', 'Wizard')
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

function gameWithFourPlayerParty(): GameRecord {
    const fourSheets: Record<string, CharacterSheet> = {
        '0': sheet(0, 'Barry'),
        '1': sheet(1, 'Svedlana'),
        '2': sheet(2, 'Blob'),
        '3': sheet(3, 'Fifi')
    };
    return {
        gameId: 'split-test-4p',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [
            { slotIndex: 0, name: 'P0', color: '#f00' },
            { slotIndex: 1, name: 'P1', color: '#0f0' },
            { slotIndex: 2, name: 'P2', color: '#00f' },
            { slotIndex: 3, name: 'P3', color: '#ff0' }
        ],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: fourSheets,
            log: { compressedSummary: '', recentEvents: [] },
            party: createUnifiedPartyLayout([0, 1, 2, 3]),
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

    it('splits 4-player party into two pairs from "splits up" + pair descriptions', () => {
        const game = gameWithFourPlayerParty();
        const batch = [
            action(
                0,
                'The party splits up. Barry and Svedlana cross the bridge. Blob and fifi go back to the stone stairs that we originally descended.'
            )
        ];
        const result = applyImplicitPartyFromPlayerBatch(game, batch);

        expect(result.changed).toBe(true);
        expect(result.split).not.toBeNull();
        expect(game.dnd.party!.groups).toHaveLength(2);

        const partitions = game.dnd.party!.groups
            .map((g) => [...g.memberSlots].sort((a, b) => a - b))
            .sort((a, b) => a[0]! - b[0]!);
        expect(partitions).toEqual([
            [0, 1],
            [2, 3]
        ]);

        const threads = game.dnd.party!.groups.map((g) => g.threadId);
        expect(new Set(threads).size).toBe(2);
        for (const g of game.dnd.party!.groups) {
            expect(g.visibleThreadIds).toEqual([g.threadId]);
        }
        expect(result.followUpTurns).toHaveLength(2);

        const groupForSlot = (slot: number) =>
            game.dnd.party!.groups.find((g) => g.memberSlots.includes(slot))!;
        const bridgeGroupThread = groupForSlot(0).threadId;
        const stairsGroupThread = groupForSlot(2).threadId;
        expect(bridgeGroupThread).not.toBe(stairsGroupThread);

        const bridgeTurn = result.followUpTurns.find((t) => t.threadId === bridgeGroupThread)!;
        const stairsTurn = result.followUpTurns.find((t) => t.threadId === stairsGroupThread)!;
        expect(bridgeTurn.messages[0]!.text).toMatch(/cross the bridge/i);
        expect(stairsTurn.messages[0]!.text).toMatch(/stone stairs/i);
    });

    it('splits "A and B go X, leaving C and D behind" into exactly two pairs (not four solos)', () => {
        const game = gameWithFourPlayerParty();
        const batch = [
            action(
                3,
                'Blob and fifi go deeper into the thicket, leaving Barry and Svedlana far behind'
            )
        ];
        const result = applyImplicitPartyFromPlayerBatch(game, batch);

        expect(result.changed).toBe(true);
        expect(game.dnd.party!.groups).toHaveLength(2);

        const partitions = game.dnd.party!.groups
            .map((g) => [...g.memberSlots].sort((a, b) => a - b))
            .sort((a, b) => a[0]! - b[0]!);
        expect(partitions).toEqual([
            [0, 1], // Barry + Svedlana
            [2, 3]  // Blob + Fifi
        ]);

        expect(result.followUpTurns).toHaveLength(2);
    });

    it('does NOT split when all four players are described moving together in one clause', () => {
        const game = gameWithFourPlayerParty();
        const result = applyImplicitPartyFromPlayerBatch(game, [
            action(0, 'Blob, Fifi, Barry, and Svedlana all head north toward the dungeon')
        ]);
        expect(result.changed).toBe(false);
        expect(game.dnd.party!.groups).toHaveLength(1);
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
