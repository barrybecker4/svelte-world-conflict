import { describe, expect, it } from 'vitest';
import {
    applyGenderModifiers,
    assignAbilities,
    classAbilityPriority,
    roll4d6DropLowest,
    rollAbilitiesForClass,
    rollDie
} from './abilityGeneration';

function rngFromDieValues(...values: number[]): () => number {
    let i = 0;
    return () => {
        const face = values[i] ?? values[values.length - 1]!;
        i++;
        return (face - 1) / 6;
    };
}

describe('roll4d6DropLowest', () => {
    it('sums the three highest dice', () => {
        expect(roll4d6DropLowest(rngFromDieValues(6, 5, 4, 1))).toBe(15);
        expect(roll4d6DropLowest(rngFromDieValues(1, 1, 1, 1))).toBe(3);
        expect(roll4d6DropLowest(rngFromDieValues(6, 6, 6, 6))).toBe(18);
    });
});

describe('assignAbilities', () => {
    it('places highest rolls on class priorities', () => {
        const scores = [18, 15, 14, 12, 10, 8];
        const fighter = assignAbilities(scores, classAbilityPriority('Fighter'));
        expect(fighter.STR).toBe(18);
        expect(fighter.CON).toBe(15);
        expect(fighter.CHA).toBe(8);

        const wizard = assignAbilities(scores, classAbilityPriority('Wizard'));
        expect(wizard.INT).toBe(18);
        expect(wizard.CON).toBe(15);
        expect(wizard.STR).toBe(8);
    });
});

describe('rollAbilitiesForClass', () => {
    it('produces scores in the 4d6-drop-lowest range', () => {
        const abilities = rollAbilitiesForClass('Fighter');
        for (const score of Object.values(abilities)) {
            expect(score).toBeGreaterThanOrEqual(3);
            expect(score).toBeLessThanOrEqual(18);
        }
    });

    it('uses deterministic rolls when rng is fixed', () => {
        const abilities = rollAbilitiesForClass('Fighter', rngFromDieValues(...Array(24).fill(6)));
        expect(abilities.STR).toBe(18);
        expect(abilities.CHA).toBe(18);
    });
});

describe('applyGenderModifiers', () => {
    it('leaves male abilities unchanged', () => {
        const base = { STR: 16, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 8 };
        expect(applyGenderModifiers(base, 'Male').abilities).toEqual(base);
    });

    it('applies -1 STR and random +1 to DEX or CON for females', () => {
        const base = { STR: 16, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 8 };
        const dexBonus = applyGenderModifiers(base, 'Female', () => 0);
        expect(dexBonus.abilities.STR).toBe(15);
        expect(dexBonus.abilities.DEX).toBe(15);
        expect(dexBonus.abilities.CON).toBe(13);
        expect(dexBonus.genderBonusStat).toBe('DEX');

        const conBonus = applyGenderModifiers(base, 'Female', () => 0.9);
        expect(conBonus.abilities.STR).toBe(15);
        expect(conBonus.abilities.DEX).toBe(14);
        expect(conBonus.abilities.CON).toBe(14);
        expect(conBonus.genderBonusStat).toBe('CON');
    });
});

describe('rollDie', () => {
    it('returns values between 1 and sides inclusive', () => {
        expect(rollDie(6, () => 0)).toBe(1);
        expect(rollDie(6, () => 0.999)).toBe(6);
    });
});
