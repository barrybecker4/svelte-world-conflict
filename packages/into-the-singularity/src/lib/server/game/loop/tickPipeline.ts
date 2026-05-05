/**
 * Shared simulation advance for one tick: time control, policy resolution, day processing, game-end.
 * Used by GameLoopService (Pages /tick) and GameRoom (DO interval + manual /tick).
 */

import { createSimulationRngFromPersisted, persistSimulationRngState } from '$lib/game/simulation/simulationRng';

import type { GameRecord } from '$lib/game/types';
import { GameLoop } from './GameLoop';
import { processTimeControl } from './TimeControlProcessor';
import { getActiveHumanPlayerIds, hasUnvotedPendingPolicy } from '$lib/game/policy/policyQueue';
import { hasPendingProposalsInvolvingHumans } from '$lib/game/proposals/proposals';
import { processDaysWithEndYearCheck } from './timeControlUtils';
import { applyGameEndChecks } from '../lifecycle/gameEndChecks';
import { appendGameEndEvent } from '../lifecycle/appendGameEndEvent';

/** Minimum real-time interval between Pages /tick polls so N clients do not advance time ~N× faster. */
export const PAGES_TICK_MIN_INTERVAL_MS = 800;

export interface AdvanceSimulationTickParams {
    gameLoop: GameLoop;
    gameRecord: GameRecord;
    now: number;
    elapsedSeconds: number;
    accumulatedDays: number;
}

export interface AdvanceSimulationTickResult {
    accumulatedDays: number;
    daysProcessed: number;
    policyResolved: boolean;
    stateMutated: boolean;
    gameCompleted: boolean;
}

export function computePagesTickElapsed(
    now: number,
    lastTickAt: number | null | undefined
): {
    effectiveElapsedMs: number;
    elapsedSeconds: number;
} {
    const anchor = lastTickAt ?? now - 1000;
    const elapsedMs = Math.max(0, now - anchor);
    const effectiveElapsedMs = lastTickAt != null && elapsedMs < PAGES_TICK_MIN_INTERVAL_MS ? 0 : elapsedMs;
    return { effectiveElapsedMs, elapsedSeconds: effectiveElapsedMs / 1000 };
}

export function shouldSkipPagesTickAfterSimulation(
    effectiveElapsedMs: number,
    result: AdvanceSimulationTickResult
): boolean {
    return effectiveElapsedMs === 0 && result.daysProcessed === 0 && !result.policyResolved;
}

export function advanceSimulationTick(params: AdvanceSimulationTickParams): AdvanceSimulationTickResult {
    const { gameLoop, gameRecord, now, elapsedSeconds } = params;
    let accumulatedDays = params.accumulatedDays;

    const gameState = gameLoop.getState();
    const simulationRng = createSimulationRngFromPersisted(gameState);

    try {
        const players = gameRecord.players;
        const { daysThisTick, humanPlayerIds } = processTimeControl(gameState, elapsedSeconds, players);
        accumulatedDays += daysThisTick;

        const humanIds = humanPlayerIds ?? new Set<string>();
        const activeHumanIds = getActiveHumanPlayerIds(gameState, humanIds);
        const policyResolved = gameLoop.resolvePolicyVoteTimeouts(now, activeHumanIds, simulationRng);

        const stateAfterPolicy = gameLoop.getState();
        const shouldPauseTime =
            hasUnvotedPendingPolicy(stateAfterPolicy.macro, activeHumanIds) ||
            hasPendingProposalsInvolvingHumans(stateAfterPolicy, players);

        let daysToProcess = shouldPauseTime ? 0 : Math.floor(accumulatedDays);
        if (policyResolved && daysToProcess === 0 && !shouldPauseTime) {
            daysToProcess = 1;
        }
        accumulatedDays = Math.max(0, accumulatedDays - daysToProcess);

        let stateMutated = policyResolved;
        if (daysToProcess > 0) {
            processDaysWithEndYearCheck(gameLoop, daysToProcess, activeHumanIds, simulationRng);
            stateMutated = true;
        }

        const currentState = gameLoop.getState();
        let gameCompleted = false;
        if (applyGameEndChecks(gameRecord, currentState)) {
            appendGameEndEvent(currentState, gameRecord);
            stateMutated = true;
            gameCompleted = true;
        }

        return {
            accumulatedDays,
            daysProcessed: daysToProcess,
            policyResolved,
            stateMutated,
            gameCompleted
        };
    } finally {
        persistSimulationRngState(gameState, simulationRng);
    }
}
