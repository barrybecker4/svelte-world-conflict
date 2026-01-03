/**
 * Proposal and negotiation system
 */

import { v4 as uuidv4 } from 'uuid';
import type { Proposal, ProposalType, ProposalTerms, Company, GameState } from './types';
import { logger } from 'multiplayer-framework/shared';

/**
 * Create a new proposal
 */
export function createProposal(
    fromPlayerId: string,
    toPlayerId: string,
    type: ProposalType,
    terms: ProposalTerms,
    gameState: GameState
): Proposal {
    const proposal: Proposal = {
        id: uuidv4(),
        fromPlayerId,
        toPlayerId,
        type,
        terms,
        status: 'pending',
        createdAt: new Date(gameState.currentDate),
        expiresAt: addDays(new Date(gameState.currentDate), 7)
    };

    gameState.proposals.set(proposal.id, proposal);
    return proposal;
}

/**
 * Respond to a proposal
 */
export function respondToProposal(
    proposalId: string,
    response: 'accept' | 'decline' | 'counter',
    gameState: GameState,
    counterTerms?: ProposalTerms
): { success: boolean; error?: string; newProposalId?: string } {
    const proposal = gameState.proposals.get(proposalId);
    if (!proposal) {
        return { success: false, error: 'Proposal not found' };
    }

    if (proposal.status !== 'pending') {
        return { success: false, error: 'Proposal is no longer pending' };
    }

    // Check if expired
    if (new Date() > proposal.expiresAt) {
        proposal.status = 'expired';
        return { success: false, error: 'Proposal has expired' };
    }

    if (response === 'accept') {
        proposal.status = 'accepted';
        executeProposal(proposal, gameState);
        return { success: true };
    } else if (response === 'decline') {
        proposal.status = 'declined';
        return { success: true };
    } else if (response === 'counter' && counterTerms) {
        proposal.status = 'countered';
        // Create a counter-proposal
        const counterProposal = createProposal(
            proposal.toPlayerId,
            proposal.fromPlayerId,
            proposal.type,
            counterTerms,
            gameState
        );
        return { success: true, newProposalId: counterProposal.id };
    }

    return { success: false, error: 'Invalid response' };
}

/**
 * Execute an accepted proposal
 */
function executeProposal(proposal: Proposal, gameState: GameState): void {
    const fromCompany = gameState.companies.get(proposal.fromPlayerId);
    const toCompany = gameState.companies.get(proposal.toPlayerId);

    if (!fromCompany || !toCompany) {
        logger.error('Cannot execute proposal: companies not found');
        return;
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
        case 'joint_venture':
            // Joint ventures are more complex - simplified for Phase 4
            logger.warn('Joint ventures not yet implemented');
            break;
        case 'trade':
            executeTrade(fromCompany, toCompany, proposal.terms, gameState);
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
            logger.error('Acquirer does not have enough cash');
            return;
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
        logger.error('Buyer does not have enough cash');
        return;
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
 * Transfer a trade item between companies
 */
function transferItem(item: any, from: Company, to: Company): void {
    switch (item.type) {
        case 'cash':
            if (from.cash >= item.amount) {
                from.cash -= item.amount;
                to.cash += item.amount;
            }
            break;
        case 'bitcoin':
            if (from.portfolio.bitcoin >= item.amount) {
                from.portfolio.bitcoin -= item.amount;
                to.portfolio.bitcoin += item.amount;
            }
            break;
        case 'shares':
            if (item.playerId) {
                const current = from.portfolio.player_companies.get(item.playerId) || 0;
                if (current >= item.amount) {
                    from.portfolio.player_companies.set(item.playerId, current - item.amount);
                    const toCurrent = to.portfolio.player_companies.get(item.playerId) || 0;
                    to.portfolio.player_companies.set(item.playerId, toCurrent + item.amount);
                }
            }
            break;
        case 'asset':
            // Handle other assets (simplified)
            logger.warn('Asset transfers not fully implemented');
            break;
    }
}

/**
 * Add days to a date
 */
function addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
}

/**
 * Clean up expired proposals
 */
export function cleanupExpiredProposals(gameState: GameState): void {
    const now = new Date(gameState.currentDate);
    for (const [id, proposal] of gameState.proposals) {
        if (proposal.status === 'pending' && now > proposal.expiresAt) {
            proposal.status = 'expired';
        }
    }
}

