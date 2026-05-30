import { describe, it, expect } from 'vitest';
import { stripInventedDiceBlocks } from './stripInventedDiceBlocks';

describe('stripInventedDiceBlocks', () => {
    it('removes invented roll lines from narration', () => {
        const input = `Bar braces herself.

Rolling for damage:

Bar's attack roll: 17 (+4 for Strength modifier)
Damage dealt: 1d8 + 2 = 6 points of damage

Both zombies crumple to the ground.`;
        const out = stripInventedDiceBlocks(input);
        expect(out).toContain('Bar braces herself');
        expect(out).toContain('Both zombies crumple');
        expect(out).not.toMatch(/attack roll/i);
        expect(out).not.toMatch(/Rolling for damage/i);
    });
});
