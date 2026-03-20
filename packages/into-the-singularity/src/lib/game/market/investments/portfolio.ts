import type { Company, MacroState, Portfolio } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import { getCompanyByFounderId } from '$lib/game/utils/companyUtils';
import { getAssetPrice, TRADABLE_ASSETS } from '../assetKeys';

const ASSETS_UNDER_BITCOIN_STANDARD: TradableAsset[] = [
    'stock_index',
    'bond_index',
    'gold',
    'real_estate'
];

export function createEmptyPortfolio(): Portfolio {
    return {
        stock_index: 0,
        bond_index: 0,
        gold: 0,
        bitcoin: 0,
        real_estate: 0,
        player_companies: new Map()
    };
}

export function calculatePortfolioValue(
    portfolio: Portfolio,
    macro: MacroState,
    companies: Map<string, Company>
): number {
    let total = 0;
    const assets =
        macro.monetaryStandard === 'bitcoin' ? ASSETS_UNDER_BITCOIN_STANDARD : TRADABLE_ASSETS;
    for (const asset of assets) {
        total += portfolio[asset] * getAssetPrice(asset, macro);
    }

    for (const [founderId, shares] of portfolio.player_companies) {
        const company = getCompanyByFounderId(companies, founderId);
        if (company) {
            total += shares * company.sharePrice;
        }
    }
    return total;
}
