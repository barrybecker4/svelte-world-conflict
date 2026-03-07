import type { Company, GameState, ProposalTerms } from '../../types';
import { getCrossLicenseFeeFromInitiator, getCrossLicenseFeeFromRecipient } from '../proposalUtils';
import { addLicensedMilestones } from './mergeHelpers';

export function executePatentLicense(
    licensor: Company,
    licensee: Company,
    terms: ProposalTerms,
    _gameState: GameState
): void {
    const milestoneIds = terms.licensesFromInitiator || [];
    if (milestoneIds.length === 0) return;
    addLicensedMilestones(licensee, licensor.id, milestoneIds);
    const fee = terms.licenseFee || 0;
    if (fee > 0) {
        if (licensee.cash < fee) throw new Error('Licensee does not have enough cash for license fee');
        licensee.cash -= fee;
        licensor.cash += fee;
    }
}

export function executeCrossLicense(
    fromCompany: Company,
    toCompany: Company,
    terms: ProposalTerms,
    _gameState: GameState
): void {
    addLicensedMilestones(toCompany, fromCompany.id, terms.licensesFromInitiator || []);
    addLicensedMilestones(fromCompany, toCompany.id, terms.licensesFromRecipient || []);
    const initiatorFee = getCrossLicenseFeeFromInitiator(terms);
    const recipientFee = getCrossLicenseFeeFromRecipient(terms);
    if (initiatorFee > 0 && fromCompany.cash < initiatorFee) {
        throw new Error('Initiator does not have enough cash for cross-license fee');
    }
    if (recipientFee > 0 && toCompany.cash < recipientFee) {
        throw new Error('Recipient does not have enough cash for cross-license fee');
    }
    if (initiatorFee > 0) {
        fromCompany.cash -= initiatorFee;
        toCompany.cash += initiatorFee;
    }
    if (recipientFee > 0) {
        toCompany.cash -= recipientFee;
        fromCompany.cash += recipientFee;
    }
}
