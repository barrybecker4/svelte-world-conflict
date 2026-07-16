import type { GameRecord } from '../../types';
import {
    finalizePlayerBeatPlan,
    type FinalizePlayerBeatPlanOptions
} from '../finalize/finalizePlayerBeatPlan';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';

export type PrepareBeatPlanOptions = FinalizePlayerBeatPlanOptions;

/** @deprecated Prefer finalizePlayerBeatPlan for the rich result; this returns plan only. */
export function prepareBeatPlanForServer(
    game: GameRecord,
    rawPlan: PlayerBeatPlan,
    options: PrepareBeatPlanOptions = {}
): PlayerBeatPlan {
    return finalizePlayerBeatPlan(game, rawPlan, options).plan;
}
