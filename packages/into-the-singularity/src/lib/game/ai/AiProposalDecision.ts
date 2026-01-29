/**
 * AI decision logic for responding to proposals.
 * Uses valuation helpers to accept, decline, or counter.
 */

import type { GameState, Proposal, ProposalTerms, Company } from '../types';
import { calculateValuation, suggestedLicenseValue, suggestedBusinessUnitValue } from '../formulas';
import { SHARES_OUTSTANDING } from '../constants/gameConstants';

const FAIR_VALUE_THRESHOLD = 0.8;

export interface AiProposalResponse {
    response: 'accept' | 'decline' | 'counter';
    counterTerms?: ProposalTerms;
}

/**
 * Evaluate a proposal for the AI (recipient) and decide accept, decline, or counter.
 * aiCompanyId is the recipient company (the AI's company).
 */
export function evaluateProposalForAI(
    proposal: Proposal,
    gameState: GameState,
    aiCompanyId: string
): AiProposalResponse {
    const aiCompany = gameState.companies.get(aiCompanyId);
    const fromCompany = gameState.companies.get(proposal.fromPlayerId);
    if (!aiCompany || !fromCompany) {
        return { response: 'decline' };
    }

    const macro = gameState.macro;

    switch (proposal.type) {
        case 'acquisition':
            return evaluateAcquisition(proposal, aiCompany, fromCompany, macro);
        case 'stake_purchase':
            return evaluateStakePurchase(proposal, aiCompany, fromCompany, macro);
        case 'alliance':
            return { response: 'accept' };
        case 'joint_venture':
            return { response: 'decline' };
        case 'trade':
            return evaluateTrade(proposal, aiCompany, fromCompany, macro);
        case 'patent_license':
            return evaluatePatentLicense(proposal, aiCompany, fromCompany, macro);
        case 'cross_license':
            return evaluateCrossLicense(proposal, aiCompany, fromCompany, macro);
        case 'business_unit_sale':
            return evaluateBusinessUnitSale(proposal, aiCompany, fromCompany, macro);
        default:
            return { response: 'decline' };
    }
}

function evaluateAcquisition(
    proposal: Proposal,
    target: Company,
    acquirer: Company,
    macro: GameState['macro']
): AiProposalResponse {
    const fairValue = calculateValuation(target, macro);
    const offer = proposal.terms.acquisitionPrice ?? 0;
    if (offer >= fairValue * FAIR_VALUE_THRESHOLD) {
        return { response: 'accept' };
    }
    return { response: 'decline' };
}

function evaluateStakePurchase(
    proposal: Proposal,
    target: Company,
    buyer: Company,
    macro: GameState['macro']
): AiProposalResponse {
    const shares = proposal.terms.sharesRequested ?? 0;
    const pricePerShare = proposal.terms.pricePerShare ?? target.sharePrice;
    const offerTotal = shares * pricePerShare;
    const fairValue = (shares / SHARES_OUTSTANDING) * calculateValuation(target, macro);
    if (offerTotal >= fairValue * FAIR_VALUE_THRESHOLD) {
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
    macro: GameState['macro']
): AiProposalResponse {
    const milestoneIds = proposal.terms.licensesFromInitiator ?? [];
    let totalSuggested = 0;
    for (const id of milestoneIds) {
        totalSuggested += suggestedLicenseValue(id, licensor, macro);
    }
    const fee = proposal.terms.licenseFee ?? 0;
    if (fee <= totalSuggested * (1 / FAIR_VALUE_THRESHOLD)) {
        return { response: 'accept' };
    }
    return { response: 'decline' };
}

function evaluateCrossLicense(
    proposal: Proposal,
    aiCompany: Company,
    fromCompany: Company,
    macro: GameState['macro']
): AiProposalResponse {
    const fromIds = proposal.terms.licensesFromInitiator ?? [];
    const toIds = proposal.terms.licensesFromRecipient ?? [];
    let valueToAi = 0;
    for (const id of fromIds) {
        valueToAi += suggestedLicenseValue(id, fromCompany, macro);
    }
    let valueFromAi = 0;
    for (const id of toIds) {
        valueFromAi += suggestedLicenseValue(id, aiCompany, macro);
    }
    const fee = proposal.terms.licenseFee ?? 0;
    if (valueToAi >= valueFromAi * FAIR_VALUE_THRESHOLD && fee <= (valueToAi - valueFromAi) * 1.2) {
        return { response: 'accept' };
    }
    return { response: 'decline' };
}

function evaluateBusinessUnitSale(
    proposal: Proposal,
    seller: Company,
    buyer: Company,
    macro: GameState['macro']
): AiProposalResponse {
    const revenueShare = proposal.terms.revenueSharePercent ?? 0;
    const price = proposal.terms.businessUnitPrice ?? 0;
    const suggested = suggestedBusinessUnitValue(revenueShare, seller, macro);
    if (price >= suggested * FAIR_VALUE_THRESHOLD) {
        return { response: 'accept' };
    }
    return { response: 'decline' };
}
