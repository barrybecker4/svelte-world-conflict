import type { Company, ProposalTerms } from '../../types';

export function validateStakePurchase(
    terms: ProposalTerms,
    buyer: Company,
    target: Company
): string | null {
    const shares = terms.sharesRequested ?? 0;
    if (shares <= 0) return 'Shares requested must be positive';
    const pricePerShare = terms.pricePerShare ?? target.sharePrice;
    const total = shares * pricePerShare;
    if (buyer.cash < total) return 'Buyer does not have enough cash';
    if (shares > target.sharesOutstanding) return 'Shares requested exceed shares outstanding';
    if (target.status !== 'active') return 'Target company is not active';
    return null;
}
