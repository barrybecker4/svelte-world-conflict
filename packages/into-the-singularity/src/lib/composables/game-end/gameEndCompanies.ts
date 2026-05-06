import type { Company, GameState, GameStateData } from '$lib/game/types';
import { getCompanyList } from '$lib/game/utils/companyUtils';

export function getGameEndCompanies(gameStateData: GameStateData | GameState | null): Company[] {
    return getCompanyList(gameStateData?.companies).filter(c => c.status !== 'acquired');
}
