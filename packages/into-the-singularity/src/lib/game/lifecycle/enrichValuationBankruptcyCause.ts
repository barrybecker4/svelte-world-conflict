import type { BankruptcyCause, Company, DailyCosts, GameState } from '#lib/game/types.js';
import { calculatePortfolioValue } from '#lib/game/market/investments.js';
import { formatCompactNumber } from '#lib/utils/compactNumberFormatting.js';

function fmt(n: number): string {
    if (!Number.isFinite(n)) return '0';
    return formatCompactNumber(n);
}

export function enrichValuationBankruptcyCause(
    base: BankruptcyCause,
    company: Company,
    state: GameState,
    args: {
        rawValuation: number;
        previousValuation: number;
        dailyRevenue: number;
        dailyCosts: DailyCosts;
    }
): BankruptcyCause {
    const macro = state.macro;
    const annualCosts = (args.dailyCosts.total ?? 0) * 365;
    const netCash = company.cash - (company.totalDebt ?? 0);
    const portfolioValue = calculatePortfolioValue(company.portfolio, macro, state.companies);

    const lead = `${company.name}: market capitalization went to zero (model implied value from fundamentals was ${fmt(args.rawValuation)}; prior market cap ~${fmt(args.previousValuation)}). Trailing daily revenue ~${fmt(args.dailyRevenue)}, annualized operating costs ~${fmt(annualCosts)}, cash ${fmt(company.cash)}, net cash ${fmt(netCash)}, securities marked ~${fmt(portfolioValue)}.`;

    return {
        ...base,
        description: `${lead} ${base.description}`,
        details: {
            ...base.details,
            mechanism: 'valuation_zero',
            rawValuation: args.rawValuation,
            previousValuation: args.previousValuation,
            dailyRevenue: args.dailyRevenue,
            annualOperatingCosts: annualCosts,
            cash: company.cash,
            netCash,
            portfolioValue
        }
    };
}
