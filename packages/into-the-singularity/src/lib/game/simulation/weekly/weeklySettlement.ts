import type { Company, GameState } from '#lib/game/types.js';
import { processInvestmentOrders, calculatePortfolioValue } from '#lib/game/market/investments.js';
import { processRecurringAssetBuyWeekly } from '#lib/game/market/recurringAssetBuyWeekly.js';
import { updateCreditLine } from '#lib/game/market/loans.js';
import { MIN_SHARES_OUTSTANDING } from '#lib/game/constants/gameConstants.js';
import { processWeeklyLoans } from './weeklyLoans';
import { processDividendPayout } from './weeklyDividends';
import { rollAiSafetyIncident } from './aiSafetyIncidents';

/** Orders, treasury habits, liabilities, payouts, incidents, credit limit, weekly revenue accumulator reset. */
export function applyWeeklySettlement(company: Company, state: GameState): void {
    if (company.weeklyBudget.investmentOrders.length > 0) {
        processInvestmentOrders(company, state.macro, state.companies);
        company.weeklyBudget.investmentOrders = [];
    }

    processRecurringAssetBuyWeekly(company, state);

    processWeeklyLoans(company);

    const buybackAmount = company.weeklyBudget.stockBuybackAmount ?? 0;
    if (company.isAI && buybackAmount > 0 && company.sharePrice > 0 && company.cash >= buybackAmount) {
        const sharesToRetire = Math.floor(buybackAmount / company.sharePrice);
        const newSharesOutstanding = company.sharesOutstanding - sharesToRetire;
        if (sharesToRetire > 0 && newSharesOutstanding >= MIN_SHARES_OUTSTANDING) {
            company.cash -= buybackAmount;
            company.sharesOutstanding = newSharesOutstanding;
            company.sharePrice = company.valuation / company.sharesOutstanding;
            const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
            company.netWorth = company.cash + company.valuation + portfolioValue - (company.totalDebt ?? 0);
        }
    }
    if (company.weeklyBudget.stockBuybackAmount != null) {
        company.weeklyBudget.stockBuybackAmount = 0;
    }

    processDividendPayout(company, state);

    rollAiSafetyIncident(company, state);

    updateCreditLine(company, state.macro);
    company.weeklyRevenue = 0;
}
