import { describe, it, expect } from 'vitest';
import {
    FIGHTING_STYLES,
    pickFightingStyle,
    startingInventory,
    startingLanguages,
    startingFeatures,
    startingSpells,
    startingSpellSlots
} from './characterLoadouts';

describe('characterLoadouts', () => {
    it('gives Wizard specific gear and spells with 2 first-level slots', () => {
        const inv = startingInventory('Wizard');
        expect(inv.some((i) => i.id === 'spellbook')).toBe(true);
        expect(inv.some((i) => i.name === 'Adventuring gear')).toBe(false);

        const spells = startingSpells('Wizard');
        expect(spells.length).toBeGreaterThan(0);
        expect(spells.some((s) => s.level === 0)).toBe(true);
        expect(spells.some((s) => s.level === 1)).toBe(true);

        const slots = startingSpellSlots('Wizard', 1);
        expect(slots.byLevel['1']).toEqual({ max: 2, used: 0 });
    });

    it('gives Fighter gear but no spells or slots', () => {
        const inv = startingInventory('Fighter');
        expect(inv.some((i) => i.id === 'longsword')).toBe(true);
        expect(startingSpells('Fighter')).toEqual([]);
        expect(startingSpellSlots('Fighter', 1).byLevel).toEqual({});
    });

    it('adds racial languages and features', () => {
        expect(startingLanguages('Elf')).toContain('Common');
        expect(startingLanguages('Elf')).toContain('Elvish');
        expect(startingFeatures('Wizard', 'Elf').some((f) => f === 'Darkvision')).toBe(true);
    });

    it('gives Warlock one pact slot', () => {
        expect(startingSpellSlots('Warlock', 1).byLevel['1']).toEqual({ max: 1, used: 0 });
    });

    it('assigns a random fighting style to fighters at creation', () => {
        expect(pickFightingStyle(() => 0)).toBe('Archery');
        expect(pickFightingStyle(() => 0.99)).toBe('Two-Weapon Fighting');

        const feats = startingFeatures('Fighter', 'Human', () => 0);
        expect(feats).toContain('Fighting Style: Archery');
        expect(feats).not.toContain('Fighting Style');
        expect(feats.some((f) => FIGHTING_STYLES.some((s) => f === `Fighting Style: ${s}`))).toBe(true);
    });

    it('resolves all choice-based starter features', () => {
        const rng = () => 0;
        expect(startingFeatures('Ranger', 'Human', rng)).toEqual(
            expect.arrayContaining(['Favored Enemy: Aberrations', 'Natural Explorer: Arctic'])
        );
        expect(startingFeatures('Rogue', 'Human', rng).some((f) => f.startsWith('Expertise:'))).toBe(
            true
        );
        expect(startingFeatures('Fighter', 'Dragonborn', rng)).toEqual(
            expect.arrayContaining(['Draconic Ancestry: Black', 'Fighting Style: Archery'])
        );
    });
});
