import { describe, expect, it } from 'vitest';
import type { CharacterSheet } from '../types';
import { deriveOnDemandRolls, shouldPlanRollsForBatch } from './deriveOnDemandRolls';

function stubSheet(name: string, slot = 0): CharacterSheet {
    return {
        id: `sheet-${slot}`,
        ownerSlot: slot,
        name,
        class: 'Fighter',
        race: 'Human',
        gender: 'Male',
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

describe('deriveOnDemandRolls', () => {
    it('returns no rolls for OOC', () => {
        const plan = deriveOnDemandRolls(
            [{ id: '1', t: 1, authorSlot: 0, kind: 'ooc', text: 'Can I level up?' }],
            { '0': stubSheet('Druidica') }
        );
        expect(plan.rolls).toHaveLength(0);
    });

    it('returns no rolls for speech without attack', () => {
        const plan = deriveOnDemandRolls(
            [{ id: '1', t: 1, authorSlot: 0, kind: 'speech', text: 'Hello guard.' }],
            { '0': stubSheet('Druidica') }
        );
        expect(plan.rolls).toHaveLength(0);
    });

    it('returns attack and damage only for action attacks', () => {
        const plan = deriveOnDemandRolls(
            [
                {
                    id: '1',
                    t: 1,
                    authorSlot: 0,
                    kind: 'action',
                    text: 'I swing my mace at the goblin'
                }
            ],
            { '0': stubSheet('Druidica') }
        );
        expect(plan.rolls).toHaveLength(2);
        expect(plan.rolls[0]?.kind).toBe('attack');
        expect(plan.rolls[1]?.kind).toBe('damage');
        expect(plan.rolls[1]?.onlyIfRollId).toBe(plan.rolls[0]?.id);
    });
});

describe('shouldPlanRollsForBatch', () => {
    it('is false for OOC-only', () => {
        expect(
            shouldPlanRollsForBatch([
                { id: '1', t: 1, authorSlot: 0, kind: 'ooc', text: 'level up?' }
            ])
        ).toBe(false);
    });

    it('is true when an action attacks', () => {
        expect(
            shouldPlanRollsForBatch([
                { id: '1', t: 1, authorSlot: 0, kind: 'action', text: 'I attack the goblin' }
            ])
        ).toBe(true);
    });
});
