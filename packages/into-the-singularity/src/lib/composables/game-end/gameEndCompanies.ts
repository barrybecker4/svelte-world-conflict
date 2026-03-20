import type { Company, GameState, GameStateData } from '$lib/game/types';

type CompanyCollection = Map<string, Company> | Record<string, Company>;

export function getGameEndCompanies(
    gameStateData: GameStateData | GameState | null
): Company[] {
    const companies = gameStateData?.companies;
    if (!companies) return [];
    if (companies instanceof Map) return Array.from(companies.values());
    const companyRecord = companies as CompanyCollection;
    return Object.values(companyRecord);
}
