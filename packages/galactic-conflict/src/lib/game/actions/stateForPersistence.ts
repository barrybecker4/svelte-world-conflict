import type { GalacticGameStateData } from '#lib/game/entities/gameTypes.js';

/** Strip wire-only ephemeral fields before KV persistence. */
export function stateForPersistence(state: GalacticGameStateData): GalacticGameStateData {
    return {
        ...state,
        recentBattleReplays: [],
        recentReinforcementEvents: [],
        recentConquestEvents: [],
        recentPlayerEliminationEvents: []
    };
}
