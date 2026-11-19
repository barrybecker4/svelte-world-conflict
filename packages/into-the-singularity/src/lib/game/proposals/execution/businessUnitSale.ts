import type { Company, GameState, ProposalTerms } from '../../types';
import { getMaxHumanEmployeesPerCompany } from '#lib/game/constants/gameConstants.js';

function applyRevenueShareReduction(seller: Company, revenueSharePercent: number): void {
    if (revenueSharePercent <= 0) return;
    const factor = 1 - revenueSharePercent / 100;
    seller.trailingAnnualRevenue = Math.max(0, seller.trailingAnnualRevenue * factor);
    if (seller.dailyRevenue > 0) seller.dailyRevenue *= factor;
    if (seller.weeklyRevenue > 0) seller.weeklyRevenue *= factor;
}

function applyWorkforceShareReduction(seller: Company, workforceSharePercent: number): void {
    if (workforceSharePercent <= 0) return;
    const factor = 1 - workforceSharePercent / 100;
    seller.humanEmployees = Math.floor(seller.humanEmployees * factor);
    seller.aiEmployees.assistants = Math.floor(seller.aiEmployees.assistants * factor);
    seller.aiEmployees.workers = Math.floor(seller.aiEmployees.workers * factor);
    seller.aiEmployees.managers = Math.floor(seller.aiEmployees.managers * factor);
    seller.aiEmployees.executives = Math.floor(seller.aiEmployees.executives * factor);
    seller.humanWorkforce.count = seller.humanEmployees;
}

export function executeBusinessUnitSale(
    buyer: Company,
    seller: Company,
    terms: ProposalTerms,
    gameState: GameState
): void {
    const price = terms.businessUnitPrice || 0;
    const revenueShare = Math.min(100, Math.max(0, terms.revenueSharePercent || 0));
    const workforceShare = Math.min(100, Math.max(0, terms.workforceSharePercent || 0));
    if (buyer.cash < price) throw new Error('Buyer does not have enough cash for business unit purchase');
    buyer.cash -= price;
    seller.cash += price;
    applyRevenueShareReduction(seller, revenueShare);
    applyWorkforceShareReduction(seller, workforceShare);
    const maxHuman = getMaxHumanEmployeesPerCompany(gameState.macro.globalPopulation);
    seller.humanEmployees = Math.min(seller.humanEmployees, maxHuman);
    seller.humanWorkforce.count = seller.humanEmployees;
}
