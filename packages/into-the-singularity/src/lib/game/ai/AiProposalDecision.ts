/**
 * AI decision logic for responding to proposals.
 * Uses valuation helpers to accept, decline, or counter.
 * Difficulty affects fairness thresholds: easy accepts more, hard accepts fewer.
 */

import type { GameState, Proposal, ProposalTerms, Company } from '../types';
import { getCompanyByFounderId } from '../utils/companyUtils';
import { calculateValuation, suggestedLicensableValue, suggestedBusinessUnitValue } from '../formulas';
import { SHARES_OUTSTANDING } from '../constants/gameConstants';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

const THRESHOLDS: Record<AiDifficulty, number> = {
    easy: 0.6,
    medium: 0.8,
    hard: 0.95
};

export interface AiProposalResponse {
    response: 'accept' | 'decline' | 'counter';
    counterTerms?: ProposalTerms;
}

function getThreshold(difficulty: AiDifficulty): number {
    return THRESHOLDS[difficulty] ?? THRESHOLDS.medium;
}

/**
 * Evaluate a proposal for the AI (recipient) and decide accept, decline, or counter.
 * aiCompanyId is the recipient company (the AI's company).
 * difficulty affects how strict the AI is: easy accepts more deals, hard accepts fewer.
 */
export function evaluateProposalForAI(
    proposal: Proposal,
    gameState: GameState,
    aiCompanyId: string,
    difficulty: AiDifficulty = 'medium'
): AiProposalResponse {
    const aiCompany = gameState.companies.get(aiCompanyId);
    const fromCompany = getCompanyByFounderId(gameState.companies, proposal.fromPlayerId);
    if (!aiCompany || !fromCompany) {
        return { response: 'decline' };
    }

    const macro = gameState.macro;
    const threshold = getThreshold(difficulty);

    switch (proposal.type) {
        case 'acquisition':
            return evaluateAcquisition(proposal, aiCompany, fromCompany, macro, threshold);
        case 'stake_purchase':
            return evaluateStakePurchase(proposal, aiCompany, fromCompany, macro, threshold);
        case 'alliance':
            return { response: 'accept' };
        case 'trade':
            return evaluateTrade(proposal, aiCompany, fromCompany, macro);
        case 'patent_license':
            return evaluatePatentLicense(proposal, aiCompany, fromCompany, macro, threshold);
        case 'cross_license':
            return evaluateCrossLicense(proposal, aiCompany, fromCompany, macro, threshold);
        case 'business_unit_sale':
            return evaluateBusinessUnitSale(proposal, aiCompany, fromCompany, macro, threshold);
        default:
            return { response: 'decline' };
    }
}

function evaluateAcquisition(
    proposal: Proposal,
    target: Company,
    acquirer: Company,
    macro: GameState['macro'],
    threshold: number
): AiProposalResponse {
    const fairValue = calculateValuation(target, macro);
    const offer = proposal.terms.acquisitionPrice ?? 0;
    if (offer >= fairValue * threshold) {
        return { response: 'accept' };
    }
    return { response: 'decline' };
}

function evaluateStakePurchase(
    proposal: Proposal,
    target: Company,
    buyer: Company,
    macro: GameState['macro'],
    threshold: number
): AiProposalResponse {
    const shares = proposal.terms.sharesRequested ?? 0;
    const pricePerShare = proposal.terms.pricePerShare ?? target.sharePrice;
    const offerTotal = shares * pricePerShare;
    const fairValue = (shares / SHARES_OUTSTANDING) * calculateValuation(target, macro);
    if (offerTotal >= fairValue * threshold) {
        return { response: 'accept' };
    }
    return { response: 'decline' };
}

function evaluateTrade(
    proposal: Proposal,
    aiCompany: Company,
    fromCompany: Company,
    macro: GameState['macro']
): AiProposalResponse {
    return { response: 'accept' };
}

function evaluatePatentLicense(
    proposal: Proposal,
    licensee: Company,
    licensor: Company,
    macro: GameState['macro'],
    threshold: number
): AiProposalResponse {
    const ids = proposal.terms.licensesFromInitiator ?? [];
    let totalSuggested = 0;
    for (const id of ids) {
        totalSuggested += suggestedLicensableValue(id, licensor, licensee, macro);
    }
    const fee = proposal.terms.licenseFee ?? 0;
    if (fee <= totalSuggested * (1 / threshold)) {
        return { response: 'accept' };
    }
    return { response: 'decline' };
}

function evaluateCrossLicense(
    proposal: Proposal,
    aiCompany: Company,
    fromCompany: Company,
    macro: GameState['macro'],
    threshold: number
): AiProposalResponse {
    const fromIds = proposal.terms.licensesFromInitiator ?? [];
    const toIds = proposal.terms.licensesFromRecipient ?? [];
    let valueToAi = 0;
    for (const id of fromIds) {
        valueToAi += suggestedLicensableValue(id, fromCompany, aiCompany, macro);
    }
    let valueFromAi = 0;
    for (const id of toIds) {
        valueFromAi += suggestedLicensableValue(id, aiCompany, fromCompany, macro);
    }
    const fee = proposal.terms.licenseFee ?? 0;
    if (valueToAi >= valueFromAi * threshold && fee <= (valueToAi - valueFromAi) * 1.2) {
        return { response: 'accept' };
    }
    return { response: 'decline' };
}

function evaluateBusinessUnitSale(
    proposal: Proposal,
    seller: Company,
    buyer: Company,
    macro: GameState['macro'],
    threshold: number
): AiProposalResponse {
    const revenueShare = proposal.terms.revenueSharePercent ?? 0;
    const price = proposal.terms.businessUnitPrice ?? 0;
    const suggested = suggestedBusinessUnitValue(revenueShare, seller, macro);
    if (price >= suggested * threshold) {
        return { response: 'accept' };
    }
    return { response: 'decline' };
}
