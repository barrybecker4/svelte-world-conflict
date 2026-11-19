/**
 * Single entry for the daily macro simulation pipeline (markets, economy, snapshots,
 * black swans, cascades, tech milestones, policy hooks, AI population slice).
 * Implementation lives in gameLoopMacroAndEvents; this module is the façade GameLoop phases call.
 */

import type { RandomNumberGenerator } from 'multiplayer-framework/shared';

import type { GameState } from '#lib/game/types.js';
import { advanceMacroAndRecordSnapshot } from '#lib/game/simulation/macroAndEvents.js';

export function advanceMacroPipeline(state: GameState, simulationRng: RandomNumberGenerator): void {
    advanceMacroAndRecordSnapshot(state, simulationRng);
}
