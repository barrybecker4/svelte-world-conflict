import type { GameStateData, GameState, Company } from '$lib/game/types';

type StateWithCompanies = { companies: Map<string, Company> | Record<string, Company> };

function companiesValues(companies: Map<string, Company> | Record<string, Company>): Company[] {
    return companies instanceof Map
        ? Array.from(companies.values())
        : Object.values(companies || {});
}

/**
 * Get the current player's company from raw game state (Map or Record).
 */
export function getMyCompanyFromState(
    state: StateWithCompanies,
    playerId: string | null
): Company | null {
    if (!playerId || !state?.companies) return null;
    const list = companiesValues(state.companies);
    return list.find((c: Company) => c.founderId === playerId) ?? null;
}

/**
 * Get time vote from state (handles Map or Record).
 */
export function getTimeVoteFromState(
    state: { timeControl?: { playerVotes: Map<string, number> | Record<string, number> } },
    playerId: string | null
): number | undefined {
    if (!playerId || !state?.timeControl?.playerVotes) return undefined;
    const votes = state.timeControl.playerVotes;
    return votes instanceof Map ? votes.get(playerId) : votes[playerId];
}
