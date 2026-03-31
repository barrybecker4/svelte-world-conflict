export type AssetPriceKey = 'stockIndex' | 'bondIndex' | 'gold' | 'bitcoin' | 'realEstate';

export const CHART_COLORS: Record<AssetPriceKey, string> = {
    stockIndex: '#3b82f6',
    bondIndex: '#10b981',
    gold: '#f59e0b',
    bitcoin: '#f97316',
    realEstate: '#8b5cf6'
};

export const ASSET_LABELS: Record<AssetPriceKey, string> = {
    stockIndex: 'Stock Index',
    bondIndex: 'Bond Index',
    gold: 'Gold (oz)',
    bitcoin: 'Bitcoin',
    realEstate: 'Real Estate'
};

export const ASSET_KEYS: AssetPriceKey[] = ['stockIndex', 'bondIndex', 'gold', 'bitcoin', 'realEstate'];
