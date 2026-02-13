// Proposal execution logic

import { v4 as uuidv4 } from 'uuid';
import type { Proposal, ProposalTerms, Company, GameState, TradeItem } from '../types';
import { addDays } from '../utils/dateUtils';
import { getCompanyByFounderId } from '../utils/companyUtils';

/**
 * Execute an accepted proposal
 */
export function executeProposal(proposal: Proposal, gameState: GameState): void {
    const fromCompany = getCompanyByFounderId(gameState.companies, proposal.fromPlayerId);
    const toCompany = getCompanyByFounderId(gameState.companies, proposal.toPlayerId);

    if (!fromCompany || !toCompany) {
        throw new Error(`Cannot execute proposal: companies not found for players ${proposal.fromPlayerId}, ${proposal.toPlayerId}`);
    }

    switch (proposal.type) {
        case 'acquisition':
            executeAcquisition(fromCompany, toCompany, proposal.terms, gameState);
            break;
        case 'stake_purchase':
            executeStakePurchase(fromCompany, toCompany, proposal.terms, gameState);
            break;
        case 'alliance':
            executeAlliance(fromCompany, toCompany, proposal.terms, gameState);
            break;
        case 'trade':
            executeTrade(fromCompany, toCompany, proposal.terms, gameState);
            break;
        case 'patent_license':
            executePatentLicense(fromCompany, toCompany, proposal.terms, gameState);
            break;
        case 'cross_license':
            executeCrossLicense(fromCompany, toCompany, proposal.terms, gameState);
            break;
        case 'business_unit_sale':
            executeBusinessUnitSale(fromCompany, toCompany, proposal.terms, gameState);
            break;
    }
}

/**
 * Execute an acquisition
 */
function executeAcquisition(
    acquirer: Company,
    target: Company,
    terms: ProposalTerms,
    gameState: GameState
): void {
    const price = terms.acquisitionPrice || 0;
    const stockPortion = price * (terms.stockVsCash || 0);
    const cashPortion = price - stockPortion;

    // Transfer cash
    if (cashPortion > 0) {
        if (acquirer.cash < cashPortion) {
            throw new Error('Acquirer does not have enough cash');
        }
        acquirer.cash -= cashPortion;
    }

    // Issue new shares if stock portion
    if (stockPortion > 0) {
        const newShares = stockPortion / acquirer.sharePrice;
        // Store ownership in portfolio (simplified)
        const currentShares = acquirer.portfolio.player_companies.get(target.id) || 0;
        acquirer.portfolio.player_companies.set(target.id, currentShares + newShares);
    }

    // Merge companies
    acquirer.humanEmployees += target.humanEmployees;
    acquirer.aiEmployees.assistants += target.aiEmployees.assistants;
    acquirer.aiEmployees.workers += target.aiEmployees.workers;
    acquirer.aiEmployees.managers += target.aiEmployees.managers;
    acquirer.aiEmployees.executives += target.aiEmployees.executives;
    acquirer.cash += target.cash;

    // Merge portfolios
    for (const [asset, amount] of target.portfolio.player_companies) {
        const current = acquirer.portfolio.player_companies.get(asset) || 0;
        acquirer.portfolio.player_companies.set(asset, current + amount);
    }
    acquirer.portfolio.stock_index += target.portfolio.stock_index;
    acquirer.portfolio.bond_index += target.portfolio.bond_index;
    acquirer.portfolio.gold += target.portfolio.gold;
    acquirer.portfolio.bitcoin += target.portfolio.bitcoin;
    acquirer.portfolio.real_estate += target.portfolio.real_estate;

    // Transfer tech progress
    for (const [milestone, progress] of target.techState.milestoneProgress) {
        const current = acquirer.techState.milestoneProgress.get(milestone) || 0;
        acquirer.techState.milestoneProgress.set(milestone, Math.max(current, progress));
    }

    // Update unlocked milestones
    for (const milestone of target.techState.unlockedMilestones) {
        if (!acquirer.techState.unlockedMilestones.includes(milestone)) {
            acquirer.techState.unlockedMilestones.push(milestone);
        }
    }
    // Update unlocked patents
    for (const patentId of target.techState.unlockedPatents ?? []) {
        if (!(acquirer.techState.unlockedPatents ?? []).includes(patentId)) {
            acquirer.techState.unlockedPatents = acquirer.techState.unlockedPatents ?? [];
            acquirer.techState.unlockedPatents.push(patentId);
        }
    }

    // Eliminate target
    target.status = 'acquired';
}

/**
 * Execute a stake purchase
 */
function executeStakePurchase(
    buyer: Company,
    target: Company,
    terms: ProposalTerms,
    gameState: GameState
): void {
    const sharesRequested = terms.sharesRequested || 0;
    const pricePerShare = terms.pricePerShare || target.sharePrice;
    const totalCost = sharesRequested * pricePerShare;

    if (buyer.cash < totalCost) {
        throw new Error('Buyer does not have enough cash');
    }

    buyer.cash -= totalCost;
    const currentShares = buyer.portfolio.player_companies.get(target.id) || 0;
    buyer.portfolio.player_companies.set(target.id, currentShares + sharesRequested);
}

/**
 * Execute an alliance
 */
function executeAlliance(
    fromCompany: Company,
    toCompany: Company,
    terms: ProposalTerms,
    gameState: GameState
): void {
    // Alliances are tracked in gameState.alliances
    // Simplified implementation for Phase 4
    const alliance = {
        id: uuidv4(),
        members: [fromCompany.id, toCompany.id],
        createdAt: new Date(gameState.currentDate),
        expiresAt: terms.allianceDuration
            ? addDays(new Date(gameState.currentDate), terms.allianceDuration)
            : null,
        sharedResearch: terms.sharedResearch || false,
        nonAggression: terms.nonAggression || false,
        tradeBenefits: terms.tradeBenefits || false
    };

    gameState.alliances.push(alliance);
}

/**
 * Execute a trade
 */
function executeTrade(
    fromCompany: Company,
    toCompany: Company,
    terms: ProposalTerms,
    gameState: GameState
): void {
    // Transfer items from fromCompany to toCompany
    if (terms.offering) {
        for (const item of terms.offering) {
            transferItem(item, fromCompany, toCompany);
        }
    }

    // Transfer items from toCompany to fromCompany
    if (terms.requesting) {
        for (const item of terms.requesting) {
            transferItem(item, toCompany, fromCompany);
        }
    }
}

/**
 * Grant licensee access to licensor's milestones (licensor keeps ownership).
 * Optional one-time licenseFee from licensee to licensor.
 */
function executePatentLicense(
    licensor: Company,
    licensee: Company,
    terms: ProposalTerms,
    gameState: GameState
): void {
    const milestoneIds = terms.licensesFromInitiator || [];
    if (milestoneIds.length === 0) return;

    if (!licensee.techState.licensedMilestones) {
        licensee.techState.licensedMilestones = new Map();
    }
    const existing = licensee.techState.licensedMilestones.get(licensor.id) || [];
    for (const id of milestoneIds) {
        if (!existing.includes(id)) existing.push(id);
    }
    licensee.techState.licensedMilestones.set(licensor.id, existing);

    const fee = terms.licenseFee || 0;
    if (fee > 0 && licensee.cash >= fee) {
        licensee.cash -= fee;
        licensor.cash += fee;
    }
}

/**
 * Each side grants the other a license to use specified milestones.
 * Optional licenseFee (net from one side to the other) or crossLicense (no fee).
 */
function executeCrossLicense(
    fromCompany: Company,
    toCompany: Company,
    terms: ProposalTerms,
    gameState: GameState
): void {
    const fromLicenses = terms.licensesFromInitiator || [];
    const toLicenses = terms.licensesFromRecipient || [];

    if (!toCompany.techState.licensedMilestones) {
        toCompany.techState.licensedMilestones = new Map();
    }
    const toExisting = toCompany.techState.licensedMilestones.get(fromCompany.id) || [];
    for (const id of fromLicenses) {
        if (!toExisting.includes(id)) toExisting.push(id);
    }
    toCompany.techState.licensedMilestones.set(fromCompany.id, toExisting);

    if (!fromCompany.techState.licensedMilestones) {
        fromCompany.techState.licensedMilestones = new Map();
    }
    const fromExisting = fromCompany.techState.licensedMilestones.get(toCompany.id) || [];
    for (const id of toLicenses) {
        if (!fromExisting.includes(id)) fromExisting.push(id);
    }
    fromCompany.techState.licensedMilestones.set(toCompany.id, fromExisting);

    const fee = terms.licenseFee || 0;
    if (fee > 0) {
        if (fee > 0 && toCompany.cash >= fee) {
            toCompany.cash -= fee;
            fromCompany.cash += fee;
        }
    }
}

/**
 * One-time sale: buyer pays seller; seller's revenue (and optionally workforce) reduced by share.
 */
function executeBusinessUnitSale(
    buyer: Company,
    seller: Company,
    terms: ProposalTerms,
    gameState: GameState
): void {
    const price = terms.businessUnitPrice || 0;
    const revenueShare = Math.min(100, Math.max(0, terms.revenueSharePercent || 0));
    const workforceShare = Math.min(100, Math.max(0, terms.workforceSharePercent || 0));

    if (buyer.cash < price) {
        throw new Error('Buyer does not have enough cash for business unit purchase');
    }

    buyer.cash -= price;
    seller.cash += price;

    if (revenueShare > 0) {
        const factor = 1 - revenueShare / 100;
        seller.trailingAnnualRevenue = Math.max(0, seller.trailingAnnualRevenue * factor);
        if (seller.dailyRevenue > 0) seller.dailyRevenue *= factor;
        if (seller.weeklyRevenue > 0) seller.weeklyRevenue *= factor;
    }

    if (workforceShare > 0) {
        const factor = 1 - workforceShare / 100;
        seller.humanEmployees = Math.floor(seller.humanEmployees * factor);
        seller.aiEmployees.assistants = Math.floor(seller.aiEmployees.assistants * factor);
        seller.aiEmployees.workers = Math.floor(seller.aiEmployees.workers * factor);
        seller.aiEmployees.managers = Math.floor(seller.aiEmployees.managers * factor);
        seller.aiEmployees.executives = Math.floor(seller.aiEmployees.executives * factor);
        seller.humanWorkforce.count = seller.humanEmployees;
    }
}

/**
 * Transfer a trade item between companies
 */
function transferItem(item: TradeItem, from: Company, to: Company): void {
    switch (item.type) {
        case 'cash':
            if (from.cash < item.amount) {
                throw new Error('Insufficient cash for trade transfer');
            }
            from.cash -= item.amount;
            to.cash += item.amount;
            break;
        case 'bitcoin':
            if (from.portfolio.bitcoin < item.amount) {
                throw new Error('Insufficient bitcoin for trade transfer');
            }
            from.portfolio.bitcoin -= item.amount;
            to.portfolio.bitcoin += item.amount;
            break;
        case 'shares':
            if (!item.playerId) {
                throw new Error('Share transfer requires playerId');
            }
            const current = from.portfolio.player_companies.get(item.playerId) || 0;
            if (current < item.amount) {
                throw new Error('Insufficient shares for trade transfer');
            }
            from.portfolio.player_companies.set(item.playerId, current - item.amount);
            const toCurrent = to.portfolio.player_companies.get(item.playerId) || 0;
            to.portfolio.player_companies.set(item.playerId, toCurrent + item.amount);
            break;
        case 'asset':
            throw new Error('Asset transfers not implemented');
    }
}
