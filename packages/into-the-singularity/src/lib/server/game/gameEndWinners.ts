/**
 * Winner resolution for game end (by net worth, last standing, tie).
 * Extracted from gameEndChecks to keep entities small.
 */

import type { Company } from '$lib/game/types';

/**
 * Current game year from state's simulated date (handles Date or ISO string after deserialization).
 */
export function getCurrentGameYear(state: { currentDate: Date | string }): number {
    const date = state.currentDate;
    if (date instanceof Date) {
        return date.getFullYear();
    }
    const parsed = new Date(date as string);
    return parsed.getFullYear();
}

export function toCompanyList(companies: Map<string, Company> | Record<string, Company>): Company[] {
    if (companies instanceof Map) {
        return Array.from(companies.values());
    }
    return Object.values(companies);
}

/**
 * Returns true if every company is bankrupt.
 */
export function areAllCompaniesBankrupt(
    companies: Map<string, Company> | Record<string, Company>
): boolean {
    const list = toCompanyList(companies);
    return list.length > 0 && list.every(c => c.status === 'bankrupt');
}

/**
 * Among non-bankrupt companies, returns the one with highest netWorth.
 * If multiple are tied at max, breaks tie deterministically by company id (lexicographic).
 * If none (all bankrupt), returns { tie: true }.
 */
export function getWinnerByNetWorth(
    companies: Map<string, Company> | Record<string, Company>
): { winnerCompanyId: string } | { tie: true } {
    const list = toCompanyList(companies);
    const nonBankrupt = list.filter(c => c.status !== 'bankrupt');
    if (nonBankrupt.length === 0) return { tie: true };
    const netWorths = nonBankrupt.map(c => c.netWorth ?? 0);
    const maxWorth = Math.max(...netWorths);
    const atMax = nonBankrupt.filter(c => (c.netWorth ?? 0) === maxWorth);
    if (atMax.length === 1) return { winnerCompanyId: atMax[0].id };
    atMax.sort((a, b) => a.id.localeCompare(b.id));
    return { winnerCompanyId: atMax[0].id };
}

/**
 * If exactly one company is not bankrupt, returns that company's id (the winner).
 * Otherwise returns null.
 */
export function getSingleNonBankruptCompanyId(
    companies: Map<string, Company> | Record<string, Company>
): string | null {
    const list = toCompanyList(companies);
    let winnerId: string | null = null;
    for (const company of list) {
        if (company.status !== 'bankrupt') {
            if (winnerId !== null) return null;
            winnerId = company.id;
        }
    }
    return winnerId;
}
