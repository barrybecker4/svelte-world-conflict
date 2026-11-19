import type { Company, MacroState } from '#lib/game/types.js';
import { createEmptyPortfolio } from '../../investments';
import { BTC_AVAILABLE_SUPPLY } from '#lib/game/constants/gameConstants.js';

export function makeBtcTradingCompany(overrides: Partial<Company>): Company {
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

export function makeBtcTradingMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        assetPrices: {
            stockIndex: 100,
            bondIndex: 100,
            gold: 2000,
            bitcoin: 50_000,
            realEstate: 300_000
        },
        ...overrides
    } as MacroState;
}
