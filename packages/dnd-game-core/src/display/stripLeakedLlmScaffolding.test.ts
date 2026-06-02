import { describe, expect, it } from 'vitest';
import { stripLeakedLlmScaffolding } from './stripLeakedLlmScaffolding';

describe('stripLeakedLlmScaffolding', () => {
    it('strips angle-bracket player turns and leaked [DM / system] prefix', () => {
        const text = `With that, the three of them settle in for the night, their minds racing with anticipation and excitement for the challenges ahead. <Fifi (Half-Orc Rogue, slot 1) / action> check the perimeter of the campsite, making sure they haven't been ambushed.
[DM / system] Fifi gets up from her seat, her movements fluid and stealthy. She begins to circle the campsite.`;

        expect(stripLeakedLlmScaffolding(text)).toBe(
            `With that, the three of them settle in for the night, their minds racing with anticipation and excitement for the challenges ahead.
Fifi gets up from her seat, her movements fluid and stealthy. She begins to circle the campsite.`
        );
    });

    it('strips inline square-bracket turn echoes', () => {
        const text =
            'Oil spreads across the gears. [Druidica (Elf Druid, slot 1) / action] pour oil on the machine';
        expect(stripLeakedLlmScaffolding(text)).toBe('Oil spreads across the gears.');
    });

    it('leaves normal narration unchanged', () => {
        const text = 'Torches gutter in the east passage as the party advances.';
        expect(stripLeakedLlmScaffolding(text)).toBe(text);
    });
});
