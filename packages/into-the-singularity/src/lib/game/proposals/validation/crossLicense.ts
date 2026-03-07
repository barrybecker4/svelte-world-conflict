import type { Company, ProposalTerms } from '../../types';
import { getCrossLicenseFeeFromInitiator, getCrossLicenseFeeFromRecipient } from '../proposalUtils';
import { validateLicensableIdList } from './licenseHelpers';

export function validateCrossLicense(
    terms: ProposalTerms,
    from: Company,
    to: Company
): string | null {
    const fromIds = terms.licensesFromInitiator ?? [];
    const toIds = terms.licensesFromRecipient ?? [];
    if (fromIds.length === 0 && toIds.length === 0) {
        return 'Cross-license must include at least one patent or milestone from either side';
    }
    const errFrom = validateLicensableIdList(from, fromIds, 'Initiator', 'Duplicate item in initiator license list');
    if (errFrom) return errFrom;
    const errTo = validateLicensableIdList(to, toIds, 'Recipient', 'Duplicate item in recipient license list');
    if (errTo) return errTo;
    const initiatorFee = getCrossLicenseFeeFromInitiator(terms);
    const recipientFee = getCrossLicenseFeeFromRecipient(terms);
    if (initiatorFee < 0 || recipientFee < 0) return 'Cross-license fee cannot be negative';
    if (initiatorFee > 0 && from.cash < initiatorFee) {
        return 'You do not have enough cash for your fee contribution';
    }
    if (recipientFee > 0 && to.cash < recipientFee) {
        return 'Recipient does not have enough cash for their fee contribution';
    }
    return null;
}
