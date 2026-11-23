import { describe, expect, it } from 'vitest';
import {
    formatRate,
    formatResourceStock,
    formatSignedRate,
    resourceBarMetrics
} from '#lib/game/ui/economyDisplay.js';
import type { EconomyState } from '#lib/game/entities/gameTypes.js';

function economy(partial: Partial<EconomyState>): EconomyState {
    return {
        mass: 0,
        energy: 0,
        massStorage: 1000,
        energyStorage: 1000,
        massIncome: 0,
        energyIncome: 0,
        massDrain: 0,
        energyDrain: 0,
        stallFactor: 1,
        ...partial
    };
}

describe('economyDisplay', () => {
    it('formats stock and rates', () => {
        expect(formatResourceStock(500)).toBe('500');
        expect(formatResourceStock(1500)).toBe('1.5k');
        expect(formatSignedRate(12.34)).toBe('+12.3');
        expect(formatSignedRate(-2)).toBe('-2');
        expect(formatRate(12.5)).toBe('12.5');
        expect(formatRate(12)).toBe('12');
    });

    it('computes resource bar metrics', () => {
        const metrics = resourceBarMetrics(
            economy({
                mass: 500,
                energy: 2000,
                massStorage: 1000,
                energyStorage: 1000,
                massIncome: 20,
                massDrain: 5,
                energyIncome: 10,
                energyDrain: 30,
                stallFactor: 0.5
            })
        );
        expect(metrics.massRatio).toBe(0.5);
        expect(metrics.energyRatio).toBe(1);
        expect(metrics.massNet).toBe(17.5);
        expect(metrics.energyNet).toBe(-5);
        expect(metrics.stalled).toBe(true);
        expect(metrics.massEmpty).toBe(false);
        expect(metrics.energyEmpty).toBe(false);
        expect(metrics.massFull).toBe(false);
        expect(metrics.energyFull).toBe(true);
        expect(metrics.stallResource).toBe('energy');
    });

    it('treats full stallFactor as not stalled', () => {
        expect(resourceBarMetrics(economy({ stallFactor: 1 })).stalled).toBe(false);
        expect(resourceBarMetrics(economy({ stallFactor: 1 })).stallResource).toBeNull();
        expect(resourceBarMetrics(economy({ stallFactor: 0.999 })).stalled).toBe(false);
        expect(resourceBarMetrics(economy({ stallFactor: 0.998 })).stalled).toBe(true);
    });

    it('flags empty and full stockpiles', () => {
        const empty = resourceBarMetrics(economy({ mass: 0.5, energy: 0 }));
        expect(empty.massEmpty).toBe(true);
        expect(empty.energyEmpty).toBe(true);
        expect(empty.massFull).toBe(false);
        expect(empty.energyFull).toBe(false);

        const full = resourceBarMetrics(
            economy({ mass: 1000, energy: 999.6, massStorage: 1000, energyStorage: 1000 })
        );
        expect(full.massFull).toBe(true);
        expect(full.energyFull).toBe(true);
        expect(full.massEmpty).toBe(false);
    });

    it('picks mass as stall bottleneck when mass pressure is lower', () => {
        const metrics = resourceBarMetrics(
            economy({
                mass: 0,
                energy: 500,
                massIncome: 2,
                energyIncome: 20,
                massDrain: 10,
                energyDrain: 5,
                stallFactor: 0.2
            })
        );
        expect(metrics.stalled).toBe(true);
        expect(metrics.stallResource).toBe('mass');
    });

    it('picks energy as stall bottleneck when energy pressure is lower', () => {
        const metrics = resourceBarMetrics(
            economy({
                mass: 500,
                energy: 0,
                massIncome: 20,
                energyIncome: 2,
                massDrain: 5,
                energyDrain: 10,
                stallFactor: 0.2
            })
        );
        expect(metrics.stalled).toBe(true);
        expect(metrics.stallResource).toBe('energy');
    });
});
