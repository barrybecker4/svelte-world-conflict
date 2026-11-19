import type { GameStateData, Company, GameState, PlayerRecord } from '#lib/game/types.js';
import { INDUSTRIES, AI_STANCE_LABELS, AI_DIFFICULTY_LABELS, normalizeAiStance } from '#lib/game/constants/index.js';
import { getGameEndCompanies } from './gameEndCompanies';
import { getAiDifficultyDisplayValue } from '#lib/game/ai/shared/aiDifficultyDisplay.js';

export interface StandingRow {
    rank: number;
    companyId: string;
    companyName: string;
    playerName: string;
    industry: string;
    stance: string;
    difficulty: string;
    netWorth: number;
    isYou: boolean;
}

export interface MyEndStats {
    netWorth: number;
    patentsCount: number;
    milestonesReached: string[];
}

export function getEndGameStandings(
    gameStateData: GameStateData | GameState | null,
    players: PlayerRecord[],
    myCompanyId: string | null
): StandingRow[] {
    const companies = getGameEndCompanies(gameStateData);
    const byNetWorth = [...companies]
        .filter((c): c is Company => c != null && c.name != null)
        .sort((a, b) => (b.netWorth ?? 0) - (a.netWorth ?? 0));
    return byNetWorth.map((c, i) => {
        const player = players.find(p => p.companyId === c.id);
        const stanceKey = normalizeAiStance(c.aiStance);
        const stance = c.isAI ? AI_STANCE_LABELS[stanceKey] : '—';
        const difficulty = c.isAI
            ? getAiDifficultyDisplayValue(c) === 'custom'
                ? 'Custom'
                : AI_DIFFICULTY_LABELS[getAiDifficultyDisplayValue(c)]
            : '—';
        return {
            rank: i + 1,
            companyId: c.id,
            companyName: c.name ?? 'Unknown',
            playerName: player?.name ?? '—',
            industry: INDUSTRIES[c.industry]?.name ?? c.industry,
            stance,
            difficulty,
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
