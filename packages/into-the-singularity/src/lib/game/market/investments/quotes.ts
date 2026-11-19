import type { Company, InvestmentOrder, MacroState } from '#lib/game/types.js';
import { getCompanyByFounderId } from '#lib/game/utils/companyUtils.js';
import { getAssetPrice, isTradableAsset, minTradableAssetQuoteBtc } from '../assetKeys';
import type { InvestmentTradeFailureReason } from './tradeTypes';
import { tradeFailureMessage } from './tradeTypes';

export type TradableQuoteOk = { price: number };
export type TradableQuoteErr = {
    price: 0;
    error: string;
    reason: InvestmentTradeFailureReason;
};
export type TradableQuoteResult = TradableQuoteOk | TradableQuoteErr;

export function resolveTradableQuote(
    asset: InvestmentOrder['asset'],
    macro: MacroState,
    companies: Map<string, Company>
): TradableQuoteResult {
    if (typeof asset === 'string') {
        let price = getAssetPrice(asset, macro);
        if (price <= 0) {
            const reason: InvestmentTradeFailureReason = 'asset_price_unavailable';
            return {
                price: 0,
                error: tradeFailureMessage(reason, { tradableAsset: asset }),
                reason
            };
        }
        if (isTradableAsset(asset)) {
            price = Math.max(price, minTradableAssetQuoteBtc(macro, asset));
        }
        return { price };
    }
    const targetCompany = getCompanyByFounderId(companies, asset.playerId);
    if (!targetCompany) {
        const reason: InvestmentTradeFailureReason = 'target_not_found';
        return { price: 0, error: tradeFailureMessage(reason), reason };
    }
    if (targetCompany.status !== 'active') {
        const reason: InvestmentTradeFailureReason = 'target_inactive';
        return { price: 0, error: tradeFailureMessage(reason), reason };
    }
    return { price: targetCompany.sharePrice };
}
