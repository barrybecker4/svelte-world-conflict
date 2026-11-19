import type { GameState, Company, DailyCosts } from '#lib/game/types.js';
import { calculatePortfolioValue } from '#lib/game/market/investments.js';
import { clearCompanyEmployees } from '#lib/game/company/clearCompanyEmployees.js';
import { appendEvent } from '#lib/game/utils/eventLogUtils.js';
import { v4 as uuidv4 } from 'uuid';
import { determineBankruptcyCause } from './companyBankruptcyCause';
import { enrichValuationBankruptcyCause } from './enrichValuationBankruptcyCause';
import { buildSharePriceBankruptcyCause } from './sharePriceBankruptcyCause';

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
    const baseCause = determineBankruptcyCause(
        company,
        state,
        previousValuation,
        rawValuation,
        dailyRevenue,
        dailyCosts
    );
    company.bankruptcyCause = enrichValuationBankruptcyCause(baseCause, company, state, {
        rawValuation,
        previousValuation,
        dailyRevenue,
        dailyCosts
    });
    clearCompanyEmployees(company);
    appendBankruptEvent(state, company);
}

export function declareSharePriceBankruptcy(
    company: Company,
    state: GameState,
    isBitcoinStandard: boolean,
    dailyCosts: DailyCosts,
    snapshot: { sharePrice: number; valuation: number }
): void {
    company.status = 'bankrupt';
    company.valuation = 0;
    company.sharePrice = 0;
    const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
    company.netWorth = company.cash + 0 + portfolioValue - (company.totalDebt ?? 0);
    company.bankruptcyCause = buildSharePriceBankruptcyCause(company, state, dailyCosts, isBitcoinStandard, snapshot);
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

    const narrative = company.bankruptcyCause?.description ?? `${company.name} has gone bankrupt.`;
    appendEvent(state, {
        id: uuidv4(),
        type: 'company_bankrupt',
        timestamp: new Date(state.currentDate),
        title: 'Company Bankrupt',
        description: `${company.name} has gone bankrupt. ${narrative}`,
        companyId: company.id,
        companyName: company.name,
        data: {
            bankruptcyCauseType: company.bankruptcyCause?.type,
            mechanism: company.bankruptcyCause?.details?.mechanism
        }
    });
}
