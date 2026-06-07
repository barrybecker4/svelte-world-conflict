import { describe, expect, it } from 'vitest';
import type { CharacterSheet } from '../types';
import { resolveRolls } from './resolveRolls';

function stubSheet(overrides: Partial<CharacterSheet> = {}): CharacterSheet {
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
        notes: '',
        ...overrides
    };
}

describe('resolveRolls', () => {
    const sheets = { '0': stubSheet() };
    let roll = 0;
    const rng = () => {
        roll++;
        return roll === 1 ? 0.65 : roll === 2 ? 0.1 : 0.4;
    };

    it('resolves attack hit and miss vs AC', () => {
        const results = resolveRolls(
            {
                rolls: [
                    {
                        id: 'r1',
                        label: 'Briana attack',
                        kind: 'attack',
                        sheetId: '0',
                        vsAc: 10
                    }
                ]
            },
            { sheets, rng: () => 0.65 }
        );
        expect(results[0]?.natural).toBe(14);
        expect(results[0]?.hit).toBe(true);
    });

    it('skips damage when attack missed', () => {
        const results = resolveRolls(
            {
                rolls: [
                    {
                        id: 'r1',
                        label: 'Briana attack',
                        kind: 'attack',
                        sheetId: '0',
                        vsAc: 30
                    },
                    {
                        id: 'r2',
                        label: 'Briana damage',
                        kind: 'damage',
                        expression: '1d8+3',
                        onlyIfRollId: 'r1'
                    }
                ]
            },
            { sheets, rng: () => 0 }
        );
        expect(results[0]?.hit).toBe(false);
        expect(results[1]?.skipped).toBe(true);
    });

    it('rolls damage on hit', () => {
        const results = resolveRolls(
            {
                rolls: [
                    {
                        id: 'r1',
                        label: 'Briana attack',
                        kind: 'attack',
                        sheetId: '0',
                        vsAc: 5
                    },
                    {
                        id: 'r2',
                        label: 'Briana damage',
                        kind: 'damage',
                        expression: '1d8',
                        onlyIfRollId: 'r1'
                    }
                ]
            },
            { sheets, rng }
        );
        expect(results[0]?.hit).toBe(true);
        expect(results[1]?.skipped).toBeUndefined();
        expect(results[1]?.total).toBeGreaterThan(0);
    });

    it('resolves save vs DC', () => {
        const results = resolveRolls(
            {
                rolls: [
                    {
                        id: 'r1',
                        label: 'DEX save',
                        kind: 'save',
                        sheetId: '0',
                        ability: 'DEX',
                        dc: 5
                    }
                ]
            },
            { sheets, rng: () => 0.5 }
        );
        expect(results[0]?.success).toBe(true);
    });

    it('ignores explicit zero modifier when a PC sheet is linked', () => {
        const results = resolveRolls(
            {
                rolls: [
                    {
                        id: 'r1',
                        label: 'Briana attack',
                        kind: 'attack',
                        sheetId: '0',
                        modifier: 0,
                        vsAc: 30
                    }
                ]
            },
            { sheets, rng: () => 0.65 }
        );
        expect(results[0]?.modifier).toBe(5);
        expect(results[0]?.total).toBe(19);
    });
});
