import type { Company, InvestmentOrder, MacroState } from '$lib/game/types';
import { getCompanyByFounderId } from '$lib/game/utils/companyUtils';
import { getAssetPrice } from '../assetKeys';

export function resolveTradableQuote(
    asset: InvestmentOrder['asset'],
    macro: MacroState,
    companies: Map<string, Company>
): { price: number; error?: string } {
    if (typeof asset === 'string') {
        const price = getAssetPrice(asset, macro);
        if (price <= 0) return { price: 0, error: `Invalid asset price for ${asset}` };
        return { price };
    }
    const targetCompany = getCompanyByFounderId(companies, asset.playerId);
    if (!targetCompany) return { price: 0, error: 'Target company not found' };
    return { price: targetCompany.sharePrice };
}
