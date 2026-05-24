import { describe, it, expect } from 'vitest';
import type { CharacterSheet } from '../types';
import { inferPartyRegroupFromMessages, inferPartySplitFromMessages } from './partyLayoutFromText';
import { createUnifiedPartyLayout as unified } from './partyLayout';

function makeSheet(slot: number, name: string): CharacterSheet {
    return {
        id: `s${slot}`,
        ownerSlot: slot,
        name,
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
    };
}

const sheets: Record<string, CharacterSheet> = {
    '0': makeSheet(0, 'Barry'),
    '1': makeSheet(1, 'Withers')
};

const fourSheets: Record<string, CharacterSheet> = {
    '0': makeSheet(0, 'Barry'),
    '1': makeSheet(1, 'Svedlana'),
    '2': makeSheet(2, 'Blob'),
    '3': makeSheet(3, 'Fifi')
};

const slots4 = [0, 1, 2, 3];

describe('inferPartySplitFromMessages', () => {
    it('detects split when one PC reads while another moves alone', () => {
        const barFifi: Record<string, CharacterSheet> = {
            '0': makeSheet(0, 'Bar'),
            '1': makeSheet(1, 'Fifi')
        };
        const split = inferPartySplitFromMessages(
            ['Fifi reads the book, while Bar continues on to the east by himself'],
            barFifi,
            [0, 1],
            0
        );
        expect(split).not.toBeNull();
        expect(split!.groups).toHaveLength(2);
        expect(split!.groups).toContainEqual([0]);
        expect(split!.groups).toContainEqual([1]);
    });

    it('detects split from solo movement phrasing', () => {
        const barFifi: Record<string, CharacterSheet> = {
            '0': makeSheet(0, 'Bar'),
            '1': makeSheet(1, 'Fifi')
        };
        const split = inferPartySplitFromMessages(
            ['Bar goes south on his own, ignoring the figure. He is now separate from fifi.'],
            barFifi,
            [0, 1],
            0
        );
        expect(split).not.toBeNull();
        expect(split!.groups).toContainEqual([0]);
    });

    it('detects east/west split from while clause', () => {
        const split = inferPartySplitFromMessages(
            [
                'I (Barry) goes down the east corridor while Withers goes down the west corridor'
            ],
            sheets,
            [0, 1],
            0
        );
        expect(split).not.toBeNull();
        expect(split!.groups).toHaveLength(2);
        expect(split!.groups).toContainEqual([0]);
        expect(split!.groups).toContainEqual([1]);
    });

    it('detects split with explicit "splits up" intent and "cross"/"go back" verbs (4-player party)', () => {
        const split = inferPartySplitFromMessages(
            [
                'The party splits up. Barry and Svedlana cross the bridge. Blob and fifi go back to the stone stairs that we originally descended.'
            ],
            fourSheets,
            [0, 1, 2, 3],
            0
        );
        expect(split).not.toBeNull();
        expect(split!.groups).toHaveLength(2);
        expect(split!.groups).toContainEqual([0, 1]);
        expect(split!.groups).toContainEqual([2, 3]);
    });

    it('detects split with "cross" as movement verb', () => {
        const split = inferPartySplitFromMessages(
            ['Barry crosses the bridge while Withers heads back to camp'],
            sheets,
            [0, 1],
            0
        );
        expect(split).not.toBeNull();
        expect(split!.groups).toHaveLength(2);
    });

    it('detects split via explicit split intent even when one clause lacks a movement verb', () => {
        const split = inferPartySplitFromMessages(
            ['The party splits up. Barry guards the door. Withers picks the lock on the chest.'],
            sheets,
            [0, 1],
            0
        );
        expect(split).not.toBeNull();
        expect(split!.groups).toHaveLength(2);
        expect(split!.groups).toContainEqual([0]);
        expect(split!.groups).toContainEqual([1]);
    });

    it('does not split when no split intent and no movement verbs', () => {
        const split = inferPartySplitFromMessages(
            ['Barry watches the door. Withers studies the runes.'],
            sheets,
            [0, 1],
            0
        );
        expect(split).toBeNull();
    });

    it('splits "A and B go X, leaving C and D behind" into two pairs', () => {
        const split = inferPartySplitFromMessages(
            ['Blob and fifi go deeper into the thicket, leaving Barry and Svedlana far behind'],
            fourSheets,
            slots4,
            2
        );
        expect(split).not.toBeNull();
        expect(split!.groups).toHaveLength(2);
        expect(split!.groups).toContainEqual([2, 3]); // Blob + Fifi
        expect(split!.groups).toContainEqual([0, 1]); // Barry + Svedlana
    });

    it('splits "A and B go north, C and D go south" (comma+name) into two pairs', () => {
        const split = inferPartySplitFromMessages(
            ['Blob and Fifi go north, Barry and Svedlana go south'],
            fourSheets,
            slots4,
            2
        );
        expect(split).not.toBeNull();
        expect(split!.groups).toHaveLength(2);
        expect(split!.groups).toContainEqual([2, 3]);
        expect(split!.groups).toContainEqual([0, 1]);
    });

    it('splits on "Players split" with east/west headings and Karlack typo', () => {
        const karlachBlibi: Record<string, CharacterSheet> = {
            '0': { ...makeSheet(0, 'Karlach'), race: 'Tiefling', class: 'Barbarian', gender: 'Female' },
            '1': { ...makeSheet(1, 'Blibi'), race: 'Gnome', class: 'Wizard', gender: 'Male' }
        };
        const split = inferPartySplitFromMessages(
            ['Players split. Karlack heads west, Blibi heads east.'],
            karlachBlibi,
            [0, 1]
        );
        expect(split).not.toBeNull();
        expect(split!.groups).toHaveLength(2);
        expect(split!.groups).toContainEqual([0]);
        expect(split!.groups).toContainEqual([1]);
    });

    it('splits when one PC name is misspelled but split intent and other clause has movement', () => {
        const karlachBlibi: Record<string, CharacterSheet> = {
            '0': { ...makeSheet(0, 'Karlach'), race: 'Tiefling', class: 'Barbarian', gender: 'Female' },
            '1': { ...makeSheet(1, 'Blibi'), race: 'Gnome', class: 'Wizard', gender: 'Male' }
        };
        const split = inferPartySplitFromMessages(
            ['Split up. Karlach continues north, while Bibli goes south.'],
            karlachBlibi,
            [0, 1]
        );
        expect(split).not.toBeNull();
        expect(split!.groups).toHaveLength(2);
        expect(split!.groups).toContainEqual([0]);
        expect(split!.groups).toContainEqual([1]);
    });

    it('does NOT split when all four are described moving together in one clause', () => {
        const split = inferPartySplitFromMessages(
            ['Blob, Fifi, Barry, and Svedlana all head north toward the dungeon'],
            fourSheets,
            slots4,
            0
        );
        // All four in one motion clause with no split intent = no split
        expect(split).toBeNull();
    });

    it('detects regroup intent', () => {
        const layout = unified([0, 1]);
        layout.groups = [
            { id: 'a', memberSlots: [0], threadId: 't0', visibleThreadIds: ['t0'] },
            { id: 'b', memberSlots: [1], threadId: 't1', visibleThreadIds: ['t1'] }
        ];
        expect(
            inferPartyRegroupFromMessages(
                ['We wait at the fork for each other to regroup'],
                layout
            )
        ).toBe(true);
    });

    it('does NOT regroup on "I wait for X" (common RPG phrase, not a reunion)', () => {
        const layout = unified([0, 1]);
        layout.groups = [
            { id: 'a', memberSlots: [0], threadId: 't0', visibleThreadIds: ['t0'] },
            { id: 'b', memberSlots: [1], threadId: 't1', visibleThreadIds: ['t1'] }
        ];
        expect(
            inferPartyRegroupFromMessages(['I wait for Withers to come back'], layout)
        ).toBe(false);
    });

    it('does NOT regroup on "meet up with the merchant"', () => {
        const layout = unified([0, 1]);
        layout.groups = [
            { id: 'a', memberSlots: [0], threadId: 't0', visibleThreadIds: ['t0'] },
            { id: 'b', memberSlots: [1], threadId: 't1', visibleThreadIds: ['t1'] }
        ];
        expect(
            inferPartyRegroupFromMessages(
                ['Barry goes to meet up with the merchant at the market'],
                layout
            )
        ).toBe(false);
    });

    it('does NOT regroup when one PC returns to town after splitting', () => {
        const layout = unified([0, 1]);
        layout.groups = [
            { id: 'a', memberSlots: [0], threadId: 't0', visibleThreadIds: ['t0'] },
            { id: 'b', memberSlots: [1], threadId: 't1', visibleThreadIds: ['t1'] }
        ];
        expect(
            inferPartyRegroupFromMessages(
                [
                    'Blibi goes back to town.',
                    'As Blibi returns to the surface village, she sees the market square.'
                ],
                layout
            )
        ).toBe(false);
    });

    it('does regroup on "meet back at camp"', () => {
        const layout = unified([0, 1]);
        layout.groups = [
            { id: 'a', memberSlots: [0], threadId: 't0', visibleThreadIds: ['t0'] },
            { id: 'b', memberSlots: [1], threadId: 't1', visibleThreadIds: ['t1'] }
        ];
        expect(
            inferPartyRegroupFromMessages(
                ['We meet back at camp and wait for the others'],
                layout
            )
        ).toBe(true);
    });
});
