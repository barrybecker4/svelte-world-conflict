import type { BankruptcyCause, Company, DailyCosts, GameState } from '#lib/game/types.js';
import { calculatePortfolioValue } from '#lib/game/market/investments.js';
import {
    getBaselineSharePriceForWarning,
    getDeflationAdjustedBaselineSharePriceForWarning,
    getMinSharePriceBtcBankruptcy
} from '#lib/game/company/purchasingPower.js';
import { formatCompactNumber } from '#lib/utils/compactNumberFormatting.js';

export type SharePriceBankruptcySnapshot = {
    sharePrice: number;
    valuation: number;
};

function fmt(n: number): string {
    if (!Number.isFinite(n)) return '0';
    return formatCompactNumber(n);
}

/**
 * Rich player- and log-facing explanation for automatic delisting bankruptcy.
 * Call with share price / valuation captured before they are zeroed on the company record.
 */
export function buildSharePriceBankruptcyCause(
    company: Company,
    state: GameState,
    dailyCosts: DailyCosts,
    isBitcoinStandard: boolean,
    snapshot: SharePriceBankruptcySnapshot
): BankruptcyCause {
    const macro = state.macro;
    const currentDate = state.currentDate;
    const annualCosts = (dailyCosts.total ?? 0) * 365;
    const netCash = company.cash - (company.totalDebt ?? 0);
    const portfolioValue = calculatePortfolioValue(company.portfolio, macro, state.companies);
    const sp = snapshot.sharePrice;
    const baseline = getBaselineSharePriceForWarning(company, macro, currentDate);
    const adjustedBaseline = getDeflationAdjustedBaselineSharePriceForWarning(company, macro, currentDate);
    const minBtc = isBitcoinStandard ? getMinSharePriceBtcBankruptcy(macro) : 0;
    const ratioVsBaseline = baseline > 0 ? sp / baseline : 0;
    const ratioVsAdjusted = adjustedBaseline > 0 ? sp / adjustedBaseline : 0;
    const belowBaselineOnePct = baseline > 0 && sp < baseline * 0.01;
    const belowMinBtc = isBitcoinStandard && sp < minBtc;

    let trigger: string;
    if (isBitcoinStandard) {
        const parts: string[] = [];
        if (belowBaselineOnePct) {
            parts.push(
                `share price (₿${fmt(sp)}) fell below 1% of the start-of-year baseline (₿${fmt(baseline)}; ≈${(ratioVsBaseline * 100).toFixed(3)}% of baseline)`
            );
        }
        if (belowMinBtc) {
            parts.push(`share price (₿${fmt(sp)}) fell below the standard’s minimum listing band (₿${fmt(minBtc)})`);
        }
        trigger =
            parts.length > 0
                ? parts.join('; ')
                : `share price (₿${fmt(sp)}) breached automatic delisting rules (baseline ₿${fmt(baseline)}, adjusted ₿${fmt(adjustedBaseline)})`;
    } else {
        trigger = `share price ($${fmt(sp)}) fell below the $0.001 delisting threshold`;
    }

    const solvencyLine = `Delisting can be waived only when cash on hand covers annualized operating costs (about ${fmt(annualCosts)} here). This company had cash ${fmt(company.cash)} and net cash ${fmt(netCash)}. Marked securities and treasury (about ${fmt(portfolioValue)} in the numeraire) do not count toward that cash exception.`;

    const description = [
        `${company.name}: ${trigger}.`,
        solvencyLine,
        `At failure: valuation ${fmt(snapshot.valuation)}, share price ${isBitcoinStandard ? '₿' : '$'}${fmt(sp)}, implied market cap ${isBitcoinStandard ? '₿' : '$'}${fmt(snapshot.valuation)}.`
    ].join(' ');

    return {
        type: 'market_forces',
        description,
        details: {
            mechanism: 'share_price_delisting',
            sharePrice: sp,
            baselineSharePrice: baseline,
            minSharePriceThreshold: isBitcoinStandard ? minBtc : 0.001,
            annualOperatingCosts: annualCosts,
            cash: company.cash,
            netCash,
            portfolioValue,
            sharePriceToBaselineRatio: ratioVsAdjusted,
            rawValuation: snapshot.valuation,
            previousValuation: snapshot.valuation
        }
    };
}
