// Company lookup utilities

import type { Company } from '../types';
import { formatCompactNumber } from '#lib/utils/compactNumberFormatting.js';
import { getById, valuesOf, type MapOrRecord } from './mapOrRecord';

/**
 * Format employee count: compact suffix (M/B/T/Qa/…) when >= 1M, comma-separated for 1K–1M, plain below 1K.
 */
export function formatEmployeeCount(count: number): string {
    if (count >= 1e6) return formatCompactNumber(count);
    if (count >= 1000) return count.toLocaleString('en-US');
    return String(count);
}

export type CompanyCollection = MapOrRecord<Company>;

/**
 * Companies as a list, regardless of whether the input is a Map or a plain object.
 * Use everywhere instead of branching on `instanceof Map` at the call site.
 */
export function getCompanyList(companies: CompanyCollection | null | undefined): Company[] {
    return valuesOf(companies);
}

/**
 * Look up a company by its id (the Map key / Record key).
 */
export function findCompanyById(
    companies: CompanyCollection | null | undefined,
    companyId: string
): Company | undefined {
    return getById(companies, companyId);
}

/**
 * Find a company by its founder's player ID.
 * Companies are keyed by company.id, so we have to scan values.
 */
export function findCompanyByFounderId(
    companies: CompanyCollection | null | undefined,
    founderId: string
): Company | undefined {
    if (!companies) return undefined;
    for (const c of valuesOf(companies)) {
        if (c.founderId === founderId) return c;
    }
    return undefined;
}

/**
 * @deprecated Use {@link findCompanyByFounderId}.
 * Retained for callers that already pass a guaranteed Map.
 */
export function getCompanyByFounderId(companies: Map<string, Company>, founderId: string): Company | undefined {
    return findCompanyByFounderId(companies, founderId);
}
