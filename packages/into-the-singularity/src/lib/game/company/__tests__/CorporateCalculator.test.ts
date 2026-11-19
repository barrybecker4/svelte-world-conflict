import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Industry } from '#lib/game/types/core.js';
import { CorporateCalculator } from '#lib/game/company/CorporateCalculator.js';
import { INDUSTRIES, INDUSTRY_IDS, BTC_AVAILABLE_SUPPLY } from '#lib/game/constants/index.js';
import { makeCompany, makeMacro, makeTechState } from '#lib/game/company/testUtils/factories.js';

afterEach(() => {
    vi.useRealTimers();
});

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

    it('on bitcoin standard reduces finance TAM by adoption curve and post-standard haircut (4% of fiat baseline at full adoption)', () => {
        const noAdoption = makeMacro({ bitcoinAdoption: 0, monetaryStandard: 'fiat' });
        const fullAdoption = makeMacro({ bitcoinAdoption: 100, monetaryStandard: 'bitcoin' });
        const tamAtZero = CorporateCalculator.calculateCurrentTAM('finance', noAdoption);
        const tamAtFull = CorporateCalculator.calculateCurrentTAM('finance', fullAdoption);
        expect(tamAtFull / tamAtZero).toBeCloseTo(0.1 * 0.04, 5);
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

    function sumBitcoinIndustryTAM(macro: Parameters<typeof CorporateCalculator.calculateCurrentTAM>[1]): number {
        return INDUSTRY_IDS.reduce((s, id) => s + CorporateCalculator.calculateCurrentTAM(id, macro), 0);
    }

    it('under bitcoin standard scales industry TAMs so sum does not exceed min(supply, globalGdpBtc)', () => {
        const globalGdpBtc = 2_000_000;
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            globalGdpBtc,
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
            industryTAMModifiers: { ai_ml: 500 }
        });
        const cap = Math.min(macro.btcCirculatingSupply!, globalGdpBtc);
        const sum = sumBitcoinIndustryTAM(macro);
        expect(sum).toBeCloseTo(cap, 5);
    });

    it('under bitcoin standard uses circulating supply when it is below globalGdpBtc', () => {
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            globalGdpBtc: 5_000_000,
            btcCirculatingSupply: 1_000_000,
            industryTAMModifiers: { energy: 50 }
        });
        const cap = Math.min(1_000_000, 5_000_000);
        expect(sumBitcoinIndustryTAM(macro)).toBeCloseTo(cap, 5);
    });

    it('under bitcoin standard leaves TAMs unscaled when aggregate raw sum is below cap', () => {
        const globalGdpBtc = 100_000;
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            globalGdpBtc,
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY
        });
        expect(sumBitcoinIndustryTAM(macro)).toBeLessThan(Math.min(BTC_AVAILABLE_SUPPLY, globalGdpBtc));
        const energyShare = INDUSTRIES.energy.baseTAM / INDUSTRY_IDS.reduce((s, id) => s + INDUSTRIES[id].baseTAM, 0);
        expect(CorporateCalculator.calculateCurrentTAM('energy', macro)).toBeCloseTo(energyShare * globalGdpBtc, 5);
    });

    it('under bitcoin standard scales down all industries proportionally when raw sum exceeds cap', () => {
        const globalGdpBtc = 3_000_000;
        const baseline = makeMacro({
            monetaryStandard: 'bitcoin',
            globalGdpBtc,
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY
        });
        const energyBaseline = CorporateCalculator.calculateCurrentTAM('energy', baseline);
        const scaledMacro = makeMacro({
            monetaryStandard: 'bitcoin',
            globalGdpBtc,
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
            industryTAMModifiers: { ai_ml: 10_000 }
        });
        expect(CorporateCalculator.calculateCurrentTAM('energy', scaledMacro)).toBeLessThan(energyBaseline);
    });
});

describe('CorporateCalculator.calculateEffectiveRevenueHeadcount', () => {
    it('equals human count when no AI', () => {
        const company = makeCompany({ humanEmployees: 40 });
        const macro = makeMacro({ yearsElapsed: 0 });
        expect(CorporateCalculator.calculateEffectiveRevenueHeadcount(company, macro)).toBe(40);
    });

    it('human + AI equivalent when productivity is 1', () => {
        const company = makeCompany({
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
        const humanOnly = makeCompany({ humanEmployees: 50 });
        const aiHeavy = makeCompany({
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

describe('CorporateCalculator AI economics', () => {
    it('does not depend on wall-clock time for AI costs', () => {
        const aiEmployees = { assistants: 0, workers: 5, managers: 0, executives: 0 };
        const macro = makeMacro({ yearsElapsed: 2 });

        vi.useFakeTimers();
        vi.setSystemTime(new Date('2030-01-01'));
        const first = CorporateCalculator.calculateAICosts(aiEmployees, macro);

        vi.setSystemTime(new Date('2040-01-01'));
        const second = CorporateCalculator.calculateAICosts(aiEmployees, macro);

        expect(second).toBe(first);
    });

    it('increases AI productivity with milestones and later game years', () => {
        const company = makeCompany({
            techState: makeTechState({ unlockedMilestones: ['ai_workers_viable', 'agi'] })
        });
        const early = CorporateCalculator.calculateAIProductivityMultiplier(company, makeMacro(), 2024);
        const late = CorporateCalculator.calculateAIProductivityMultiplier(
            company,
            makeMacro({ achievedMilestones: ['agi'] }),
            2035
        );

        expect(late).toBeGreaterThan(early);
    });

    it('reduces effective AI cost when game year advances', () => {
        const company = makeCompany({
            techState: makeTechState({ unlockedMilestones: ['ai_workers_viable'] })
        });
        const macro = makeMacro();

        const early = CorporateCalculator.calculateEffectiveAICostPerHumanEquivalent(company, macro, 2024);
        const late = CorporateCalculator.calculateEffectiveAICostPerHumanEquivalent(company, macro, 2035);

        expect(late).toBeLessThan(early);
    });
});
