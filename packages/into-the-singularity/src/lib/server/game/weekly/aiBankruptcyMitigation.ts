import type { AiDifficulty, Company, GameState } from '$lib/game/types';
import { buildAIDecisionContext } from '$lib/game/ai/shared/context';
import { getDeflationAdjustedBaselineSharePriceForWarning } from '$lib/game/company/purchasingPower';
import { decideStockBuyback } from '$lib/game/ai/budget/financing';
import { MAX_DIVIDEND_RATE_PERCENT } from '$lib/game/company/dividendRules';

const SHARE_DISTRESS_RATIO = 0.18;
const CASH_RUNWAY_WEAK = 1.35;
const CASH_COMFORT = 2.2;
const STABILIZE_DIVIDEND_PCT = 2;

/**
 * Weekly pass: before operations spend, bias AI toward survival when the stock or cash runway looks unsafe.
 * - Cuts dividends to preserve cash when runway is tight or the share price is far below baseline.
 * - Boosts Bitcoin-standard buybacks on weak prices (more treasury retired → higher per-share price for same cap).
 * - Raises a small dividend only when cash is comfortable and price is merely soft (signaling / holder return).
 */
export function applyAiBankruptcyMitigation(company: Company, state: GameState): void {
    if (!company.isAI || company.status !== 'active') return;

    const difficulty: AiDifficulty = company.aiDifficulty ?? state.config.aiDifficulty ?? 'medium';
    const context = buildAIDecisionContext(company, state, difficulty);
    const annualCosts = (company.dailyCosts?.total ?? 0) * 365;
    const baseline = getDeflationAdjustedBaselineSharePriceForWarning(company, context.macro, state.currentDate);
    const shareRatio = baseline > 0 && company.sharePrice > 0 ? company.sharePrice / baseline : 1;
    const cashRunwayTight = annualCosts > 0 && company.cash < annualCosts * CASH_RUNWAY_WEAK;
    const priceDistress =
        context.macro.monetaryStandard === 'bitcoin' &&
        baseline > 0 &&
        company.sharePrice > 0 &&
        shareRatio < SHARE_DISTRESS_RATIO;

    if (cashRunwayTight || priceDistress) {
        company.dividendRate = 0;
    }

    if (priceDistress && context.macro.monetaryStandard === 'bitcoin' && company.cash > 0 && company.sharePrice > 0) {
        const baseBuyback = decideStockBuyback(context);
        const reserveFloor = annualCosts > 0 ? Math.min(company.cash * 0.5, annualCosts * 0.55) : 0;
        const maxSpend = Math.max(0, company.cash - reserveFloor);
        const boosted = Math.max(company.weeklyBudget.stockBuybackAmount ?? 0, Math.floor(baseBuyback * 2.1));
        company.weeklyBudget.stockBuybackAmount = Math.min(boosted, Math.floor(maxSpend));
    }

    const cashComfortable = annualCosts <= 0 || company.cash >= annualCosts * CASH_COMFORT;
    if (
        cashComfortable &&
        !priceDistress &&
        baseline > 0 &&
        shareRatio < 0.42 &&
        shareRatio >= 0.2 &&
        (company.dividendRate ?? 0) < STABILIZE_DIVIDEND_PCT
    ) {
        company.dividendRate = Math.min(MAX_DIVIDEND_RATE_PERCENT, STABILIZE_DIVIDEND_PCT);
    }
}
