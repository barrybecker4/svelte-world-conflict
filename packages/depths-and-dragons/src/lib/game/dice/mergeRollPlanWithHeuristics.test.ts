import { describe, expect, it } from 'vitest';
import type { CharacterSheet } from '../types';
import { mergeRollPlanWithHeuristics } from './mergeRollPlanWithHeuristics';

function stubSheet(): CharacterSheet {
    return {
        id: 'sheet-0',
        ownerSlot: 0,
        name: 'Briana',
        class: 'Fighter',
        race: 'Human',
        gender: 'Female',
        level: 1,
        hp: { current: 10, max: 10 },
        ac: 16,
        abilities: { STR: 16, DEX: 10, CON: 14, INT: 8, WIS: 12, CHA: 10 },
        savingThrows: [],
        skills: [],
        inventory: [],
        spells: [],
        spellSlots: { byLevel: {} },
        languages: ['Common'],
        features: [],
        conditions: [],
        xp: 0,
        gold: 10,
        notes: ''
    };
}

describe('mergeRollPlanWithHeuristics', () => {
    it('adds attack roll when action message attacks but plan omitted it', () => {
        const merged = mergeRollPlanWithHeuristics(
            { rolls: [] },
            [
                {
                    id: 'm1',
                    t: 1,
                    authorSlot: 0,
                    kind: 'action',
                    text: 'I swing my warhammer at the goblin'
                }
            ],
            { '0': stubSheet() }
        );
        expect(merged.rolls).toHaveLength(1);
        expect(merged.rolls[0]?.kind).toBe('attack');
        expect(merged.rolls[0]?.sheetId).toBe('0');
    });

    it('does not duplicate existing attack for sheet', () => {
        const merged = mergeRollPlanWithHeuristics(
            {
                rolls: [
                    {
                        id: 'r1',
                        label: 'Briana attack',
                        kind: 'attack',
                        sheetId: '0',
                        vsAc: 13
                    }
                ]
            },
            [
                {
                    id: 'm1',
                    t: 1,
                    authorSlot: 0,
                    kind: 'action',
                    text: 'I attack the goblin'
                }
            ],
            { '0': stubSheet() }
        );
        expect(merged.rolls).toHaveLength(1);
    });
});
