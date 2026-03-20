import type { Company, GameRecord, GameState, PlayerRecord, ProposalTerms } from '$lib/game/types';
import { resolveCompaniesMap } from '$lib/game/state/resolveCompaniesMap';
export { resolveCompaniesMap } from '$lib/game/state/resolveCompaniesMap';

export function getCrossLicenseFeeFromInitiator(terms: ProposalTerms): number {
    return terms.crossLicenseFeeFromInitiator ?? terms.licenseFee ?? 0;
}

export function getCrossLicenseFeeFromRecipient(terms: ProposalTerms): number {
    return terms.crossLicenseFeeFromRecipient ?? 0;
}

export function findCompanyIdByFounderId(
    companies: Map<string, Company>,
    founderId: string
): string | undefined {
    const c = Array.from(companies.values()).find(company => company.founderId === founderId);
    return c?.id;
}

export function resolvePlayersList(game: GameRecord, companies: Map<string, Company>): PlayerRecord[] {
    if (Array.isArray(game.players) && game.players.length > 0) {
        return game.players;
    }
    return Array.from(companies.values()).map(c => ({
        playerId: c.founderId,
        companyId: c.id,
        name: c.name,
        isAI: false,
        joinedAt: 0
    }));
}
