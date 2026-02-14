// Company lookup utilities

import type { Company } from '../types';

/**
 * Format employee count with comma separators when > 1000 for readability.
 */
export function formatEmployeeCount(count: number): string {
    return count >= 1000 ? count.toLocaleString('en-US') : String(count);
}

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
