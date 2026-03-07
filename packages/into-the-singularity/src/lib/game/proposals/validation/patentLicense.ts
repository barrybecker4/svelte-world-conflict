import type { Company, ProposalTerms } from '../../types';
import { validateLicensableIdList } from './licenseHelpers';

export function validatePatentLicense(
    terms: ProposalTerms,
    licensor: Company,
    licensee: Company
): string | null {
    const ids = terms.licensesFromInitiator ?? [];
    if (ids.length === 0) return 'At least one patent or milestone must be offered for license';
    const err = validateLicensableIdList(licensor, ids, 'Licensor', 'Duplicate item in license list');
    if (err) return err;
    const fee = terms.licenseFee ?? 0;
    if (fee < 0) return 'License fee cannot be negative';
    if (fee > 0 && licensee.cash < fee) return 'Licensee does not have enough cash';
    return null;
}
