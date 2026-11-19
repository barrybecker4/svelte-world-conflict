import { SHARE_PRICE_WARNING_BASELINE_RATIO } from '#lib/game/constants/bitcoinConstants.js';
import { getBaselineSharePriceForWarning } from '#lib/game/company/purchasingPower.js';
import type { Company, GameEvent, MacroState } from '#lib/game/types.js';

const SHARE_PRICE_WARNING_THRESHOLD = 0.99;

function isSharePriceWarning(event: GameEvent): boolean {
    return event.type === 'share_price_warning';
}

export function isWarningForCompany(event: GameEvent, companyId: string): boolean {
    if (!isSharePriceWarning(event)) return false;
    if (event.companyId === companyId) return true;
    const data = event.data as { companyIds?: string[] } | undefined;
    return Array.isArray(data?.companyIds) && data.companyIds.includes(companyId);
}

function sharePriceBelowFiatWarning(company: Company): boolean {
    return company.sharePrice < SHARE_PRICE_WARNING_THRESHOLD;
}

function sharePriceBelowBitcoinBaseline(company: Company, baselineSharePrice: number): boolean {
    if (baselineSharePrice <= 0) return false;
    return company.sharePrice < baselineSharePrice * SHARE_PRICE_WARNING_BASELINE_RATIO;
}

export function computeSharePriceStillInDanger(
    company: Company,
    macro: MacroState | undefined,
    currentDate: Date
): boolean {
    const isBitcoinStandard = macro?.monetaryStandard === 'bitcoin';
    const baselineSharePrice = macro
        ? getBaselineSharePriceForWarning(company, macro, currentDate)
        : getFallbackBaselineSharePrice(company);

    if (!isBitcoinStandard) return sharePriceBelowFiatWarning(company);

    return sharePriceBelowBitcoinBaseline(company, baselineSharePrice);
}

function getFallbackBaselineSharePrice(company: Company): number {
    const valuationAtStartOfYear = company.valuationAtStartOfYear ?? 0;
    const sharesOutstanding = company.sharesOutstanding ?? 0;
    if (valuationAtStartOfYear <= 0 || sharesOutstanding <= 0) return Infinity;
    return valuationAtStartOfYear / sharesOutstanding;
}

export function markSeenWarningsForCompany(
    eventLog: GameEvent[],
    companyId: string,
    seenSharePriceWarningIds: Set<string>
): void {
    for (const event of eventLog) {
        if (!isWarningForCompany(event, companyId)) continue;
        seenSharePriceWarningIds.add(event.id);
    }
}
