import { describe, it, expect } from 'vitest';
import type { CharacterSheet } from '../types';
import {
    inferSheetMechanicsFromNarrative,
    repairMissingSheetDeltas
} from './sheetBookkeeping';

function barSheet(): CharacterSheet {
    return {
        id: 'bar',
        ownerSlot: 0,
        name: 'Bar',
        class: 'Fighter',
        race: 'Human',
        gender: 'Male',
        level: 1,
        hp: { current: 11, max: 11 },
        ac: 18,
        abilities: { STR: 14, DEX: 11, CON: 13, INT: 11, WIS: 11, CHA: 10 },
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
        silver: 10,
        notes: ''
    };
}

describe('inferSheetMechanicsFromNarrative', () => {
    it('parses OOC level-up confirmation and HP max change', () => {
        const narrative = `Confirmed. Bar's level has been updated to level 2.
Maximum hit point value increased by 8 (from 12 to 20).`;
        const inferred = inferSheetMechanicsFromNarrative(narrative, barSheet());
        expect(inferred.level).toBe(2);
        expect(inferred.hpMax).toBe(20);
        expect(inferred.xp).toBe(300);
    });

    it('parses xpAdd awards', () => {
        const inferred = inferSheetMechanicsFromNarrative(
            'Each hero earns 50 experience for clearing the grove.',
            barSheet()
        );
        expect(inferred.xpAdd).toBe(50);
    });
});

describe('repairMissingSheetDeltas', () => {
    it('adds level and HP deltas on OOC sheet sync when bookkeeping omitted them', () => {
        const sheets = { '0': barSheet() };
        const narrative = `Confirmed. Bar's level has been updated to level 2.
Hit Points: Maximum hit point value increased by 8 (from 12 to 20).`;
        const repaired = repairMissingSheetDeltas(
            { deltas: [], events: [] },
            narrative,
            sheets,
            {
                oocOnlyBeat: true,
                playerTurns: '[Bar / ooc] Update the sheet accordingly',
                playerMessages: [
                    { id: '1', t: 1, authorSlot: 0, kind: 'ooc', text: 'Update the sheet accordingly' }
                ]
            }
        );
        expect(repaired.deltas).toHaveLength(1);
        expect(repaired.deltas[0]?.sheetId).toBe('0');
        expect(repaired.deltas[0]?.level).toBe(2);
        expect(repaired.deltas[0]?.hp?.max).toBe(20);
        expect(repaired.deltas[0]?.hp?.current).toBe(20);
        expect(repaired.deltas[0]?.xp).toBe(300);
    });

    it('does not duplicate when bookkeeping already has level delta', () => {
        const repaired = repairMissingSheetDeltas(
            { deltas: [{ sheetId: '0', level: 2 }], events: [] },
            "Bar's level has been updated to level 2.",
            { '0': barSheet() },
            {
                oocOnlyBeat: true,
                playerTurns: '[Bar / ooc] Update the sheet accordingly',
                playerMessages: [
                    { id: '1', t: 1, authorSlot: 0, kind: 'ooc', text: 'Update the sheet accordingly' }
                ]
            }
        );
        expect(repaired.deltas).toHaveLength(1);
        expect(repaired.deltas[0]?.hp).toBeUndefined();
    });
});
