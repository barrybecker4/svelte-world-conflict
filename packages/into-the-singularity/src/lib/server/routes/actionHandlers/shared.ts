import { deserializeGameState } from '#lib/game/state/gameStateDeserializer.js';
import { calculatePortfolioValue } from '#lib/game/market/investments.js';
import { appendBankruptEvent } from '#lib/server/game/lifecycle/companyBankruptcy.js';
import { clearCompanyEmployees } from '#lib/game/company/clearCompanyEmployees.js';
import type { Company, GameRecord } from '#lib/game/types.js';

export function ensureDeserialized(game: GameRecord): void {
    const gameState = game.gameState;
    if (!gameState) return;
    if (!(gameState.timeControl?.playerVotes instanceof Map)) {
        game.gameState = deserializeGameState(gameState);
    }
    const state = game.gameState!;
    if (!(state.companies instanceof Map)) {
        state.companies = new Map(Object.entries(state.companies || {}));
    }
}

export function findCompanyByPlayerId(game: GameRecord, playerId: string): Company | null {
    const companyValues = game.gameState!.companies!.values();
    for (const company of companyValues) {
        if (company.founderId === playerId) return company;
    }
    return null;
}

export function refreshCompanyNetWorth(game: GameRecord, company: Company): void {
    const state = game.gameState!;
    const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
    company.netWorth = company.cash + company.valuation + portfolioValue - (company.totalDebt ?? 0);
}

function removeTimeVoteAndAppendBankruptEvent(company: Company, game: GameRecord): void {
    const gameState = game.gameState!;
    if (!gameState.timeControl?.removePlayerVote) {
        const deserialized = deserializeGameState(gameState);
        game.gameState = deserialized;
        deserialized.timeControl.removePlayerVote(company.founderId);
    } else {
        gameState.timeControl.removePlayerVote(company.founderId);
    }
    company.timeVote = 0;
    const state = game.gameState!;
    const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
    company.netWorth = company.cash + portfolioValue - (company.totalDebt ?? 0);
    if (!state.eventLog) state.eventLog = [];
    appendBankruptEvent(state, company);
}

export function declareCompanyBankrupt(company: Company, game: GameRecord, cause: Company['bankruptcyCause']): void {
    company.status = 'bankrupt';
    company.valuation = 0;
    company.sharePrice = 0;
    company.bankruptcyCause = cause;
    clearCompanyEmployees(company);
    removeTimeVoteAndAppendBankruptEvent(company, game);
}
