import type { AiDifficulty, Company, GameState, Proposal, ProposalTerms } from '#lib/game/types.js';
import { calculateValuation, suggestedBusinessUnitValue, suggestedLicensableValue } from '#lib/game/company/formulas.js';
import { SHARES_OUTSTANDING } from '#lib/game/constants/gameConstants.js';
import { getCrossLicenseFeeFromInitiator, getCrossLicenseFeeFromRecipient } from '#lib/game/proposals/proposalUtils.js';
import { isTradeFairForRecipient } from './tradeValuation';

const THRESHOLDS: Record<AiDifficulty, number> = {
    easy: 0.6,
    medium: 0.8,
    hard: 0.95
};

export interface AiProposalResponse {
    response: 'accept' | 'decline';
}

function getThreshold(difficulty: AiDifficulty): number {
    return THRESHOLDS[difficulty] ?? THRESHOLDS.medium;
}

/** AI licensee: max acceptable fee scales as suggestedTotal * (1/threshold); hard uses a looser cap than THRESHOLDS.hard. */
function getPatentLicenseFeeThreshold(difficulty: AiDifficulty): number {
    if (difficulty === 'hard') return 0.9;
    return getThreshold(difficulty);
}

function getCrossLicenseFairnessThreshold(difficulty: AiDifficulty): number {
    /** Hard only: below medium (0.8) so inbound cross-licenses can clear slightly asymmetric splits. */
    if (difficulty === 'hard') return 0.79;
    return getThreshold(difficulty);
}

function getAcquisitionDecision(
    proposal: Proposal,
    target: Company,
    macro: GameState['macro'],
    threshold: number
): AiProposalResponse {
    const fairValue = calculateValuation(target, macro);
    const offerAmount = proposal.terms.acquisitionPrice ?? 0;
    if (offerAmount >= fairValue * threshold) return { response: 'accept' };
    return { response: 'decline' };
}

function getStakePurchaseDecision(
    proposal: Proposal,
    target: Company,
    macro: GameState['macro'],
    threshold: number
): AiProposalResponse {
    const sharesRequested = proposal.terms.sharesRequested ?? 0;
    const pricePerShare = proposal.terms.pricePerShare ?? target.sharePrice;
    const offerTotal = sharesRequested * pricePerShare;
    const sharesOutstanding = target.sharesOutstanding || SHARES_OUTSTANDING;
    const fairValue = (sharesRequested / sharesOutstanding) * calculateValuation(target, macro);
    if (offerTotal >= fairValue * threshold) return { response: 'accept' };
    return { response: 'decline' };
}

function getTradeDecision(
    proposal: Proposal,
    state: GameState,
    threshold: number,
    difficulty: AiDifficulty
): AiProposalResponse {
    const effectiveThreshold = difficulty === 'hard' ? threshold * 0.75 : threshold;
    if (isTradeFairForRecipient(proposal.terms.offering, proposal.terms.requesting, state, effectiveThreshold)) {
        return { response: 'accept' };
    }

    return { response: 'decline' };
}

function getAllianceDecision(ai: Company, from: Company, difficulty: AiDifficulty): AiProposalResponse {
    const aiW = Math.max(1, ai.netWorth ?? 0);
    const fromW = Math.max(0, from.netWorth ?? 0);
    if (fromW > aiW * 2.5 && difficulty !== 'hard') {
        return { response: 'decline' };
    }
    if (fromW > aiW * 4) {
        return { response: 'decline' };
    }
    return { response: 'accept' };
}

function getPatentLicenseSuggestedTotal(ids: string[], licensor: Company, licensee: Company): number {
    return ids.reduce((total, id) => {
        return total + suggestedLicensableValue(id, licensor, licensee);
    }, 0);
}

function getPatentLicenseDecision(
    proposal: Proposal,
    licensee: Company,
    licensor: Company,
    difficulty: AiDifficulty
): AiProposalResponse {
    const suggestedTotal = getPatentLicenseSuggestedTotal(
        proposal.terms.licensesFromInitiator ?? [],
        licensor,
        licensee
    );
    const fee = proposal.terms.licenseFee ?? 0;
    const feeThreshold = getPatentLicenseFeeThreshold(difficulty);
    if (fee <= suggestedTotal * (1 / feeThreshold)) return { response: 'accept' };
    return { response: 'decline' };
}

function getCrossLicenseDecision(
    proposal: Proposal,
    aiCompany: Company,
    fromCompany: Company,
    difficulty: AiDifficulty
): AiProposalResponse {
    const valueToAi = getPatentLicenseSuggestedTotal(
        proposal.terms.licensesFromInitiator ?? [],
        fromCompany,
        aiCompany
    );
    const valueFromAi = getPatentLicenseSuggestedTotal(
        proposal.terms.licensesFromRecipient ?? [],
        aiCompany,
        fromCompany
    );
    const totalToAi = valueToAi + getCrossLicenseFeeFromInitiator(proposal.terms);
    const totalFromAi = valueFromAi + getCrossLicenseFeeFromRecipient(proposal.terms);
    const fairnessThreshold = getCrossLicenseFairnessThreshold(difficulty);
    const isFairExchange = totalToAi >= totalFromAi * fairnessThreshold;

    if (!isFairExchange) return { response: 'decline' };
    return { response: 'accept' };
}

function getBusinessUnitEffectiveShare(terms: ProposalTerms): number {
    const revenueShare = terms.revenueSharePercent ?? 0;
    const workforceShare = terms.workforceSharePercent ?? 0;
    return Math.max(revenueShare, (revenueShare + workforceShare) / 2);
}

function getBusinessUnitSaleDecision(
    proposal: Proposal,
    seller: Company,
    macro: GameState['macro'],
    threshold: number
): AiProposalResponse {
    const effectiveShare = getBusinessUnitEffectiveShare(proposal.terms);
    const suggestedValue = suggestedBusinessUnitValue(effectiveShare, seller, macro);
    const price = proposal.terms.businessUnitPrice ?? 0;
    if (price >= suggestedValue * threshold) return { response: 'accept' };
    return { response: 'decline' };
}

export function evaluateProposalForAI(
    proposal: Proposal,
    gameState: GameState,
    aiCompanyId: string,
    difficulty: AiDifficulty = 'medium'
): AiProposalResponse {
    const aiCompany = gameState.companies.get(aiCompanyId);
    const fromCompany = gameState.companies.get(proposal.fromCompanyId);
    if (!aiCompany || !fromCompany) return { response: 'decline' };

    const threshold = getThreshold(difficulty);

    if (proposal.type === 'acquisition') {
        return getAcquisitionDecision(proposal, aiCompany, gameState.macro, threshold);
    }

    if (proposal.type === 'stake_purchase') {
        return getStakePurchaseDecision(proposal, aiCompany, gameState.macro, threshold);
    }

    if (proposal.type === 'alliance') {
        return getAllianceDecision(aiCompany, fromCompany, difficulty);
    }

    if (proposal.type === 'trade') {
        return getTradeDecision(proposal, gameState, threshold, difficulty);
    }

    if (proposal.type === 'patent_license') {
        return getPatentLicenseDecision(proposal, aiCompany, fromCompany, difficulty);
    }

    if (proposal.type === 'cross_license') {
        return getCrossLicenseDecision(proposal, aiCompany, fromCompany, difficulty);
    }

    if (proposal.type === 'business_unit_sale') {
        return getBusinessUnitSaleDecision(proposal, aiCompany, gameState.macro, threshold);
    }

    return { response: 'decline' };
}
