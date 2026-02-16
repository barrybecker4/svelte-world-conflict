// Company lookup utilities

import type { Company } from '../types';
import { formatCompactNumber } from '$lib/utils/compactNumberFormatting';

/**
 * Format employee count: compact suffix (M/B/T/Q) when >= 1M, comma-separated for 1K–1M, plain below 1K.
 */
export function formatEmployeeCount(count: number): string {
    if (count >= 1e6) return formatCompactNumber(count);
    if (count >= 1000) return count.toLocaleString('en-US');
    return String(count);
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
