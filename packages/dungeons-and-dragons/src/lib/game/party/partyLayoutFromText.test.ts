import { describe, it, expect } from 'vitest';
import type { CharacterSheet } from '../types';
import { inferPartyRegroupFromMessages, inferPartySplitFromMessages } from './partyLayoutFromText';
import { createUnifiedPartyLayout as unified } from './partyLayout';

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

describe('inferPartySplitFromMessages', () => {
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
});
