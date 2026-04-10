import type { Company, GameState, ProposalTerms, AcquisitionImpactReport } from '../../types';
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

function companyNameByFounderId(gameState: GameState, founderId: string): string {
    for (const c of gameState.companies.values()) {
        if (c.founderId === founderId) return c.name;
    }
    return founderId;
}

function playerCompaniesToRecord(map: Map<string, number>): Record<string, number> {
    const o: Record<string, number> = {};
    for (const [k, v] of map) o[k] = v;
    return o;
}

function buildAcquisitionImpactReport(
    acquirer: Company,
    target: Company,
    gameState: GameState,
    before: {
        cash: number;
        humanEmployees: number;
        ai: { assistants: number; workers: number; managers: number; executives: number };
        stock_index: number;
        bond_index: number;
        gold: number;
        bitcoin: number;
        real_estate: number;
        playerCompanies: Record<string, number>;
        unlockedMilestones: Set<string>;
        unlockedPatents: Set<string>;
    }
): AcquisitionImpactReport {
    const afterCash = acquirer.cash;
    const afterHuman = acquirer.humanEmployees;
    const ai = acquirer.aiEmployees;
    const p = acquirer.portfolio;

    const rows = [
        {
            key: 'cash',
            label: 'Cash',
            previous: before.cash,
            delta: afterCash - before.cash,
            next: afterCash
        },
        {
            key: 'humanEmployees',
            label: 'Human employees',
            previous: before.humanEmployees,
            delta: afterHuman - before.humanEmployees,
            next: afterHuman
        },
        {
            key: 'ai_assistants',
            label: 'AI assistants',
            previous: before.ai.assistants,
            delta: ai.assistants - before.ai.assistants,
            next: ai.assistants
        },
        {
            key: 'ai_workers',
            label: 'AI workers',
            previous: before.ai.workers,
            delta: ai.workers - before.ai.workers,
            next: ai.workers
        },
        {
            key: 'ai_managers',
            label: 'AI managers',
            previous: before.ai.managers,
            delta: ai.managers - before.ai.managers,
            next: ai.managers
        },
        {
            key: 'ai_executives',
            label: 'AI executives',
            previous: before.ai.executives,
            delta: ai.executives - before.ai.executives,
            next: ai.executives
        },
        {
            key: 'stock_index',
            label: 'Stock index',
            previous: before.stock_index,
            delta: p.stock_index - before.stock_index,
            next: p.stock_index
        },
        {
            key: 'bond_index',
            label: 'Bond index',
            previous: before.bond_index,
            delta: p.bond_index - before.bond_index,
            next: p.bond_index
        },
        {
            key: 'gold',
            label: 'Gold',
            previous: before.gold,
            delta: p.gold - before.gold,
            next: p.gold
        },
        {
            key: 'bitcoin',
            label: 'Bitcoin',
            previous: before.bitcoin,
            delta: p.bitcoin - before.bitcoin,
            next: p.bitcoin
        },
        {
            key: 'real_estate',
            label: 'Real estate index',
            previous: before.real_estate,
            delta: p.real_estate - before.real_estate,
            next: p.real_estate
        }
    ];

    const afterPc = playerCompaniesToRecord(acquirer.portfolio.player_companies);
    const allFounderIds = new Set([...Object.keys(before.playerCompanies), ...Object.keys(afterPc)]);
    const stakeRows: AcquisitionImpactReport['stakeRows'] = [];
    for (const founderId of allFounderIds) {
        const prev = before.playerCompanies[founderId] ?? 0;
        const next = afterPc[founderId] ?? 0;
        const delta = next - prev;
        if (delta === 0) continue;
        stakeRows.push({
            founderId,
            companyName: companyNameByFounderId(gameState, founderId),
            previous: prev,
            delta,
            next
        });
    }
    stakeRows.sort((a, b) => a.companyName.localeCompare(b.companyName));

    const milestonesGained = target.techState.unlockedMilestones.filter(m => !before.unlockedMilestones.has(m)).length;
    const patentsGained = (target.techState.unlockedPatents ?? []).filter(
        p => !before.unlockedPatents.has(p)
    ).length;

    return {
        targetCompanyId: target.id,
        targetCompanyName: target.name,
        rows,
        stakeRows,
        milestonesGained,
        patentsGained
    };
}

export function executeAcquisition(
    acquirer: Company,
    target: Company,
    terms: ProposalTerms,
    gameState: GameState
): AcquisitionImpactReport {
    const before = {
        cash: acquirer.cash,
        humanEmployees: acquirer.humanEmployees,
        ai: {
            assistants: acquirer.aiEmployees.assistants,
            workers: acquirer.aiEmployees.workers,
            managers: acquirer.aiEmployees.managers,
            executives: acquirer.aiEmployees.executives
        },
        stock_index: acquirer.portfolio.stock_index,
        bond_index: acquirer.portfolio.bond_index,
        gold: acquirer.portfolio.gold,
        bitcoin: acquirer.portfolio.bitcoin,
        real_estate: acquirer.portfolio.real_estate,
        playerCompanies: playerCompaniesToRecord(acquirer.portfolio.player_companies),
        unlockedMilestones: new Set(acquirer.techState.unlockedMilestones),
        unlockedPatents: new Set(acquirer.techState.unlockedPatents ?? [])
    };

    applyAcquisitionPayment(acquirer, target, terms);
    mergeCompaniesInto(acquirer, target, gameState);
    target.status = 'acquired';
    target.acquiredByCompanyId = acquirer.id;

    return buildAcquisitionImpactReport(acquirer, target, gameState, before);
}
