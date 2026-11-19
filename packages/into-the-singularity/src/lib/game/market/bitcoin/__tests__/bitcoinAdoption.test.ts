import { describe, it, expect, vi } from 'vitest';
import type { MacroState, GameState, Company } from '#lib/game/types.js';
import {
    updateBitcoinAdoption,
    decayBtcCirculatingSupply,
    computeAdoptionDailyK,
    computeAdoptionGrowthMultiplier,
    isMeaningfulBitcoinBuying
} from '../bitcoinAdoption';
import { createEmptyPortfolio } from '../../investments';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION } from '#lib/game/constants/gameConstants.js';
import { DEFAULT_BTC_PASSIVE_ADOPTION_DAILY_K } from '#lib/game/constants/index.js';

const DEFAULT_ASSET_PRICES = {
    stockIndex: 1000,
    bondIndex: 1000,
    gold: 1000,
    bitcoin: 100_000,
    realEstate: 1000
};

function makeCompany(overrides: Partial<Company>): Company {
    return {
        id: 'c1',
        name: 'Test',
        founderId: 'p1',
        industry: 'ai_ml',
        location: 'san_francisco',
        status: 'active',
        portfolio: createEmptyPortfolio(),
        ...overrides
    } as Company;
}

function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        bitcoinAdoption: 10,
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        companyBtcHoldings: 0,
        fiatConfidence: 60,
        activeEvents: [],
        ...overrides
    } as MacroState;
}

function makeGameState(
    macro: MacroState,
    companies: Map<string, Company>,
    configOverrides: Partial<GameState['config']> = {}
): GameState {
    const start = new Date('2020-01-01');
    return {
        currentDate: new Date(start),
        tickCount: 0,
        companies,
        macro,
        config: {
            blackSwanMultiplier: 1,
            inflationVolatilityMultiplier: 1,
            btcPassiveAdoptionDailyK: DEFAULT_BTC_PASSIVE_ADOPTION_DAILY_K,
            startDate: start,
            ...configOverrides
        } as GameState['config'],
        eventLog: [],
        policyQueue: { pending: [], voted: [] },
        proposals: new Map()
    } as unknown as GameState;
}

function tickAdoptionSimulationDay(gs: GameState): void {
    gs.tickCount = (gs.tickCount ?? 0) + 1;
}

describe('decayBtcCirculatingSupply', () => {
    it('reduces supply by decay factor', () => {
        const macro = makeMacro({ btcCirculatingSupply: BTC_AVAILABLE_SUPPLY });
        decayBtcCirculatingSupply(macro);
        expect(macro.btcCirculatingSupply).toBeLessThan(BTC_AVAILABLE_SUPPLY);
        expect(macro.btcCirculatingSupply).toBeCloseTo(BTC_AVAILABLE_SUPPLY * (1 - 0.005), -3);
    });

    it('floors supply at 10M', () => {
        const macro = makeMacro({ btcCirculatingSupply: 10_500_000 });
        for (let i = 0; i < 100; i++) {
            decayBtcCirculatingSupply(macro);
        }
        expect(macro.btcCirculatingSupply).toBeGreaterThanOrEqual(10_000_000);
    });
});

describe('updateBitcoinAdoption', () => {
    it('clamps adoption to [0, 100]', () => {
        const companies = new Map<string, Company>();
        const macroHigh = makeMacro({ bitcoinAdoption: 99.9 });
        const gameStateHigh = makeGameState(macroHigh, companies);
        for (let i = 0; i < 50; i++) {
            updateBitcoinAdoption(macroHigh, gameStateHigh);
            tickAdoptionSimulationDay(gameStateHigh);
        }
        expect(macroHigh.bitcoinAdoption).toBeLessThanOrEqual(100);

        const macroLow = makeMacro({ bitcoinAdoption: 0.1 });
        const gameStateLow = makeGameState(macroLow, companies);
        for (let i = 0; i < 20; i++) {
            updateBitcoinAdoption(macroLow, gameStateLow);
            tickAdoptionSimulationDay(gameStateLow);
        }
        expect(macroLow.bitcoinAdoption).toBeGreaterThanOrEqual(0);
    });

    it('increases adoption over many steps when utilization is high and price above baseline (S-curve)', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const company = makeCompany({
            portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings * 0.5 }
        });
        const companies = new Map([['c1', company]]);
        const baseline = 100_000;
        const macro = makeMacro({
            bitcoinAdoption: 20,
            btcCirculatingSupply: supply,
            companyBtcHoldings: maxGameHoldings * 0.5,
            fiatConfidence: 60,
            activeEvents: [],
            cumulativeInflation: 0,
            initialBitcoinPrice: baseline,
            assetPrices: { ...DEFAULT_ASSET_PRICES, bitcoin: baseline * 1.1 }
        });
        const gameState = makeGameState(macro, companies);
        const initial = macro.bitcoinAdoption;
        for (let i = 0; i < 200; i++) {
            updateBitcoinAdoption(macro, gameState);
            tickAdoptionSimulationDay(gameState);
        }
        expect(macro.bitcoinAdoption).toBeGreaterThan(initial);
        expect(macro.bitcoinAdoption).toBeLessThanOrEqual(100);
    });

    it('adoption stays in [0, 100] and approaches 100 over many days when k > 0 and price above baseline', () => {
        const spy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const companies = new Map<string, Company>();
            const baseline = 100_000;
            const macro = makeMacro({
                bitcoinAdoption: 30,
                fiatConfidence: 40,
                inflationRate: 0.25,
                monetaryStandard: 'fiat',
                cumulativeInflation: 0,
                initialBitcoinPrice: baseline,
                assetPrices: { ...DEFAULT_ASSET_PRICES, bitcoin: baseline * 1.1 }
            });
            const gameState = makeGameState(macro, companies);
            for (let i = 0; i < 400; i++) {
                updateBitcoinAdoption(macro, gameState);
                tickAdoptionSimulationDay(gameState);
            }
            expect(macro.bitcoinAdoption).toBeGreaterThanOrEqual(0);
            expect(macro.bitcoinAdoption).toBeLessThanOrEqual(100);
            expect(macro.bitcoinAdoption).toBeGreaterThan(30);
        } finally {
            spy.mockRestore();
        }
    });

    it('under Bitcoin standard sets adoption to 100 and does not change it', () => {
        const companies = new Map<string, Company>();
        const macro = makeMacro({
            bitcoinAdoption: 50,
            monetaryStandard: 'bitcoin'
        });
        const gameState = makeGameState(macro, companies);
        updateBitcoinAdoption(macro, gameState);
        expect(macro.bitcoinAdoption).toBe(100);
        updateBitcoinAdoption(macro, gameState);
        expect(macro.bitcoinAdoption).toBe(100);
    });

    it('increases adoption more when inflation > 20%, price above baseline, and meaningful utilization', () => {
        const spy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const baseline = 100_000;
            const supply = BTC_AVAILABLE_SUPPLY;
            const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const companyWithBtc = makeCompany({
                portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings * 0.5 }
            });
            const companiesWithBtc = new Map([['c1', companyWithBtc]]);
            const companiesEmpty = new Map<string, Company>();
            const baseMacro = {
                bitcoinAdoption: 15,
                btcCirculatingSupply: supply,
                companyBtcHoldings: maxGameHoldings * 0.5,
                fiatConfidence: 60,
                activeEvents: [],
                monetaryStandard: 'fiat' as const,
                cumulativeInflation: 0,
                initialBitcoinPrice: baseline,
                assetPrices: { ...DEFAULT_ASSET_PRICES, bitcoin: baseline * 1.1 }
            };
            const macroLow = makeMacro({
                ...baseMacro,
                inflationRate: 0.05,
                companyBtcHoldings: 0,
                assetPrices: { ...DEFAULT_ASSET_PRICES, bitcoin: baseline }
            });
            const macroHigh = makeMacro({ ...baseMacro, inflationRate: 0.25 });
            const gameStateLow = makeGameState(macroLow, companiesEmpty);
            const gameStateHigh = makeGameState(macroHigh, companiesWithBtc);
            for (let i = 0; i < 200; i++) {
                updateBitcoinAdoption(macroLow, gameStateLow);
                updateBitcoinAdoption(macroHigh, gameStateHigh);
                tickAdoptionSimulationDay(gameStateLow);
                tickAdoptionSimulationDay(gameStateHigh);
            }
            expect(macroHigh.bitcoinAdoption).toBeGreaterThan(macroLow.bitcoinAdoption);
        } finally {
            spy.mockRestore();
        }
    });

    it('adoption stays low when price at baseline and no utilization', () => {
        const spy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const companies = new Map<string, Company>();
            const baseline = 100_000;
            const macro = makeMacro({
                bitcoinAdoption: 20,
                btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
                companyBtcHoldings: 0,
                fiatConfidence: 60,
                activeEvents: [],
                cumulativeInflation: 0,
                initialBitcoinPrice: baseline,
                assetPrices: { ...DEFAULT_ASSET_PRICES, bitcoin: baseline }
            });
            const gameState = makeGameState(macro, companies);
            for (let i = 0; i < 400; i++) {
                updateBitcoinAdoption(macro, gameState);
                tickAdoptionSimulationDay(gameState);
            }
            expect(macro.bitcoinAdoption).toBeGreaterThanOrEqual(0);
            expect(macro.bitcoinAdoption).toBeLessThan(75);
        } finally {
            spy.mockRestore();
        }
    });

    it('adoption accelerates when price above baseline and high utilization', () => {
        const spy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const supply = BTC_AVAILABLE_SUPPLY;
            const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const company = makeCompany({
                portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings * 0.5 }
            });
            const companies = new Map([['c1', company]]);
            const baseline = 100_000;
            const macroAbove = makeMacro({
                bitcoinAdoption: 20,
                btcCirculatingSupply: supply,
                companyBtcHoldings: maxGameHoldings * 0.5,
                fiatConfidence: 60,
                activeEvents: [],
                cumulativeInflation: 0,
                initialBitcoinPrice: baseline,
                assetPrices: { ...DEFAULT_ASSET_PRICES, bitcoin: baseline * 1.1 }
            });
            const macroAt = makeMacro({
                bitcoinAdoption: 20,
                btcCirculatingSupply: supply,
                companyBtcHoldings: 0,
                fiatConfidence: 60,
                activeEvents: [],
                cumulativeInflation: 0,
                initialBitcoinPrice: baseline,
                assetPrices: { ...DEFAULT_ASSET_PRICES, bitcoin: baseline }
            });
            const gameStateAbove = makeGameState(macroAbove, companies);
            const gameStateAt = makeGameState(macroAt, new Map());
            for (let i = 0; i < 300; i++) {
                updateBitcoinAdoption(macroAbove, gameStateAbove);
                updateBitcoinAdoption(macroAt, gameStateAt);
                tickAdoptionSimulationDay(gameStateAbove);
                tickAdoptionSimulationDay(gameStateAt);
            }
            expect(macroAbove.bitcoinAdoption).toBeGreaterThan(macroAt.bitcoinAdoption);
        } finally {
            spy.mockRestore();
        }
    });

    describe('BTC_ADOPTION_PRICE_ABOVE_BASELINE_THRESHOLD', () => {
        const baseline = 100_000;
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const steps = 250;

        function runAdoption(priceRatio: number, utilizationFraction: number): number {
            const spy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
            try {
                const company = makeCompany({
                    portfolio: {
                        ...createEmptyPortfolio(),
                        bitcoin: utilizationFraction > 0 ? maxGameHoldings * utilizationFraction : 0
                    }
                });
                const companies = utilizationFraction > 0 ? new Map([['c1', company]]) : new Map<string, Company>();
                const macro = makeMacro({
                    bitcoinAdoption: 15,
                    btcCirculatingSupply: supply,
                    companyBtcHoldings: utilizationFraction > 0 ? maxGameHoldings * utilizationFraction : 0,
                    fiatConfidence: 60,
                    activeEvents: [],
                    cumulativeInflation: 0,
                    initialBitcoinPrice: baseline,
                    assetPrices: {
                        ...DEFAULT_ASSET_PRICES,
                        bitcoin: baseline * priceRatio
                    }
                });
                const gameState = makeGameState(macro, companies);
                for (let i = 0; i < steps; i++) {
                    updateBitcoinAdoption(macro, gameState);
                    tickAdoptionSimulationDay(gameState);
                }
                return macro.bitcoinAdoption;
            } finally {
                spy.mockRestore();
            }
        }

        it('does not accelerate when price is below threshold (ratio < 1) even with high utilization', () => {
            const adoptionBelowThreshold = runAdoption(0.99, 0.5);
            const adoptionAtBaselineNoUtil = runAdoption(1.0, 0);
            expect(adoptionBelowThreshold).toBeLessThan(25);
            expect(adoptionAtBaselineNoUtil).toBeLessThan(25);
        });

        it('accelerates when price is at or above threshold (ratio >= 1) with high utilization', () => {
            const initialAdoption = 15;
            const adoptionAtThreshold = runAdoption(1.0, 0.5);
            const adoptionAboveThreshold = runAdoption(1.05, 0.5);
            expect(adoptionAtThreshold).toBeGreaterThan(initialAdoption);
            expect(adoptionAboveThreshold).toBeGreaterThan(initialAdoption);
        });

        it('treats price at baseline (ratio 1.0) as above threshold', () => {
            const adoptionAtBaseline = runAdoption(1.0, 0.5);
            const adoptionJustBelowBaseline = runAdoption(0.99, 0.5);
            expect(adoptionAtBaseline).toBeGreaterThan(adoptionJustBelowBaseline);
        });

        it('growth with price above threshold and utilization exceeds growth with price below threshold and same utilization', () => {
            const adoptionPriceAbove = runAdoption(1.1, 0.5);
            const adoptionPriceBelow = runAdoption(0.9, 0.5);
            expect(adoptionPriceAbove).toBeGreaterThan(adoptionPriceBelow);
        });
    });

    it('passive adoption grows faster with higher btcPassiveAdoptionDailyK when noise is zero', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const companies = new Map<string, Company>();
        const baseline = 100_000;
        const macroLow = makeMacro({
            bitcoinAdoption: 15,
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
            companyBtcHoldings: 0,
            initialBitcoinPrice: baseline,
            monetaryStandard: 'fiat',
            cumulativeInflation: 0,
            assetPrices: { ...DEFAULT_ASSET_PRICES, bitcoin: baseline * 0.9 }
        });
        const macroHigh = makeMacro({
            bitcoinAdoption: 15,
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
            companyBtcHoldings: 0,
            initialBitcoinPrice: baseline,
            monetaryStandard: 'fiat',
            cumulativeInflation: 0,
            assetPrices: { ...DEFAULT_ASSET_PRICES, bitcoin: baseline * 0.9 }
        });
        const gsLow = makeGameState(macroLow, companies, { btcPassiveAdoptionDailyK: 0.0001 });
        const gsHigh = makeGameState(macroHigh, companies, { btcPassiveAdoptionDailyK: 0.001 });
        for (let i = 0; i < 400; i++) {
            updateBitcoinAdoption(macroLow, gsLow);
            updateBitcoinAdoption(macroHigh, gsHigh);
            tickAdoptionSimulationDay(gsLow);
            tickAdoptionSimulationDay(gsHigh);
        }
        vi.restoreAllMocks();
        expect(macroHigh.bitcoinAdoption).toBeGreaterThan(macroLow.bitcoinAdoption);
        expect(macroLow.bitcoinAdoption).toBeGreaterThan(15);
    });
});

describe('adoption k helpers', () => {
    it('requires both price gate and utilization before day gate applies', () => {
        expect(isMeaningfulBitcoinBuying(true, 0.1)).toBe(false);
        expect(isMeaningfulBitcoinBuying(false, 0.5)).toBe(false);
        expect(isMeaningfulBitcoinBuying(true, 0.25)).toBe(true);
        expect(isMeaningfulBitcoinBuying(true, 0.25, 0)).toBe(false);
        expect(isMeaningfulBitcoinBuying(true, 0.25, 60)).toBe(true);
    });

    it('computeAdoptionGrowthMultiplier is 1 when not meaningful', () => {
        const macro = makeMacro();
        expect(computeAdoptionGrowthMultiplier(macro, false)).toBe(1);
    });

    it('computeAdoptionDailyK is deterministic when random always returns 0.5 (zero noise)', () => {
        const fixed = () => 0.5;
        const passive = computeAdoptionDailyK(0.001, 1, false, 0, fixed);
        expect(passive).toBe(0.001);
        const active = computeAdoptionDailyK(0.001, 1.8, true, 0.3, fixed);
        expect(active).toBeGreaterThan(0.001);
    });
});
