import { describe, expect, it } from 'vitest';
import {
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

    it('throws when score count does not match priority length', () => {
        expect(() => assignAbilities([18, 15, 14], classAbilityPriority('Fighter'))).toThrow(
            /expected 6 scores, got 3/
        );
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

describe('rollDie', () => {
    it('returns values between 1 and sides inclusive', () => {
        expect(rollDie(6, () => 0)).toBe(1);
        expect(rollDie(6, () => 0.999)).toBe(6);
    });
});
