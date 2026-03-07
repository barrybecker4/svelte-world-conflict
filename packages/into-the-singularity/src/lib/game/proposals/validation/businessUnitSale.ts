import type { Company, ProposalTerms } from '../../types';

export function validateBusinessUnitSale(
    terms: ProposalTerms,
    buyer: Company,
    seller: Company
): string | null {
    const revenueShare = terms.revenueSharePercent ?? 0;
    const workforceShare = terms.workforceSharePercent ?? 0;
    if (revenueShare < 0 || revenueShare > 100) {
        return 'Revenue share percent must be between 0 and 100';
    }
    if (workforceShare < 0 || workforceShare > 100) {
        return 'Workforce share percent must be between 0 and 100';
    }
    if (revenueShare === 0 && workforceShare === 0) {
        return 'Must specify at least revenue or workforce share';
    }
    const price = terms.businessUnitPrice ?? 0;
    if (price < 0) return 'Business unit price cannot be negative';
    if (buyer.cash < price) return 'Buyer does not have enough cash';
    if (seller.status !== 'active') return 'Seller company is not active';
    return null;
}
