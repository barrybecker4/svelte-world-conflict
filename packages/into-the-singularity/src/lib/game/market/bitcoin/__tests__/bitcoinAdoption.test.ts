import { describe, it, expect } from 'vitest';
import type { MacroState, GameState, Company } from '$lib/game/types';
import { updateBitcoinAdoption, decayBtcCirculatingSupply } from '../bitcoinAdoption';
import { createEmptyPortfolio } from '../../investments';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION } from '$lib/game/constants/gameConstants';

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

function makeGameState(macro: MacroState, companies: Map<string, Company>): GameState {
    return {
        currentDate: new Date(),
        companies,
        macro,
        eventLog: [],
        policyQueue: { pending: [], voted: [] },
        proposals: new Map()
    } as unknown as GameState;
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
        }
        expect(macroHigh.bitcoinAdoption).toBeLessThanOrEqual(100);

        const macroLow = makeMacro({ bitcoinAdoption: 0.1 });
        const gameStateLow = makeGameState(macroLow, companies);
        for (let i = 0; i < 20; i++) {
            updateBitcoinAdoption(macroLow, gameStateLow);
        }
        expect(macroLow.bitcoinAdoption).toBeGreaterThanOrEqual(0);
    });

    it('increases adoption over many steps when utilization is high (S-curve)', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const company = makeCompany({
            portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings * 0.5 }
        });
        const companies = new Map([['c1', company]]);
        const macro = makeMacro({
            bitcoinAdoption: 20,
            btcCirculatingSupply: supply,
            companyBtcHoldings: maxGameHoldings * 0.5,
            fiatConfidence: 60,
            activeEvents: []
        });
        const gameState = makeGameState(macro, companies);
        const initial = macro.bitcoinAdoption;
        for (let i = 0; i < 200; i++) {
            updateBitcoinAdoption(macro, gameState);
        }
        expect(macro.bitcoinAdoption).toBeGreaterThan(initial);
        expect(macro.bitcoinAdoption).toBeLessThanOrEqual(100);
    });

    it('adoption stays in [0, 100] and approaches 100 over many days when k > 0', () => {
        const random = Math.random;
        Math.random = () => 0.5;
        try {
            const companies = new Map<string, Company>();
            const macro = makeMacro({
                bitcoinAdoption: 30,
                fiatConfidence: 40,
                inflationRate: 0.25,
                monetaryStandard: 'fiat'
            });
            const gameState = makeGameState(macro, companies);
            for (let i = 0; i < 400; i++) {
                updateBitcoinAdoption(macro, gameState);
            }
            expect(macro.bitcoinAdoption).toBeGreaterThanOrEqual(0);
            expect(macro.bitcoinAdoption).toBeLessThanOrEqual(100);
            expect(macro.bitcoinAdoption).toBeGreaterThan(85);
        } finally {
            Math.random = random;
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

    it('increases adoption more when inflation > 20%', () => {
        const random = Math.random;
        Math.random = () => 0.5;
        try {
            const companies = new Map<string, Company>();
            const baseMacro = {
                bitcoinAdoption: 15,
                btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
                companyBtcHoldings: 0,
                fiatConfidence: 60,
                activeEvents: [],
                monetaryStandard: 'fiat' as const
            };
            const macroLow = makeMacro({ ...baseMacro, inflationRate: 0.05 });
            const macroHigh = makeMacro({ ...baseMacro, inflationRate: 0.25 });
            const gameStateLow = makeGameState(macroLow, companies);
            const gameStateHigh = makeGameState(macroHigh, companies);
            for (let i = 0; i < 200; i++) {
                updateBitcoinAdoption(macroLow, gameStateLow);
                updateBitcoinAdoption(macroHigh, gameStateHigh);
            }
            expect(macroHigh.bitcoinAdoption).toBeGreaterThan(macroLow.bitcoinAdoption);
        } finally {
            Math.random = random;
        }
    });
});
