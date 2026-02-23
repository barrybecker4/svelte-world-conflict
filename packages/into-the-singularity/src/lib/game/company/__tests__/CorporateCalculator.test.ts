import { describe, it, expect } from 'vitest';
import type { MacroState } from '$lib/game/types';
import type { Company } from '$lib/game/types';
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
        achievedMilestones: [],
        ...overrides
    } as MacroState;
}

function makeCompanyForHeadcount(overrides: {
    humanEmployees?: number;
    aiEmployees?: { assistants: number; workers: number; managers: number; executives: number };
    techState?: { unlockedMilestones: string[]; unlockedPatents?: string[]; licensedMilestones?: Map<string, string[]> };
}): Company {
    const base = {
        humanEmployees: 0,
        aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
        industry: 'ai_ml' as Industry,
        techState: {
            cumulativeRDSpend: 0,
            rdEfficiency: 1,
            milestoneProgress: new Map(),
            unlockedMilestones: [] as string[],
            firstMoverBonuses: new Map(),
            rdFocus: null,
            unlockedPatents: [] as string[],
            patentProgress: new Map()
        }
    };
    const t = overrides.techState;
    return {
        ...base,
        ...overrides,
        techState: {
            ...base.techState,
            unlockedMilestones: t?.unlockedMilestones ?? base.techState.unlockedMilestones,
            unlockedPatents: t?.unlockedPatents ?? base.techState.unlockedPatents,
            licensedMilestones: t?.licensedMilestones
        }
    } as Company;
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

describe('CorporateCalculator.calculateEffectiveRevenueHeadcount', () => {
    it('equals human count when no AI', () => {
        const company = makeCompanyForHeadcount({ humanEmployees: 40 });
        const macro = makeMacro({ yearsElapsed: 0 });
        expect(CorporateCalculator.calculateEffectiveRevenueHeadcount(company, macro)).toBe(40);
    });

    it('human + AI equivalent when productivity is 1', () => {
        const company = makeCompanyForHeadcount({
            humanEmployees: 10,
            aiEmployees: { assistants: 0, workers: 20, managers: 0, executives: 0 }
        });
        const macro = makeMacro({ yearsElapsed: 0 });
        const total = CorporateCalculator.calculateTotalHeadcount(company);
        const effective = CorporateCalculator.calculateEffectiveRevenueHeadcount(company, macro);
        expect(total).toBe(30);
        expect(effective).toBeGreaterThanOrEqual(20);
        expect(effective).toBeLessThanOrEqual(35);
    });

    it('effective headcount is higher when AI productivity multiplier > 1 (later years)', () => {
        const humanOnly = makeCompanyForHeadcount({ humanEmployees: 50 });
        const aiHeavy = makeCompanyForHeadcount({
            humanEmployees: 10,
            aiEmployees: { assistants: 0, workers: 40, managers: 0, executives: 0 }
        });
        const earlyMacro = makeMacro({ yearsElapsed: 0 });
        const lateMacro = makeMacro({ yearsElapsed: 16 });
        const humanEarly = CorporateCalculator.calculateEffectiveRevenueHeadcount(humanOnly, earlyMacro);
        const humanLate = CorporateCalculator.calculateEffectiveRevenueHeadcount(humanOnly, lateMacro);
        const aiEarly = CorporateCalculator.calculateEffectiveRevenueHeadcount(aiHeavy, earlyMacro);
        const aiLate = CorporateCalculator.calculateEffectiveRevenueHeadcount(aiHeavy, lateMacro);
        expect(humanEarly).toBe(50);
        expect(humanLate).toBe(50);
        expect(aiLate).toBeGreaterThan(aiEarly);
        expect(aiLate).toBeGreaterThan(50);
    });
});
