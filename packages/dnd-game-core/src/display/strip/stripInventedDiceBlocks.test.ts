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

    it('removes bullet-list mechanical dice blocks from narration', () => {
        const input = `Bari charges forward.

* d20: 16
* Attack bonus: +5
* Total attack: 21
* Damage roll: d8: 5
* Total damage: 5 piercing damage

The creature staggers backward.`;
        const out = stripInventedDiceBlocks(input);
        expect(out).toContain('Bari charges forward');
        expect(out).toContain('The creature staggers backward');
        expect(out).not.toMatch(/d20:/i);
        expect(out).not.toMatch(/Attack bonus/i);
        expect(out).not.toMatch(/Total damage/i);
    });
});
