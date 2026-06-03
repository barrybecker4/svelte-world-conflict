import { describe, it, expect } from 'vitest';
import { abilityModifier } from '../../dice/dnd5eModifiers';
import type { Abilities, Item } from '../types';
import {
    classHitDie,
    startingAc,
    startingMaxHp
} from './starterCombatStats';

const abilities = (scores: Partial<Abilities>): Abilities => ({
    STR: 10,
    DEX: 10,
    CON: 10,
    INT: 10,
    WIS: 10,
    CHA: 10,
    ...scores
});

describe('classHitDie', () => {
    it('maps 5e hit dice by class', () => {
        expect(classHitDie('Barbarian')).toBe(12);
        expect(classHitDie('Fighter')).toBe(10);
        expect(classHitDie('Wizard')).toBe(6);
    });
});

describe('startingMaxHp', () => {
    it('uses hit die max plus CON modifier at level 1', () => {
        const con = 14;
        expect(startingMaxHp('Fighter', abilities({ CON: con }))).toBe(
            10 + abilityModifier(con)
        );
        expect(startingMaxHp('Wizard', abilities({ CON: con }))).toBe(
            6 + abilityModifier(con)
        );
    });

    it('enforces a minimum of 1 max HP', () => {
        expect(startingMaxHp('Wizard', abilities({ CON: 1 }))).toBe(1);
    });
});

describe('startingAc', () => {
    const chainShield: Item[] = [
        { id: 'chain-mail', name: 'Chain mail', quantity: 1 },
        { id: 'shield', name: 'Shield', quantity: 1 }
    ];

    it('uses chain mail and shield for armored fighters', () => {
        expect(
            startingAc({
                charClass: 'Fighter',
                abilities: abilities({ DEX: 10, CON: 14 }),
                inventory: chainShield,
                features: ['Fighting Style: Archery', 'Second Wind']
            })
        ).toBe(18);
    });

    it('adds +1 for Defense fighting style', () => {
        expect(
            startingAc({
                charClass: 'Fighter',
                abilities: abilities({ DEX: 10 }),
                inventory: chainShield,
                features: ['Fighting Style: Defense', 'Second Wind']
            })
        ).toBe(19);
    });

    it('uses unarmored defense for barbarians', () => {
        expect(
            startingAc({
                charClass: 'Barbarian',
                abilities: abilities({ DEX: 14, CON: 16 }),
                inventory: [],
                features: ['Rage', 'Unarmored Defense']
            })
        ).toBe(10 + abilityModifier(14) + abilityModifier(16));
    });

    it('uses WIS for monk unarmored defense', () => {
        expect(
            startingAc({
                charClass: 'Monk',
                abilities: abilities({ DEX: 16, WIS: 14 }),
                inventory: [],
                features: ['Martial Arts', 'Unarmored Defense']
            })
        ).toBe(10 + abilityModifier(16) + abilityModifier(14));
    });

    it('uses scale mail and shield for clerics', () => {
        expect(
            startingAc({
                charClass: 'Cleric',
                abilities: abilities({ DEX: 10 }),
                inventory: [
                    { id: 'scale-mail', name: 'Scale mail', quantity: 1 },
                    { id: 'shield', name: 'Shield', quantity: 1 }
                ],
                features: ['Spellcasting']
            })
        ).toBe(16);
    });

    it('uses DEX only when wizard has no armor', () => {
        expect(
            startingAc({
                charClass: 'Wizard',
                abilities: abilities({ DEX: 14 }),
                inventory: [{ id: 'dagger', name: 'Dagger', quantity: 1 }],
                features: ['Spellcasting']
            })
        ).toBe(12);
    });
});
