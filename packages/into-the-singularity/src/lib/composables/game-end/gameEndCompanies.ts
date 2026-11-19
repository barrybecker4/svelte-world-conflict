import type { Company, GameState, GameStateData } from '#lib/game/types.js';
import { getCompanyList } from '#lib/game/utils/companyUtils.js';

export function getGameEndCompanies(gameStateData: GameStateData | GameState | null): Company[] {
    return getCompanyList(gameStateData?.companies).filter(c => c.status !== 'acquired');
}
