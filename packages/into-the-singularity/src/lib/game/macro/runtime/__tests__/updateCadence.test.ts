import { describe, expect, it } from 'vitest';
import type { Company, GameState, MacroState } from '#lib/game/types.js';
import { aggregateCompanyBtcHoldings, refreshBitcoinSupplyLedgerInMacro } from '../updateCadence';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION } from '#lib/game/constants/gameConstants.js';

function minimalGameState(companies: Map<string, Company>): GameState {
    return { companies } as GameState;
}

describe('aggregateCompanyBtcHoldings', () => {
    it('returns 0 for empty companies', () => {
        expect(aggregateCompanyBtcHoldings(minimalGameState(new Map()))).toBe(0);
    });

    it('sums portfolio.bitcoin, treating missing portfolio as 0', () => {
        const companies = new Map<string, Company>([
            ['a', { portfolio: { bitcoin: 1.5 } } as Company],
            ['b', {} as Company],
            ['c', { portfolio: { bitcoin: 2 } } as Company]
        ]);
        expect(aggregateCompanyBtcHoldings(minimalGameState(companies))).toBeCloseTo(3.5);
    });

    it('excludes preset treasury BTC reserved from in-game supply accounting', () => {
        const companies = new Map<string, Company>([
            [
                'a',
                {
                    portfolio: { bitcoin: 800_000 },
                    portfolioBtcExcludedFromInGameSupply: 800_000
                } as Company
            ],
            ['b', { portfolio: { bitcoin: 10 } } as Company]
        ]);
        expect(aggregateCompanyBtcHoldings(minimalGameState(companies))).toBe(10);
    });

    it('treats missing bitcoin field as 0', () => {
        const companies = new Map<string, Company>([['a', { portfolio: {} } as Company]]);
        expect(aggregateCompanyBtcHoldings(minimalGameState(companies))).toBe(0);
    });
});

describe('refreshBitcoinSupplyLedgerInMacro', () => {
    it('sets countable holdings and scarcity denominator including treasury headroom', () => {
        const maxGame = BTC_AVAILABLE_SUPPLY * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const macro = {
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY
        } as MacroState;
        const companies = new Map<string, Company>([
            [
                'a',
                {
                    portfolio: { bitcoin: 900_000 },
                    portfolioBtcExcludedFromInGameSupply: 800_000
                } as Company
            ]
        ]);
        const gameState = { companies } as GameState;
        refreshBitcoinSupplyLedgerInMacro(macro, gameState);
        expect(macro.companyBtcHoldings).toBe(100_000);
        expect(macro.btcSupplyScarcityDenom).toBe(maxGame + 800_000);
    });
});
