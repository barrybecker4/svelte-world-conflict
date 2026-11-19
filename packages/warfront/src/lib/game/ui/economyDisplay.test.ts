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
    });

    it('treats full stallFactor as not stalled', () => {
        expect(resourceBarMetrics(economy({ stallFactor: 1 })).stalled).toBe(false);
        expect(resourceBarMetrics(economy({ stallFactor: 0.999 })).stalled).toBe(false);
        expect(resourceBarMetrics(economy({ stallFactor: 0.998 })).stalled).toBe(true);
    });
});
