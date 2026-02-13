// Company lookup utilities

import type { Company } from '../types';

/**
 * Find a company by its founder's player ID.
 * Companies are keyed by company.id in the Map; this resolves player -> company.
 */
export function getCompanyByFounderId(
    companies: Map<string, Company>,
    founderId: string
): Company | undefined {
    return Array.from(companies.values()).find((c) => c.founderId === founderId);
}
