import { describe, expect, it } from 'vitest';
import { stripCombatStatusBlock } from './stripCombatStatus';

describe('stripCombatStatusBlock', () => {
    it('removes a combat status block with PC and enemy HP lines', () => {
        const narrative = `Suddenly, kobolds emerge from the shadows.

Combat Status:
Barry: HP 10/10
Druidica: HP 10/10
Kobold 1: HP 5/5
Kobold 2: HP 5/5
Kobold 3: HP 5/5`;
        expect(stripCombatStatusBlock(narrative)).toBe(
            'Suddenly, kobolds emerge from the shadows.'
        );
    });

    it('removes combat status with You lines and Defeated entries', () => {
        const narrative = `The spider falls.

Combat Status:
Creature: Defeated
Arachne: HP 5/10
You: HP 0/15`;
        expect(stripCombatStatusBlock(narrative)).toBe('The spider falls.');
    });

    it('leaves narrative unchanged when there is no combat status block', () => {
        const narrative = 'Goblins charge from the dark.';
        expect(stripCombatStatusBlock(narrative)).toBe(narrative);
    });

    it('keeps narration after combat status when non-stat lines follow', () => {
        const narrative = `Combat Status:
Goblin: HP 0/7

The corridor falls silent.`;
        expect(stripCombatStatusBlock(narrative)).toBe('The corridor falls silent.');
    });

    it('removes markdown-formatted combat status headers at the end', () => {
        const narrative = `The blade finds its mark.

**Combat Status:**
Druidica: 10/10 HP
Kobold: Defeated`;
        expect(stripCombatStatusBlock(narrative)).toBe('The blade finds its mark.');
    });

    it('removes a combat status header with no stat lines', () => {
        const narrative = `Torches flicker in the hall.

Combat Status:`;
        expect(stripCombatStatusBlock(narrative)).toBe('Torches flicker in the hall.');
    });

    it('removes trailing stat summary lines without a combat status header', () => {
        const narrative = `The kobold's attack misses Bari by a narrow margin.

Bari: HP 9/9
Kobold: HP 5/5`;
        expect(stripCombatStatusBlock(narrative)).toBe(
            "The kobold's attack misses Bari by a narrow margin."
        );
    });
});
