export type AssetPriceKey = 'stockIndex' | 'bondIndex' | 'gold' | 'bitcoin' | 'realEstate';

/** Asset price line keys plus cash (no price series; used for portfolio pie and shared palette). */
export type MarketChartColorKey = AssetPriceKey | 'cash';

export const CHART_COLORS: Record<MarketChartColorKey, string> = {
    stockIndex: '#3b82f6',
    bondIndex: '#10b981',
    gold: '#f59e0b',
    bitcoin: '#f97316',
    realEstate: '#8b5cf6',
    cash: '#60cc12'
};

export const ASSET_LABELS: Record<AssetPriceKey, string> = {
    stockIndex: 'Stock Index',
    bondIndex: 'Bond Index',
    gold: 'Gold (oz)',
    bitcoin: 'Bitcoin',
    realEstate: 'Real Estate'
};

export const ASSET_KEYS: AssetPriceKey[] = ['stockIndex', 'bondIndex', 'gold', 'bitcoin', 'realEstate'];

/** Portfolio pie only; no asset price time series on Markets. */
export const MARKETS_PORTFOLIO_PIE_AUX_COLORS = {
    companyStakes: '#ec4899'
} as const;
