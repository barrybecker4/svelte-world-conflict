import type { GameStateData, Company, GameState, PlayerRecord } from '$lib/game/types';

export interface StandingRow {
    rank: number;
    companyName: string;
    playerName: string;
    netWorth: number;
    isYou: boolean;
}

export interface MyEndStats {
    netWorth: number;
    patentsCount: number;
    milestonesReached: string[];
}

function companiesArray(state: GameStateData | GameState | null): Company[] {
    if (!state?.companies) return [];
    const c = state.companies;
    if (c instanceof Map) return Array.from(c.values());
    return Object.values(c as Record<string, Company>);
}

export function getEndGameStandings(
    gameStateData: GameStateData | GameState | null,
    players: PlayerRecord[],
    myCompanyId: string | null
): StandingRow[] {
    const companies = companiesArray(gameStateData);
    const byNetWorth = [...companies]
        .filter((c): c is Company => c != null && c.name != null)
        .sort((a, b) => (b.netWorth ?? 0) - (a.netWorth ?? 0));
    return byNetWorth.map((c, i) => {
        const player = players.find((p) => p.companyId === c.id);
        return {
            rank: i + 1,
            companyName: c.name ?? 'Unknown',
            playerName: player?.name ?? '—',
            netWorth: c.netWorth ?? 0,
            isYou: c.id === myCompanyId
        };
    });
}

export function getMyEndStats(company: Company | null): MyEndStats | null {
    if (!company) return null;
    const milestones = company.techState?.unlockedMilestones ?? [];
    const patents = company.techState?.unlockedPatents ?? [];
    return {
        netWorth: company.netWorth ?? 0,
        patentsCount: patents.length,
        milestonesReached: [...milestones]
    };
}
