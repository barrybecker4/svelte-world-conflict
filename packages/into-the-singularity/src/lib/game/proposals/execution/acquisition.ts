import type { Company, GameState, ProposalTerms } from '../../types';
import { getMaxHumanEmployeesPerCompany } from '$lib/game/constants/gameConstants';
import { mergePortfoliosInto, mergeTechStateInto } from './mergeHelpers';

function applyAcquisitionPayment(acquirer: Company, target: Company, terms: ProposalTerms): void {
    const price = terms.acquisitionPrice || 0;
    const stockPortion = price * (terms.stockVsCash || 0);
    const cashPortion = price - stockPortion;
    if (cashPortion > 0) {
        if (acquirer.cash < cashPortion) throw new Error('Acquirer does not have enough cash');
        acquirer.cash -= cashPortion;
    }
    if (stockPortion > 0) {
        const newShares = stockPortion / acquirer.sharePrice;
        const currentShares = acquirer.portfolio.player_companies.get(target.founderId) || 0;
        acquirer.portfolio.player_companies.set(target.founderId, currentShares + newShares);
    }
}

function mergeCompaniesInto(acquirer: Company, target: Company, gameState: GameState): void {
    acquirer.humanEmployees += target.humanEmployees;
    acquirer.aiEmployees.assistants += target.aiEmployees.assistants;
    acquirer.aiEmployees.workers += target.aiEmployees.workers;
    acquirer.aiEmployees.managers += target.aiEmployees.managers;
    acquirer.aiEmployees.executives += target.aiEmployees.executives;
    acquirer.cash += target.cash;
    const maxHuman = getMaxHumanEmployeesPerCompany(gameState.macro.globalPopulation);
    acquirer.humanEmployees = Math.min(acquirer.humanEmployees, maxHuman);
    acquirer.humanWorkforce.count = acquirer.humanEmployees;
    mergePortfoliosInto(acquirer, target);
    mergeTechStateInto(acquirer, target);
}

export function executeAcquisition(
    acquirer: Company,
    target: Company,
    terms: ProposalTerms,
    gameState: GameState
): void {
    applyAcquisitionPayment(acquirer, target, terms);
    mergeCompaniesInto(acquirer, target, gameState);
    target.status = 'acquired';
    target.acquiredByCompanyId = acquirer.id;
}
