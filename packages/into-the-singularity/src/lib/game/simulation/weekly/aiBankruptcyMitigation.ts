import type { AiDifficulty, Company, GameState, WeeklyBudget } from '#lib/game/types.js';
import { buildAIDecisionContext } from '#lib/game/ai/shared/context.js';
import { getDeflationAdjustedBaselineSharePriceForWarning } from '#lib/game/company/purchasingPower.js';
import { decideStockBuyback } from '#lib/game/ai/budget/financing.js';
import { MAX_DIVIDEND_RATE_PERCENT } from '#lib/game/company/dividendRules.js';
import { getCashStressLevel, type CashStressLevel } from '#lib/game/ai/shared/cashStress.js';
import { INDUSTRY_BUDGET_PREFERENCES, getMinAdvisable } from '#lib/game/constants/industryBudgetPreferences.js';

const SHARE_DISTRESS_RATIO = 0.18;
const CASH_RUNWAY_WEAK = 1.35;
const CASH_COMFORT = 2.2;
const STABILIZE_DIVIDEND_PCT = 2;

/** Critical-level reserve fraction: at least this share of discretionary stays in cash. */
const CRITICAL_RESERVE_FRACTION = 0.8;

function clampPercent(value: number): number {
    return Math.max(0, Math.min(100, value));
}

/**
 * Cut operating costs based on stress level. Runs BEFORE `processWorkforceChanges` so
 * budget mutations feed into payroll and hiring decisions the same week.
 */
function applyOperatingDiscipline(company: Company, stress: CashStressLevel): void {
    if (stress === 'none') return;

    const budget = company.weeklyBudget;
    const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
    const rdMin = getMinAdvisable(prefs.rdGuidance, prefs.rdMin ?? 10);
    const marketingMin = getMinAdvisable(prefs.marketingGuidance, 5);

    if (stress === 'mild') {
        budget.aiPayrollPercent = clampPercent((budget.aiPayrollPercent ?? 0) * 0.5);
        return;
    }

    budget.aiPayrollPercent = 0;
    budget.rdPercent = clampPercent(Math.min(budget.rdPercent, rdMin));
    budget.marketingPercent = clampPercent(Math.min(budget.marketingPercent, marketingMin));
    budget.stockBuybackAmount = 0;
    company.dividendRate = 0;

    if (stress === 'critical') {
        scaleAllocationsToReserve(budget, CRITICAL_RESERVE_FRACTION);
        zeroOutCashFundedBuyOrders(budget);
    }
}

/**
 * Scale the four allocation percentages so the implicit reserve (100 - sum) is >= target.
 * This strands that share of discretionary as cash rather than being spent on RD/marketing/etc.
 */
function scaleAllocationsToReserve(budget: WeeklyBudget, reserveFraction: number): void {
    const targetMaxSum = Math.max(0, (1 - reserveFraction) * 100);
    const sum =
        (budget.rdPercent ?? 0) +
        (budget.marketingPercent ?? 0) +
        (budget.engineeringPercent ?? 0) +
        (budget.manufacturingPercent ?? 0);
    if (sum <= targetMaxSum || sum <= 0) return;
    const scale = targetMaxSum / sum;
    budget.rdPercent = clampPercent(budget.rdPercent * scale);
    budget.marketingPercent = clampPercent(budget.marketingPercent * scale);
    budget.engineeringPercent = clampPercent(budget.engineeringPercent * scale);
    budget.manufacturingPercent = clampPercent(budget.manufacturingPercent * scale);
}

function zeroOutCashFundedBuyOrders(budget: WeeklyBudget): void {
    if (!Array.isArray(budget.investmentOrders) || budget.investmentOrders.length === 0) return;
    budget.investmentOrders = budget.investmentOrders.filter(order => order.side !== 'buy');
}

/**
 * Weekly pass: before operations spend, bias AI toward survival when the stock or cash runway looks unsafe.
 * - Cuts dividends to preserve cash when runway is tight or the share price is far below baseline.
 * - Boosts Bitcoin-standard buybacks on weak prices (more treasury retired → higher per-share price for same cap).
 * - Raises a small dividend only when cash is comfortable and price is merely soft (signaling / holder return).
 * - Under cash stress, cuts AI payroll, RD/marketing, buybacks, dividends, and (critical) investment orders.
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

    const stress = getCashStressLevel(company, context.macro);
    applyOperatingDiscipline(company, stress);
}
