import type { Company } from '#lib/game/types.js';
import { findCompanyByFounderId, type CompanyCollection } from '#lib/game/utils/companyUtils.js';
import { getById } from '#lib/game/utils/mapOrRecord.js';

type StateWithCompanies = { companies: CompanyCollection };

/**
 * Get the current player's company from raw game state (Map or Record).
 */
export function getMyCompanyFromState(state: StateWithCompanies, playerId: string | null): Company | null {
    if (!playerId) return null;
    return findCompanyByFounderId(state?.companies, playerId) ?? null;
}

/**
 * Get time vote from state (handles Map or Record).
 */
export function getTimeVoteFromState(
    state: { timeControl?: { playerVotes: Map<string, number> | Record<string, number> } },
    playerId: string | null
): number | undefined {
    if (!playerId) return undefined;
    return getById(state?.timeControl?.playerVotes, playerId);
}
