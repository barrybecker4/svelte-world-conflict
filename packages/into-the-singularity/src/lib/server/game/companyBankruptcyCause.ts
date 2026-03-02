/**
 * Determine cause of company bankruptcy for player feedback.
 * Extracted from CompanyUpdater for single responsibility and ~50 line target.
 */

import type { GameState, Company, BankruptcyCause, DailyCosts } from '$lib/game/types';

function isEventWithinDays(eventTimestamp: Date | string, currentDate: Date, days: number): boolean {
    const eventDate = new Date(eventTimestamp);
    const currentTime = currentDate.getTime();
    const eventTime = eventDate.getTime();
    const daysDiff = (currentTime - eventTime) / (1000 * 60 * 60 * 24);
    return daysDiff <= days;
}

function findRecentBlackSwanCause(state: GameState): BankruptcyCause | null {
    const eventLog = state.eventLog;
    const currentDate = state.currentDate;
    const filtered = eventLog.filter(
        e =>
            isEventWithinDays(e.timestamp, currentDate, 7) &&
            (e.type === 'black_swan' || (e.severity != null && e.severity >= 4))
    );
    const recentBlackSwan = filtered.slice(-3);
    if (recentBlackSwan.length === 0) return null;
    const lastEvent = recentBlackSwan[recentBlackSwan.length - 1];
    return {
        type: 'macro_event',
        description: `Your company's market valuation fell to zero. Even with cash on hand, the market viewed the company as worthless due to a major economic event: ${lastEvent.title}. ${lastEvent.description}`,
        details: { eventName: lastEvent.title, eventType: lastEvent.type }
    };
}

function findRecentMacroChangeCause(state: GameState): BankruptcyCause | null {
    const eventLog = state.eventLog;
    const currentDate = state.currentDate;
    const filtered = eventLog.filter(
        e => isEventWithinDays(e.timestamp, currentDate, 7) && e.type === 'monetary_standard_change'
    );
    const recentMacro = filtered.slice(-1);
    if (recentMacro.length === 0) return null;
    const event = recentMacro[0];
    return {
        type: 'macro_event',
        description: `Your company's market valuation fell to zero. Even with cash on hand, the market viewed the company as worthless due to a macroeconomic change: ${event.title}. ${event.description}`,
        details: { eventName: event.title, eventType: event.type }
    };
}

function findRecentMacroEventCause(state: GameState): BankruptcyCause | null {
    const blackSwanCause = findRecentBlackSwanCause(state);
    if (blackSwanCause != null) return blackSwanCause;
    return findRecentMacroChangeCause(state);
}

function checkPlayerActionCause(
    company: Company,
    dailyRevenue: number,
    dailyCosts: DailyCosts
): BankruptcyCause | null {
    const costRevenueRatio = dailyCosts.total / (dailyRevenue || 1);
    if (costRevenueRatio <= 1.5) {
        const trailingDaily = company.trailingAnnualRevenue / 365;
        const lowRevenue = dailyRevenue < trailingDaily * 0.3;
        const lowQuality = company.productQuality < 30 || company.brandStrength < 30;
        if (lowRevenue && lowQuality) {
            return {
                type: 'player_action',
                description: `Your company's market valuation fell to zero. Even with cash on hand, the market viewed the company as worthless due to declining revenue. Your low product quality (${company.productQuality.toFixed(1)}) and brand strength (${company.brandStrength.toFixed(1)}) caused customers to abandon your products.`,
                details: { actionType: 'insufficient_investment' }
            };
        }
        return null;
    }

    const highCostCategories: string[] = [];
    if (dailyCosts.payroll > dailyRevenue * 0.5) highCostCategories.push('excessive payroll');
    if (dailyCosts.aiServices > dailyRevenue * 0.3) highCostCategories.push('high AI service costs');
    if (dailyCosts.debtService > dailyRevenue * 0.2) highCostCategories.push('heavy debt burden');
    const fixedCosts =
        dailyCosts.payroll + dailyCosts.aiServices + dailyCosts.infrastructure + dailyCosts.debtService;
    const discretionarySpend = dailyCosts.total - fixedCosts;
    if (discretionarySpend > dailyRevenue * 0.4) {
        highCostCategories.push('high discretionary spending');
    }
    if (highCostCategories.length === 0) return null;

    const categoriesText = highCostCategories.join(', ');
    return {
        type: 'player_action',
        description: `Your company's market valuation fell to zero. Even with cash on hand, the market viewed the company as worthless because unsustainable costs exceeded revenue. Your budget allocations led to ${categoriesText}.`,
        details: { actionType: 'budget_allocation' }
    };
}

function checkOtherPlayerActionCause(company: Company, state: GameState): BankruptcyCause | null {
    const proposals = state.proposals;
    const proposalValues = Array.from(proposals.values());
    const recentProposals = proposalValues.filter(
        p =>
            isEventWithinDays(p.createdAt, state.currentDate, 7) &&
            (p.fromPlayerId === company.founderId || p.toPlayerId === company.founderId)
    );
    if (recentProposals.length === 0) return null;

    const latest = recentProposals[recentProposals.length - 1];
    const otherPlayerId =
        latest.fromPlayerId === company.founderId ? latest.toPlayerId : latest.fromPlayerId;
    const companies = state.companies;
    const companyValues = Array.from(companies.values());
    const otherCompany = companyValues.find(c => c.founderId === otherPlayerId);
    if (!otherCompany) return null;

    return {
        type: 'other_player_action',
        description: `Your company's market valuation fell to zero. Even with cash on hand, the market viewed the company as worthless following a business proposal from ${otherCompany.name}. The proposal may have disrupted your operations or market position.`,
        details: { actionType: 'proposal', playerName: otherCompany.name }
    };
}

const DEFAULT_MARKET_FORCES_CAUSE: BankruptcyCause = {
    type: 'market_forces',
    description:
        "Your company's market valuation fell to zero. Even with cash on hand, the market viewed the company as worthless due to market forces. Revenue declined while costs remained high. This could be due to increased competition, changing market conditions, or natural business cycles.",
    details: {}
};

/**
 * Determine the cause of bankruptcy for player-facing messaging.
 */
export function determineBankruptcyCause(
    company: Company,
    state: GameState,
    _previousValuation: number,
    _rawValuation: number,
    dailyRevenue: number,
    dailyCosts: DailyCosts
): BankruptcyCause {
    const macroCause = findRecentMacroEventCause(state);
    if (macroCause != null) return macroCause;
    const playerCause = checkPlayerActionCause(company, dailyRevenue, dailyCosts);
    if (playerCause != null) return playerCause;
    const otherPlayerCause = checkOtherPlayerActionCause(company, state);
    if (otherPlayerCause != null) return otherPlayerCause;
    return DEFAULT_MARKET_FORCES_CAUSE;
}
