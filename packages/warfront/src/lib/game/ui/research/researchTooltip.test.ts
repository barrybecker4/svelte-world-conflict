import { describe, expect, it } from 'vitest';
import { researchTooltipContent } from '#lib/game/ui/research/researchTooltip.js';

describe('researchTooltipContent', () => {
    it('includes cost, description, and prereqs for upgrades', () => {
        const tip = researchTooltipContent('landHealth1');
        expect(tip.title).toBe('Land Health I');
        expect(tip.description).toContain('+10% max HP');
        expect(tip.costLine).toContain('Cost 25');
        expect(tip.prereqLine).toBeNull();
    });

    it('lists unlock stats and pros/cons for Plasma Siege Engine', () => {
        const tip = researchTooltipContent('plasmaEngine');
        expect(tip.title).toBe('Plasma Siege Engine');
        expect(tip.prereqLine).toContain('Heavy Vehicles');
        expect(tip.stats.some(s => s.includes('Plasma Siege Engine'))).toBe(true);
        expect(tip.stats.some(s => s.includes('HP 1500'))).toBe(true);
        expect(tip.pros).toContain('Longest range');
        expect(tip.cons).toContain('Lowest HP');
    });

    it('lists both units for Heavy Vehicles without experimental pros/cons', () => {
        const tip = researchTooltipContent('heavyVehicles');
        expect(tip.stats.some(s => s.includes('Heavy Tank'))).toBe(true);
        expect(tip.stats.some(s => s.includes('Rocket Truck'))).toBe(true);
        expect(tip.pros).toBeNull();
        expect(tip.cons).toBeNull();
    });
});
