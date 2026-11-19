import type { Company } from '../../types';
import { clampPortfolioBitcoinExcludedReserve } from '#lib/game/company/btcSupplyAccounting.js';

export function addLicensedMilestones(licensee: Company, licensorId: string, milestoneIds: string[]): void {
    if (milestoneIds.length === 0) return;
    if (!licensee.techState.licensedMilestones) {
        licensee.techState.licensedMilestones = new Map();
    }
    const existing = licensee.techState.licensedMilestones.get(licensorId) || [];
    for (const id of milestoneIds) {
        if (!existing.includes(id)) existing.push(id);
    }
    licensee.techState.licensedMilestones.set(licensorId, existing);
}

export function mergePortfoliosInto(acquirer: Company, target: Company): void {
    for (const [asset, amount] of target.portfolio.player_companies) {
        const current = acquirer.portfolio.player_companies.get(asset) || 0;
        acquirer.portfolio.player_companies.set(asset, current + amount);
    }
    acquirer.portfolio.stock_index += target.portfolio.stock_index;
    acquirer.portfolio.bond_index += target.portfolio.bond_index;
    acquirer.portfolio.gold += target.portfolio.gold;
    acquirer.portfolio.bitcoin += target.portfolio.bitcoin;
    acquirer.portfolio.real_estate += target.portfolio.real_estate;
    acquirer.portfolioBtcExcludedFromInGameSupply =
        (acquirer.portfolioBtcExcludedFromInGameSupply ?? 0) + (target.portfolioBtcExcludedFromInGameSupply ?? 0);
    clampPortfolioBitcoinExcludedReserve(acquirer);
}

export function mergeTechStateInto(acquirer: Company, target: Company): void {
    for (const [milestone, progress] of target.techState.milestoneProgress) {
        const current = acquirer.techState.milestoneProgress.get(milestone) || 0;
        acquirer.techState.milestoneProgress.set(milestone, Math.max(current, progress));
    }
    for (const milestone of target.techState.unlockedMilestones) {
        if (!acquirer.techState.unlockedMilestones.includes(milestone)) {
            acquirer.techState.unlockedMilestones.push(milestone);
        }
    }
    for (const patentId of target.techState.unlockedPatents ?? []) {
        if (!(acquirer.techState.unlockedPatents ?? []).includes(patentId)) {
            acquirer.techState.unlockedPatents = acquirer.techState.unlockedPatents ?? [];
            acquirer.techState.unlockedPatents.push(patentId);
        }
    }
}
