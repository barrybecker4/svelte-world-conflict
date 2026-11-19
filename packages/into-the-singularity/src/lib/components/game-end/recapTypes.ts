import type { MonetaryStandard } from '#lib/game/types/core.js';

export interface RecapMacroFromState {
    achievedMilestones: string[];
    singularityReached: boolean;
    extinctionReached: boolean;
    occurredEventIds?: string[];
    monetaryStandard?: MonetaryStandard;
}
