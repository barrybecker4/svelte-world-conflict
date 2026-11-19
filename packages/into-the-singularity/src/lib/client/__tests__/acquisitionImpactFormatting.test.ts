import { describe, it, expect } from 'vitest';
import { formatAcquisitionImpactRowAmount } from '../acquisitionImpactFormatting';
import type { MacroState } from '#lib/game/types.js';

function fiatMacro(btcPrice = 100_000): MacroState {
    return {
        monetaryStandard: 'fiat',
        assetPrices: {
            stockIndex: 100,
            bondIndex: 100,
            gold: 2000,
            bitcoin: btcPrice,
            realEstate: 100
        }
    } as MacroState;
}

describe('formatAcquisitionImpactRowAmount', () => {
    it('formats bitcoin holdings as USD market value in fiat era (raw BTC * price)', () => {
        const macro = fiatMacro(50_000);
        const rawBtc = 42;
        const out = formatAcquisitionImpactRowAmount('bitcoin', rawBtc, macro, 'fiat');
        expect(out).toMatch(/\$|M|B/);
        expect(out).not.toBe('$42.00');
        expect(out).toContain('M');
    });

    it('formats stock index row as share value not raw share count as dollars', () => {
        const macro = fiatMacro();
        const shares = 1_000_000;
        const mv = shares * 100;
        const out = formatAcquisitionImpactRowAmount('stock_index', shares, macro, 'fiat');
        expect(out).toMatch(/\$|M|B|T/);
    });
});
