import { describe, it, expect } from 'vitest';
import type { MacroState } from '$lib/game/types';
import type { Industry } from '$lib/game/types/core';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { INDUSTRIES } from '$lib/game/constants';

function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        gdpGrowthRate: 0.02,
        yearsElapsed: 0,
        industryTAMModifiers: undefined,
        monetaryStandard: 'fiat',
        cumulativeInflation: 0,
        bitcoinAdoption: 0,
        ...overrides
    } as MacroState;
}

describe('CorporateCalculator.calculateCurrentTAM', () => {
    it('increases TAM with cumulative inflation under fiat', () => {
        const base = makeMacro({ monetaryStandard: 'fiat', cumulativeInflation: 0 });
        const inflated = makeMacro({ monetaryStandard: 'fiat', cumulativeInflation: 0.2 });
        const industry: Industry = 'ai_ml';
        const tamZero = CorporateCalculator.calculateCurrentTAM(industry, base);
        const tamInflated = CorporateCalculator.calculateCurrentTAM(industry, inflated);
        expect(tamInflated).toBeGreaterThan(tamZero);
        expect(tamInflated).toBeCloseTo(tamZero * 1.2, 10);
    });

    it('increases TAM with cumulative inflation under transitional', () => {
        const base = makeMacro({ monetaryStandard: 'transitional', cumulativeInflation: 0 });
        const inflated = makeMacro({ monetaryStandard: 'transitional', cumulativeInflation: 0.1 });
        const industry: Industry = 'energy';
        const tamZero = CorporateCalculator.calculateCurrentTAM(industry, base);
        const tamInflated = CorporateCalculator.calculateCurrentTAM(industry, inflated);
        expect(tamInflated).toBeCloseTo(tamZero * 1.1, 10);
    });

    it('does not apply inflation under bitcoin standard', () => {
        const fiat = makeMacro({ monetaryStandard: 'fiat', cumulativeInflation: 0.5 });
        const btc = makeMacro({ monetaryStandard: 'bitcoin', cumulativeInflation: 0.5 });
        const industry: Industry = 'consumer_tech';
        const tamFiat = CorporateCalculator.calculateCurrentTAM(industry, fiat);
        const tamBtc = CorporateCalculator.calculateCurrentTAM(industry, btc);
        expect(tamBtc).toBeLessThan(tamFiat);
        const base = makeMacro({ monetaryStandard: 'bitcoin', cumulativeInflation: 0 });
        const tamBtcZero = CorporateCalculator.calculateCurrentTAM(industry, base);
        expect(tamBtc).toBeCloseTo(tamBtcZero, 10);
    });

    it('reduces finance TAM to 10% at full bitcoin adoption', () => {
        const noAdoption = makeMacro({ bitcoinAdoption: 0, monetaryStandard: 'fiat' });
        const fullAdoption = makeMacro({ bitcoinAdoption: 100, monetaryStandard: 'bitcoin' });
        const tamAtZero = CorporateCalculator.calculateCurrentTAM('finance', noAdoption);
        const tamAtFull = CorporateCalculator.calculateCurrentTAM('finance', fullAdoption);
        expect(tamAtFull / tamAtZero).toBeCloseTo(0.1, 5);
    });

    it('finance TAM scales smoothly with bitcoin adoption', () => {
        const base = INDUSTRIES.finance.baseTAM;
        const at0 = CorporateCalculator.calculateCurrentTAM('finance', makeMacro({ bitcoinAdoption: 0 }));
        const at50 = CorporateCalculator.calculateCurrentTAM('finance', makeMacro({ bitcoinAdoption: 50 }));
        const at100 = CorporateCalculator.calculateCurrentTAM('finance', makeMacro({ bitcoinAdoption: 100 }));
        expect(at50).toBeCloseTo(base * 0.55, -9);
        expect(at100).toBeCloseTo(base * 0.1, -9);
        expect(at50).toBeLessThan(at0);
        expect(at100).toBeLessThan(at50);
    });

    it('non-finance industry TAM is unchanged by bitcoin adoption', () => {
        const industry: Industry = 'defense';
        const lowAdoption = makeMacro({ bitcoinAdoption: 0 });
        const highAdoption = makeMacro({ bitcoinAdoption: 100 });
        const tamLow = CorporateCalculator.calculateCurrentTAM(industry, lowAdoption);
        const tamHigh = CorporateCalculator.calculateCurrentTAM(industry, highAdoption);
        expect(tamHigh).toBe(tamLow);
    });
});
