/**
 * Game end condition checks (last player standing, end year, tie, etc.)
 */

import type { Company, GameRecord, GameState } from '$lib/game/types';
import { END_YEAR_OPTIONS } from '$lib/game/constants';

/**
 * Current game year from state's simulated date (handles Date or ISO string after deserialization).
 * Used for end-year check so we rely on the actual calendar, not startDate + yearsElapsed.
 */
export function getCurrentGameYear(state: { currentDate: Date | string }): number {
    const d = state.currentDate;
    return d instanceof Date ? d.getFullYear() : new Date(d as string).getFullYear();
}

function toCompanyList(companies: Map<string, Company> | Record<string, Company>): Company[] {
    return companies instanceof Map ? Array.from(companies.values()) : Object.values(companies);
}

/**
 * Returns true if every company is bankrupt.
 */
export function areAllCompaniesBankrupt(companies: Map<string, Company> | Record<string, Company>): boolean {
    const list = toCompanyList(companies);
    return list.length > 0 && list.every(c => c.status === 'bankrupt');
}

/**
 * Among non-bankrupt companies, returns the one with highest netWorth.
 * If multiple are tied at max, breaks tie deterministically by company id (lexicographic) so there is always one winner.
 * If none (all bankrupt), returns { tie: true }.
 */
export function getWinnerByNetWorth(
    companies: Map<string, Company> | Record<string, Company>
): { winnerCompanyId: string } | { tie: true } {
    const list = toCompanyList(companies);
    const nonBankrupt = list.filter(c => c.status !== 'bankrupt');
    if (nonBankrupt.length === 0) return { tie: true };
    const maxWorth = Math.max(...nonBankrupt.map(c => c.netWorth ?? 0));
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

/**
 * Apply game completion checks to gameRecord based on current state.
 * Mutates gameRecord when a completion condition is met.
 * Returns true if status changed to COMPLETED.
 */
export function applyGameEndChecks(gameRecord: GameRecord, currentState: GameState): boolean {
    if (gameRecord.status !== 'ACTIVE') return false;

    if (currentState.macro?.singularityReached) {
        const result = getWinnerByNetWorth(currentState.companies);
        gameRecord.status = 'COMPLETED';
        gameRecord.completedAt = Date.now();
        gameRecord.endReason = 'singularity';
        if ('winnerCompanyId' in result) {
            gameRecord.winnerCompanyId = result.winnerCompanyId;
        }
        return true;
    }

    if (areAllCompaniesBankrupt(currentState.companies)) {
        gameRecord.status = 'COMPLETED';
        gameRecord.completedAt = Date.now();
        gameRecord.endReason = 'tie';
        return true;
    }

    const endCondition = currentState.config?.endCondition;
    const endYearConfig =
        endCondition?.type === 'endYear' && typeof endCondition.year === 'number'
            ? endCondition.year
            : null;
    const isAllowedEndYear =
        endYearConfig !== null && (END_YEAR_OPTIONS as readonly number[]).includes(endYearConfig);
    if (isAllowedEndYear) {
        const gameYear = getCurrentGameYear(currentState);
        if (gameYear >= endYearConfig) {
            const result = getWinnerByNetWorth(currentState.companies);
            gameRecord.status = 'COMPLETED';
            gameRecord.completedAt = Date.now();
            gameRecord.endReason = 'end_year';
            if ('winnerCompanyId' in result) {
                gameRecord.winnerCompanyId = result.winnerCompanyId;
            }
            return true;
        }
    }

    const endYear = isAllowedEndYear ? endYearConfig : null;
    const gameYear = getCurrentGameYear(currentState);
    if (endYear != null && gameYear < endYear) {
        return false;
    }
    const winnerCompanyId = getSingleNonBankruptCompanyId(currentState.companies);
    if (winnerCompanyId !== null) {
        gameRecord.status = 'COMPLETED';
        gameRecord.completedAt = Date.now();
        gameRecord.winnerCompanyId = winnerCompanyId;
        gameRecord.endReason = 'last_standing';
        return true;
    }

    return false;
}
