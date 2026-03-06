import type { AssetPrices, MacroState } from '../../types';

const WEALTH_MULTIPLIER = 1_000_000;
const STOCK_SHARE = 0.5;
const BOND_SHARE = 0.3;
const REAL_ESTATE_SHARE = 0.8;
const GOLD_BITCOIN_SHARE = 0.2;

function getAssetValue(prices: AssetPrices, key: keyof AssetPrices): number {
    return prices[key] || 0;
}

export function calculateAggregateWealth(macro: MacroState): number {
    const prices = macro.assetPrices;
    const stockWealth = getAssetValue(prices, 'stockIndex') * STOCK_SHARE;
    const bondWealth = getAssetValue(prices, 'bondIndex') * BOND_SHARE;
    const realEstateWealth = getAssetValue(prices, 'realEstate') * REAL_ESTATE_SHARE;
    const goldWealth = getAssetValue(prices, 'gold') * GOLD_BITCOIN_SHARE;
    const bitcoinWealth = getAssetValue(prices, 'bitcoin') * GOLD_BITCOIN_SHARE;
    const sum = stockWealth + bondWealth + realEstateWealth + goldWealth + bitcoinWealth;
    return sum * WEALTH_MULTIPLIER;
}
