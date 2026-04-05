import type { Company, ProposalTerms } from '../../types';

export function validateAcquisition(terms: ProposalTerms, acquirer: Company, target: Company): string | null {
    const price = terms.acquisitionPrice ?? 0;
    if (price <= 0) return 'Acquisition price must be positive';
    const stockVsCash = terms.stockVsCash ?? 0;
    if (stockVsCash < 0 || stockVsCash > 1) return 'Stock vs cash must be between 0 and 1';
    if (stockVsCash > 0 && acquirer.sharePrice <= 0) {
        return 'Acquirer must have a positive share price for stock consideration';
    }
    const cashPortion = price * (1 - stockVsCash);
    if (cashPortion > 0 && acquirer.cash < cashPortion) {
        return 'Acquirer does not have enough cash';
    }
    if (target.status !== 'active') return 'Target company is not active';
    return null;
}
