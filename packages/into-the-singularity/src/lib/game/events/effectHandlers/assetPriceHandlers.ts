import type { AssetPriceChangeEffect, EventEffect, MacroState, StockChangeEffect, TradableAsset } from '../../types';

const ASSET_PRICE_KEYS: Record<TradableAsset, keyof MacroState['assetPrices']> = {
    stock_index: 'stockIndex',
    bond_index: 'bondIndex',
    gold: 'gold',
    bitcoin: 'bitcoin',
    real_estate: 'realEstate'
};

function getSafeAssetPrice(value: number | undefined): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
    return value;
}

export function applyStockChange(effect: StockChangeEffect, macro: MacroState): void {
    if (effect.target === 'bond_index') {
        macro.assetPrices.bondIndex *= effect.factor;
        return;
    }
    macro.assetPrices.stockIndex *= effect.factor;
}

export function applyAssetPriceChange(effect: AssetPriceChangeEffect, macro: MacroState): void {
    const target = effect.target;
    const validTargets = Object.keys(ASSET_PRICE_KEYS);
    const validTargetsList = validTargets.join(', ');
    if (!target || !(target in ASSET_PRICE_KEYS)) {
        throw new Error(
            `asset_price_change requires a valid target (one of ${validTargetsList}), got: ${String(target)}`
        );
    }
    const priceKey = ASSET_PRICE_KEYS[target];
    const current = macro.assetPrices[priceKey];
    const next = getSafeAssetPrice(current) * effect.factor;
    macro.assetPrices[priceKey] = Number.isFinite(next) ? Math.max(0, next) : getSafeAssetPrice(current);
}

export function applyGoldBaselineToCurrent(_effect: EventEffect, macro: MacroState): void {
    const currentGoldPrice = Math.max(0, getSafeAssetPrice(macro.assetPrices.gold));
    macro.initialGoldPrice = currentGoldPrice;
    if (macro.monetaryStandard !== 'bitcoin') return;
    const transitionGoldPrice = macro.assetPricesAtBtcTransition?.gold;
    if (transitionGoldPrice == null || transitionGoldPrice <= 0) return;
    macro.assetPricesAtBtcTransition!.gold = Math.min(transitionGoldPrice, currentGoldPrice);
}
