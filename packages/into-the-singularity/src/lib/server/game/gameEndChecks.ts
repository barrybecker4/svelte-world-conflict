/**
 * Game end condition checks (last player standing, etc.)
 */

import type { Company } from '$lib/game/types';

/**
 * If exactly one company is not bankrupt, returns that company's id (the winner).
 * Otherwise returns null.
 */
export function getSingleNonBankruptCompanyId(
    companies: Map<string, Company> | Record<string, Company>
): string | null {
    const list = companies instanceof Map ? Array.from(companies.values()) : Object.values(companies);
    let winnerId: string | null = null;
    for (const company of list) {
        if (company.status !== 'bankrupt') {
            if (winnerId !== null) return null;
            winnerId = company.id;
        }
    }
    return winnerId;
}
