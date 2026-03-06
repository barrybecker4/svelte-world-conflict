// AI decision heuristics

import type { Company, WeeklyBudget, GameState, AiDifficulty, Industry } from '../types';
import { calculateCreditAvailability } from '$lib/game/market/loans';
import { addDays } from '$lib/game/utils/dateUtils';
import {
    INDUSTRY_BUDGET_PREFERENCES,
    getMinAdvisable
} from '$lib/game/constants/industryBudgetPreferences';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { getEffectiveHumanSalary } from '$lib/game/company/formulas';
import { getDeflationAdjustedBaselineSharePriceForWarning } from '$lib/game/company/purchasingPower';
import {
    getWeeklyFinancials,
    isInHiringDistress,
    buildDistressLayoffPlan,
    emptyHiringPlan,
    addAssistantHiring,
    addWorkerHiring,
    addManagerHiring,
    addExecutiveHiring,
    addHumanHiring,
    applyHiringPlanMultiplier
} from './aiHiring';

export type AIDifficulty = AiDifficulty;

export interface AIDecisionContext {
    company: Company;
    macro: GameState['macro'];
    otherCompanies: Company[];
    gameYear: number;
    difficulty: AiDifficulty;
    currentDate?: Date;
}

function getBaseResearchAndDevelopmentByIndustry(industry: Industry): number {
    if (['ai_ml', 'biotech', 'semiconductors'].includes(industry)) return 35;
    if (['robotics', 'energy'].includes(industry)) return 30;
    return 20;
}

/**
 * Calculate cash ratio for a company
 */
export function calculateCashRatio(company: Company): number {
    if (company.valuation === 0) return 0;
    return company.cash / company.valuation;
}

function simpleHash(str: string): number {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
    return Math.abs(h);
}

/**
 * Get difficulty multiplier
 */
export function getDifficultyMultiplier(difficulty: AiDifficulty, multipliers: Record<AiDifficulty, number>): number {
    return multipliers[difficulty];
}

/**
 * Decide R&D percentage based on strategy
 */
export function decideRDPercent(context: AIDecisionContext): number {
    const { company, macro, difficulty } = context;

    let baseRD = getBaseResearchAndDevelopmentByIndustry(company.industry);
    if (company.techState.unlockedMilestones.length < macro.achievedMilestones.length * 0.5) {
        baseRD += 15;
    }
    const cashRatio = calculateCashRatio(company);
    if (cashRatio > 0.3) baseRD += 10;
    if (cashRatio < 0.1) baseRD -= 15;

    // Difficulty adjustments
    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.8,
        medium: 1.0,
        hard: 1.2
    });

    return Math.max(0, Math.min(100, baseRD * difficultyMultiplier));
}

/**
 * Decide marketing percentage
 */
export function decideMarketingPercent(context: AIDecisionContext): number {
    const { company, difficulty } = context;

    let baseMarketing = 15;

    // Consumer-facing industries market more
    if (['consumer_tech', 'finance'].includes(company.industry)) {
        baseMarketing = 25;
    }

    // Increase if brand is weak
    if (company.brandStrength < 50) {
        baseMarketing += 10;
    }

    // Decrease if cash poor
    const cashRatio = calculateCashRatio(company);
    if (cashRatio < 0.1) {
        baseMarketing -= 10;
    }

    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.9,
        medium: 1.0,
        hard: 1.1
    });

    return Math.max(0, Math.min(100, baseMarketing * difficultyMultiplier));
}

/**
 * Decide engineering percentage based on industry and difficulty
 */
export function decideEngineeringPercent(context: AIDecisionContext): number {
    const { company, difficulty } = context;
    const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
    const guidance = prefs.engineeringGuidance;
    const minAdvisable = getMinAdvisable(guidance, 5);
    const optimal = guidance ? guidance[2] : 15;

    const cashRatio = calculateCashRatio(company);
    if (cashRatio < 0.1) {
        return minAdvisable;
    }

    const difficultyTarget = getDifficultyMultiplier(difficulty, {
        easy: 0,
        medium: 0.5,
        hard: 1.0
    });
    const target = minAdvisable + (optimal - minAdvisable) * difficultyTarget;
    return Math.max(minAdvisable, Math.min(optimal, Math.round(target)));
}

/**
 * Decide manufacturing percentage based on industry and difficulty
 */
export function decideManufacturingPercent(context: AIDecisionContext): number {
    const { company, difficulty } = context;
    const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
    const guidance = prefs.manufacturingGuidance;
    const minAdvisable = getMinAdvisable(guidance, 5);
    const optimal = guidance ? guidance[2] : 15;

    const cashRatio = calculateCashRatio(company);
    if (cashRatio < 0.1) {
        return minAdvisable;
    }

    const difficultyTarget = getDifficultyMultiplier(difficulty, {
        easy: 0,
        medium: 0.5,
        hard: 1.0
    });
    const target = minAdvisable + (optimal - minAdvisable) * difficultyTarget;
    return Math.max(minAdvisable, Math.min(optimal, Math.round(target)));
}

/**
 * Decide AI payroll percentage. Increases over time as AI gets better and cheaper.
 * Hard AI adopts aggressively; easy stays human-heavy.
 */
export function decideAiPayrollPercent(context: AIDecisionContext): number {
    const { company, macro, difficulty, gameYear } = context;
    const cashRatio = calculateCashRatio(company);
    const financials = getWeeklyFinancials(company);

    if (cashRatio < 0.15 || isInHiringDistress(financials, company)) {
        return 0;
    }

    const effectiveAICostAnnual = CorporateCalculator.calculateEffectiveAICostPerHumanEquivalent(
        company,
        macro
    ) * 12;
    const humanSalary = getEffectiveHumanSalary(company, macro);
    const aiCostEffective = effectiveAICostAnnual < humanSalary * 1.2;

    if (difficulty === 'easy') {
        return gameYear >= 2027 && aiCostEffective ? 5 : 0;
    }

    if (difficulty === 'medium') {
        if (!aiCostEffective) return 0;
        if (gameYear < 2027) return 5;
        if (gameYear < 2028) return 10;
        if (gameYear < 2032) return 10 + ((gameYear - 2028) / 4) * 15;
        if (gameYear < 2040) return 25 + ((gameYear - 2032) / 8) * 15;
        return 40;
    }

    if (difficulty === 'hard') {
        if (gameYear < 2024) return 0;
        if (gameYear < 2027) return 5 + ((gameYear - 2024) / 3) * 10;
        if (gameYear < 2030) return 15 + ((gameYear - 2027) / 3) * 20;
        if (gameYear < 2035) return 35 + ((gameYear - 2030) / 5) * 25;
        if (gameYear < 2045) return 60 + ((gameYear - 2035) / 10) * 20;
        return 80;
    }

    return 0;
}

/**
 * Decide hiring plan
 */
export function decideHiringPlan(context: AIDecisionContext): WeeklyBudget['hiringPlan'] {
    const { company, gameYear, difficulty } = context;
    const financials = getWeeklyFinancials(company);

    if (isInHiringDistress(financials, company)) {
        return buildDistressLayoffPlan(company);
    }

    const plan = emptyHiringPlan();
    addAssistantHiring(plan, gameYear, company);
    addWorkerHiring(plan, gameYear, company);
    addManagerHiring(plan, gameYear, company);
    addExecutiveHiring(plan, gameYear, company);
    addHumanHiring(plan, financials, company);

    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.7,
        medium: 1.0,
        hard: 1.3
    });
    applyHiringPlanMultiplier(plan, difficultyMultiplier);

    return plan;
}

/** Minimum cash for AI to attempt bitcoin standard conversion (avoid tiny orders) */
const MIN_CASH_FOR_BTC_CONVERSION = 1000;

/** Fraction of cash to convert when bitcoin standard approaching (60-80% range) */
const BITCOIN_STANDARD_CONVERSION_FRACTION = 0.7;

/** Minimum adoption (0-100) for "all companies get some BTC" nudge when they have 0 */
const MIN_ADOPTION_FOR_ANY_BTC = 10;

/** Easy AI buys BTC only when adoption exceeds this (0-100) */
const EASY_BTC_ADOPTION_THRESHOLD = 10;

/** Medium AI buys BTC when adoption exceeds this (0-100) */
const MEDIUM_BTC_ADOPTION_THRESHOLD = 2;

/** When adoption >= this, use higher invest caps and stronger BTC allocation so AIs accumulate meaningful BTC */
const HIGH_ADOPTION_THRESHOLD = 30;

/** From this adoption onward, all companies get strong BTC incentive: lower cash gate, reserved BTC budget share */
const ADOPTION_BTC_PRIORITY = 10;

/** When adoption >= ADOPTION_BTC_PRIORITY, reserve at least this fraction of the weekly invest cap for BTC first */
const MIN_BTC_SHARE_OF_CAP_WHEN_ADOPTION_ABOVE_10 = 0.4;

/** Hard AI: reserve this fraction of cap for BTC (higher than others so they buy early and often) */
const HARD_MIN_BTC_SHARE_OF_CAP = 0.5;

/** Minimum cash ratio to allow asset purchases. Hard uses lower gate so they invest (and buy BTC) more often. */
const MIN_CASH_RATIO_TO_INVEST = 0.15;
const MIN_CASH_RATIO_TO_INVEST_HARD = 0.08;

/** Sentiment above this: AI considers buying stocks (lower = buy stocks more often) */
const STOCK_BUY_SENTIMENT_THRESHOLD = 0.25;

/** Cash ratio below this: AI sells assets to raise cash (lower = sell only when more desperate) */
const CASH_RATIO_SELL_THRESHOLD = 0.05;

/** Fraction of each asset to sell when cash-poor (was 0.5; 0.25 = sell 25% only) */
const SELL_FRACTION_WHEN_CASH_POOR = 0.25;

/**
 * Decide investment orders. Conservative and difficulty-aware.
 * Sells assets when cash-poor to avoid bankruptcy. Sells stocks/gold/bonds first; BTC only as last resort.
 * Once bitcoin_standard_approaching has fired, AI companies convert cash to BTC at a random week during the 6-month window.
 */
export function decideInvestments(context: AIDecisionContext): WeeklyBudget['investmentOrders'] {
    const { company, macro, difficulty, currentDate } = context;
    const orders: WeeklyBudget['investmentOrders'] = [];
    const cashRatio = calculateCashRatio(company);

    const bitcoinStandardApproaching =
        macro.occurredEventIds?.includes('bitcoin_standard_approaching') &&
        macro.monetaryStandard !== 'bitcoin' &&
        (macro.assetPrices?.bitcoin ?? 0) > 0 &&
        company.cash >= MIN_CASH_FOR_BTC_CONVERSION &&
        currentDate != null;
    if (bitcoinStandardApproaching) {
        const btcCascade = macro.pendingCascades?.find((c) => c.eventId === 'bitcoin_standard');
        const triggerDate =
            btcCascade?.triggerDate != null
                ? btcCascade.triggerDate instanceof Date
                    ? btcCascade.triggerDate
                    : new Date(btcCascade.triggerDate as string)
                : null;
        if (triggerDate != null && !isNaN(triggerDate.getTime())) {
            const approachDate = addDays(triggerDate, -26 * 7);
            const weekIndex = simpleHash(company.id) % 26;
            const companyConversionDate = addDays(approachDate, weekIndex * 7);
            if (currentDate >= companyConversionDate) {
                const convertAmount = company.cash * BITCOIN_STANDARD_CONVERSION_FRACTION;
                if (convertAmount > MIN_CASH_FOR_BTC_CONVERSION) {
                    orders.push({
                        asset: 'bitcoin',
                        type: 'market',
                        side: 'buy',
                        amount: convertAmount
                    });
                    return orders;
                }
            }
        }
    }

    if (cashRatio < CASH_RATIO_SELL_THRESHOLD) {
        const portfolio = company.portfolio;
        const frac = SELL_FRACTION_WHEN_CASH_POOR;
        if (portfolio.stock_index > 0 && (macro.assetPrices?.stockIndex ?? 0) > 0) {
            const sellQty = Math.floor(portfolio.stock_index * frac);
            if (sellQty > 0) {
                orders.push({ asset: 'stock_index', type: 'market', side: 'sell', amount: sellQty });
            }
        }
        if (portfolio.gold > 0 && (macro.assetPrices?.gold ?? 0) > 0) {
            const sellQty = Math.floor(portfolio.gold * frac);
            if (sellQty > 0) {
                orders.push({ asset: 'gold', type: 'market', side: 'sell', amount: sellQty });
            }
        }
        if (portfolio.bond_index > 0 && (macro.assetPrices?.bondIndex ?? 0) > 0) {
            const sellQty = Math.floor(portfolio.bond_index * frac);
            if (sellQty > 0) {
                orders.push({ asset: 'bond_index', type: 'market', side: 'sell', amount: sellQty });
            }
        }
        const hasOtherLiquid =
            portfolio.stock_index > 0 || portfolio.gold > 0 || portfolio.bond_index > 0;
        if (
            !hasOtherLiquid &&
            portfolio.bitcoin > 0 &&
            (macro.assetPrices?.bitcoin ?? 0) > 0
        ) {
            const sellQty = Math.floor(portfolio.bitcoin * frac);
            if (sellQty > 0) {
                orders.push({ asset: 'bitcoin', type: 'market', side: 'sell', amount: sellQty });
            }
        }
        return orders;
    }

    const highAdoption = macro.bitcoinAdoption >= HIGH_ADOPTION_THRESHOLD;
    const btcPriorityAdoption = macro.bitcoinAdoption >= ADOPTION_BTC_PRIORITY;
    const hardBtcEarly = difficulty === 'hard';
    const cashGate = difficulty === 'hard' ? MIN_CASH_RATIO_TO_INVEST_HARD : MIN_CASH_RATIO_TO_INVEST;
    if (cashRatio < cashGate) {
        return orders;
    }

    const investCapPct =
        highAdoption
            ? getDifficultyMultiplier(difficulty, { easy: 0.10, medium: 0.20, hard: 0.35 })
            : btcPriorityAdoption || hardBtcEarly
              ? getDifficultyMultiplier(difficulty, { easy: 0.08, medium: 0.16, hard: 0.32 })
              : getDifficultyMultiplier(difficulty, { easy: 0.07, medium: 0.15, hard: 0.28 });
    const maxInvestTotal = company.cash * investCapPct;
    let investedSoFar = 0;
    const MIN_ORDER = 50;
    const portfolio = company.portfolio;
    const btcPrice = macro.assetPrices?.bitcoin ?? 0;
    const btcOnlyBand =
        (highAdoption || btcPriorityAdoption || hardBtcEarly) &&
        cashRatio >= cashGate &&
        cashRatio < 0.25;

    function addBuy(
        asset: 'bitcoin' | 'stock_index' | 'bond_index' | 'gold',
        cashFraction: number,
        priceKey: keyof typeof macro.assetPrices,
        condition: boolean
    ): void {
        if (!condition || investedSoFar >= maxInvestTotal) return;
        const price = macro.assetPrices[priceKey] ?? 0;
        if (price <= 0) return;
        const amount = Math.min(maxInvestTotal - investedSoFar, company.cash * cashFraction);
        if (amount <= MIN_ORDER) return;
        orders.push({ asset, type: 'market', side: 'buy', amount });
        investedSoFar += amount;
    }

    const getSomeBtcRuns =
        portfolio.bitcoin === 0 &&
        btcPrice > 0 &&
        investedSoFar < maxInvestTotal &&
        (macro.bitcoinAdoption >= MIN_ADOPTION_FOR_ANY_BTC || hardBtcEarly);
    if (getSomeBtcRuns) {
        const getSomeBtcFraction =
            highAdoption
                ? getDifficultyMultiplier(difficulty, { easy: 0.06, medium: 0.10, hard: 0.15 })
                : btcPriorityAdoption || hardBtcEarly
                  ? getDifficultyMultiplier(difficulty, { easy: 0.05, medium: 0.08, hard: 0.12 })
                  : getDifficultyMultiplier(difficulty, { easy: 0.03, medium: 0.05, hard: 0.08 });
        addBuy('bitcoin', getSomeBtcFraction, 'bitcoin', true);
    }

    if (
        (btcPriorityAdoption || hardBtcEarly) &&
        btcPrice > 0 &&
        investedSoFar < maxInvestTotal
    ) {
        const btcOrderedSoFar = orders
            .filter((o) => o.asset === 'bitcoin' && o.side === 'buy')
            .reduce((sum, o) => sum + (o.amount ?? 0), 0);
        const reservedBtc = maxInvestTotal * MIN_BTC_SHARE_OF_CAP_WHEN_ADOPTION_ABOVE_10;
        if (btcOrderedSoFar < reservedBtc) {
            const shortfall = Math.min(
                reservedBtc - btcOrderedSoFar,
                maxInvestTotal - investedSoFar,
                company.cash * 0.5
            );
            if (shortfall >= MIN_ORDER) {
                orders.push({ asset: 'bitcoin', type: 'market', side: 'buy', amount: shortfall });
                investedSoFar += shortfall;
            }
        }
    }

    const adoptionPct = macro.bitcoinAdoption / 100;

    const useStrongBtcFractions = highAdoption || btcPriorityAdoption || hardBtcEarly;

    if (difficulty === 'easy') {
        if (
            macro.bitcoinAdoption > EASY_BTC_ADOPTION_THRESHOLD &&
            btcPrice > 0 &&
            investedSoFar < maxInvestTotal
        ) {
            const easyBtcFraction = useStrongBtcFractions
                ? 0.08 + 0.08 * adoptionPct
                : 0.03 + 0.04 * adoptionPct;
            addBuy('bitcoin', easyBtcFraction, 'bitcoin', true);
        }
        if (!btcOnlyBand && macro.marketSentiment > STOCK_BUY_SENTIMENT_THRESHOLD && investedSoFar < maxInvestTotal) {
            addBuy('stock_index', 0.08, 'stockIndex', (macro.assetPrices?.stockIndex ?? 0) > 0);
        }
    } else if (difficulty === 'medium') {
        if (
            macro.bitcoinAdoption > MEDIUM_BTC_ADOPTION_THRESHOLD &&
            btcPrice > 0 &&
            investedSoFar < maxInvestTotal
        ) {
            const mediumBtcFraction = useStrongBtcFractions
                ? 0.12 + 0.12 * adoptionPct
                : 0.06 + 0.06 * adoptionPct;
            addBuy('bitcoin', mediumBtcFraction, 'bitcoin', true);
        }
        if (!btcOnlyBand && macro.marketSentiment > STOCK_BUY_SENTIMENT_THRESHOLD && investedSoFar < maxInvestTotal) {
            addBuy('stock_index', 0.06, 'stockIndex', (macro.assetPrices?.stockIndex ?? 0) > 0);
        }
        if (!btcOnlyBand && macro.inflationRate > 0.05 && investedSoFar < maxInvestTotal) {
            addBuy('gold', 0.03, 'gold', (macro.assetPrices?.gold ?? 0) > 0);
        }
        if (
            !btcOnlyBand &&
            macro.monetaryStandard !== 'bitcoin' &&
            investedSoFar < maxInvestTotal &&
            (macro.assetPrices?.bondIndex ?? 0) > 0
        ) {
            addBuy('bond_index', 0.02, 'bondIndex', true);
        }
    } else {
        if (btcPrice > 0 && investedSoFar < maxInvestTotal) {
            const hardBtcFraction = useStrongBtcFractions
                ? 0.35 + 0.25 * adoptionPct * adoptionPct
                : 0.30 + 0.20 * adoptionPct * adoptionPct;
            addBuy('bitcoin', hardBtcFraction, 'bitcoin', true);
        }
        if (!btcOnlyBand && macro.marketSentiment > STOCK_BUY_SENTIMENT_THRESHOLD && investedSoFar < maxInvestTotal) {
            addBuy('stock_index', 0.04, 'stockIndex', (macro.assetPrices?.stockIndex ?? 0) > 0);
        }
        if (!btcOnlyBand && macro.inflationRate > 0.05 && investedSoFar < maxInvestTotal) {
            addBuy('gold', 0.02, 'gold', (macro.assetPrices?.gold ?? 0) > 0);
        }
    }

    return orders;
}

/**
 * Decide loan request. Conservative: avoid over-leveraging that leads to bankruptcy.
 */
export function decideLoanRequest(context: AIDecisionContext): number {
    const { company, macro, difficulty } = context;

    const cashRatio = calculateCashRatio(company);
    const isProfitable = company.dailyRevenue > company.dailyCosts.total;

    if (cashRatio > 0.2 || !isProfitable || cashRatio < 0.02) {
        return 0;
    }

    // Do not add debt when already heavily leveraged (debt > 20% of valuation)
    const debtRatio = company.valuation > 0 ? company.totalDebt / company.valuation : 0;
    if (debtRatio >= 0.2) {
        return 0;
    }

    // Do not add debt when debt service already burdensome (>15% of revenue)
    const debtServiceRatio =
        company.dailyRevenue > 0 ? company.dailyCosts.debtService / company.dailyRevenue : 0;
    if (debtServiceRatio >= 0.15) {
        return 0;
    }

    // Under Bitcoin standard, borrowing is expensive (real cost includes BTC appreciation)
    if (macro.monetaryStandard === 'bitcoin') {
        return 0;
    }

    const creditLine = company.creditLine ?? calculateCreditAvailability(company, macro);
    const creditUsed = company.creditUsed ?? 0;
    const remainingCredit = Math.max(0, creditLine - creditUsed);

    if (remainingCredit <= 0) {
        return 0;
    }

    // Request a small fraction of remaining credit (was 50% of full line; now 15% of remaining)
    const requestAmount = remainingCredit * 0.15;

    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.2,
        medium: 0.35,
        hard: 0.5
    });

    return requestAmount * difficultyMultiplier;
}

/**
 * Decide loan repayment. Do not repay when cash ratio is low.
 */
export function decideLoanRepayment(context: AIDecisionContext): number {
    const { company, difficulty } = context;

    if (company.totalDebt === 0) {
        return 0;
    }

    const cashRatio = calculateCashRatio(company);
    if (cashRatio < 0.2) {
        return 0;
    }

    const repayment = company.totalDebt * 0.1;
    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.05,
        medium: 0.1,
        hard: 0.15
    });

    return repayment * difficultyMultiplier;
}

/** Max fraction of cash AI may spend on buybacks in one week. */
const STOCK_BUYBACK_CASH_FRACTION = 0.15;

/** Under Bitcoin standard, AI uses surplus profits to buy back shares to preserve shareholder value. */
export function decideStockBuyback(context: AIDecisionContext): number {
    const { company, macro, difficulty, currentDate } = context;

    if (macro.monetaryStandard !== 'bitcoin') return 0;
    if (company.sharePrice <= 0 || company.cash <= 0) return 0;

    const cashRatio = calculateCashRatio(company);
    if (cashRatio < 0.1) return 0;

    const baselineSharePrice = getDeflationAdjustedBaselineSharePriceForWarning(
        company,
        macro,
        currentDate ?? new Date()
    );
    const sharePriceRatio = baselineSharePrice > 0 ? company.sharePrice / baselineSharePrice : 1;
    const inWarningZone = sharePriceRatio < 0.4;
    const lowSharePrice = sharePriceRatio < 0.8;

    const surplusCash = company.cash * STOCK_BUYBACK_CASH_FRACTION;
    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.5,
        medium: 0.75,
        hard: 1.0
    });
    let amount = surplusCash * difficultyMultiplier;
    if (inWarningZone) amount *= 2.5;
    else if (lowSharePrice) amount *= 1.5;

    return Math.max(0, Math.floor(amount));
}
