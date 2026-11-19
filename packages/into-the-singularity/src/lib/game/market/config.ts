import type { MacroState } from '#lib/game/types.js';
import type { TradableAsset } from '#lib/game/types/events/index.js';
import type { AssetConfig } from './assetReturns';

export const ASSET_CONFIGS: Record<TradableAsset, AssetConfig> = {
    stock_index: {
        name: 'Global Stock Index',
        volatility: 0.15,
        baseReturn: (macro: MacroState) => macro.inflationRate + 0.06
    },
    bond_index: {
        name: 'Bond Index',
        volatility: 0.05,
        baseReturn: (macro: MacroState) => macro.interestRate
    },
    gold: {
        name: 'Gold',
        volatility: 0.12,
        baseReturn: (macro: MacroState) => macro.inflationRate + 0.01
    },
    bitcoin: {
        name: 'Bitcoin',
        volatility: 0.36,
        baseReturn: (macro: MacroState) => macro.inflationRate + 0.01
    },
    real_estate: {
        name: 'Real Estate Index',
        volatility: 0.08,
        baseReturn: (macro: MacroState) => macro.inflationRate + 0.02
    }
};
