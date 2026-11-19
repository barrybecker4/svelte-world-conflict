import type { Company, InvestmentOrder, MacroState } from '#lib/game/types.js';
import { resolveTradableQuote } from './quotes';

export function shouldExecuteLimitOrder(
    order: InvestmentOrder,
    macro: MacroState,
    companies: Map<string, Company>
): boolean {
    if (!order.limitPrice) return false;
    const quote = resolveTradableQuote(order.asset, macro, companies);
    if ('error' in quote) return false;
    if (order.side === 'buy') return quote.price <= order.limitPrice;
    return quote.price >= order.limitPrice;
}
