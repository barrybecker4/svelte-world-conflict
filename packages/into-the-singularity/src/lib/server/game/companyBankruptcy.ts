import type { GameState, Company, DailyCosts } from '$lib/game/types';
import { calculatePortfolioValue } from '$lib/game/market/investments';
import { clearCompanyEmployees } from '$lib/game/company/clearCompanyEmployees';
import { appendEvent } from '$lib/game/utils/eventLogUtils';
import { v4 as uuidv4 } from 'uuid';
import { determineBankruptcyCause } from './companyBankruptcyCause';

export function declareValuationBankruptcy(
    company: Company,
    state: GameState,
    previousValuation: number,
    rawValuation: number,
    dailyRevenue: number,
    dailyCosts: DailyCosts
): void {
    company.status = 'bankrupt';
    company.valuation = 0;
    company.sharePrice = 0;
    const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
    company.netWorth = company.cash + 0 + portfolioValue - (company.totalDebt ?? 0);
    company.bankruptcyCause = determineBankruptcyCause(
        company,
        state,
        previousValuation,
        rawValuation,
        dailyRevenue,
        dailyCosts
    );
    clearCompanyEmployees(company);
    appendBankruptEvent(state, company);
}

export function declareSharePriceBankruptcy(company: Company, state: GameState, isBitcoinStandard: boolean): void {
    company.status = 'bankrupt';
    company.valuation = 0;
    company.sharePrice = 0;
    const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
    company.netWorth = company.cash + 0 + portfolioValue - (company.totalDebt ?? 0);
    const description = isBitcoinStandard
        ? "Your company's stock price fell below 1% of its start-of-year level, triggering automatic delisting and bankruptcy."
        : "Your company's stock price fell below $0.001, triggering automatic delisting and bankruptcy.";
    company.bankruptcyCause = {
        type: 'market_forces',
        description,
        details: {}
    };
    clearCompanyEmployees(company);
    appendBankruptEvent(state, company);
    const timeControl = state.timeControl;
    if (timeControl?.removePlayerVote) {
        timeControl.removePlayerVote(company.founderId);
    }
    company.timeVote = 0;
}

export function appendBankruptEvent(state: GameState, company: Company): void {
    if (state.eventLog.some(e => e.type === 'company_bankrupt' && e.companyId === company.id)) return;

    appendEvent(state, {
        id: uuidv4(),
        type: 'company_bankrupt',
        timestamp: new Date(state.currentDate),
        title: 'Company Bankrupt',
        description: `${company.name} has gone bankrupt.`,
        companyId: company.id,
        companyName: company.name
    });
}
