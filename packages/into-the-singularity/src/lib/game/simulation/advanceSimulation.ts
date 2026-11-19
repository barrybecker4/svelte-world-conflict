/**
 * Pure simulation kernel: advance game state one tick.
 * No server dependencies — safe to import on client for deterministic replay.
 * See docs/adr/0009-singularity-action-sync.md and docs/06-SYSTEM-MODEL.md.
 */

import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameState, GameRecord, PlayerRecord } from '#lib/game/types.js';
import { createSimulationRngFromPersisted, persistSimulationRngState } from '#lib/game/simulation/simulationRng.js';
import { processTimeControl } from '#lib/game/simulation/TimeControlProcessor.js';
import {
    getActiveHumanPlayerIds,
    hasUnvotedPendingPolicy,
    resolvePendingPolicyQuestionsByRealtimeDeadline
} from '#lib/game/policy/policyQueue.js';
import { hasPendingProposalsInvolvingHumans, expireProposalsByRespondDeadline } from '#lib/game/proposals/proposals.js';
import { executeGameSimulationDay, type SimulationPhaseHooks } from '#lib/game/simulation/simulationDay.js';
import type { SharePriceBroadcastState } from '#lib/game/simulation/companyDaily.js';
import { applyGameEndChecks } from '#lib/game/lifecycle/gameEndChecks.js';
import { appendGameEndEvent } from '#lib/game/lifecycle/appendGameEndEvent.js';
import { getCurrentGameYear } from '#lib/game/lifecycle/gameEndChecks.js';
import { isEndYearOption } from '#lib/game/constants/index.js';
import { decayStructuralRegimeShifts } from '#lib/game/market/MarketUpdater.js';
import { prunePolicyDecisions } from '#lib/game/policy/policyQueue.js';
import { applyIndustrySafetyRegulatoryDrift } from '#lib/game/lifecycle/industrySafetyRegulatoryDrift.js';

export interface AdvanceSimulationParams {
    state: GameState;
    players: PlayerRecord[];
    elapsedSeconds: number;
    accumulatedDays: number;
    nowMs: number;
    /** Optional sidecar for share-price crossing warnings. Server always provides; client omits. */
    broadcastState?: SharePriceBroadcastState;
    hooks?: SimulationPhaseHooks;
}

export interface AdvanceSimulationResult {
    accumulatedDays: number;
    daysProcessed: number;
    policyResolved: boolean;
    stateMutated: boolean;
    gameCompleted: boolean;
    /** Present when gameCompleted is true; callers should copy onto their GameRecord. */
    endReason?: GameRecord['endReason'];
    winnerCompanyId?: string;
}

/**
 * Advance game state by one real-time tick. Mutates `state` in place.
 * Returns structured result metadata for the action-sync layer.
 */
export function advanceSimulation(params: AdvanceSimulationParams): AdvanceSimulationResult {
    const { state, players, elapsedSeconds, nowMs, broadcastState, hooks } = params;
    let accumulatedDays = params.accumulatedDays;

    const simulationRng = createSimulationRngFromPersisted(state);

    try {
        const { daysThisTick, humanPlayerIds } = processTimeControl(state, elapsedSeconds, players);
        accumulatedDays += daysThisTick;

        const humanIds = humanPlayerIds ?? new Set<string>();
        const activeHumanIds = getActiveHumanPlayerIds(state, humanIds);

        const policyResolved = resolvePendingPolicyQuestionsByRealtimeDeadline(
            state,
            activeHumanIds,
            nowMs,
            simulationRng
        );

        const dealsExpired = expireProposalsByRespondDeadline(state, nowMs);

        const shouldPauseTime =
            hasUnvotedPendingPolicy(state.macro, activeHumanIds) || hasPendingProposalsInvolvingHumans(state, players);

        let daysToProcess = shouldPauseTime ? 0 : Math.floor(accumulatedDays);
        if (policyResolved && daysToProcess === 0 && !shouldPauseTime) {
            daysToProcess = 1;
        }
        accumulatedDays = Math.max(0, accumulatedDays - daysToProcess);

        let stateMutated = policyResolved || dealsExpired;
        if (daysToProcess > 0) {
            processDays(state, daysToProcess, activeHumanIds, simulationRng, broadcastState, hooks);
            stateMutated = true;
        }

        const fakeRecord = { players, status: 'ACTIVE' as const } as Parameters<typeof applyGameEndChecks>[0];
        let gameCompleted = false;
        let endReason: GameRecord['endReason'];
        let winnerCompanyId: string | undefined;
        if (applyGameEndChecks(fakeRecord, state)) {
            appendGameEndEvent(state, fakeRecord);
            stateMutated = true;
            gameCompleted = true;
            endReason = fakeRecord.endReason;
            winnerCompanyId = fakeRecord.winnerCompanyId;
        }

        return {
            accumulatedDays,
            daysProcessed: daysToProcess,
            policyResolved,
            stateMutated,
            gameCompleted,
            endReason,
            winnerCompanyId
        };
    } finally {
        persistSimulationRngState(state, simulationRng);
    }
}

function processDays(
    state: GameState,
    count: number,
    humanPlayerIds: Set<string>,
    simulationRng: RandomNumberGenerator,
    broadcastState?: SharePriceBroadcastState,
    hooks?: SimulationPhaseHooks
): void {
    const sidecar: SharePriceBroadcastState = broadcastState ?? {
        previousSharePriceByCompany: new Map(),
        lastSharePriceWarningDayByCompany: new Map()
    };
    const endCondition = state.config?.endCondition;
    const endYear =
        endCondition?.type === 'endYear' && typeof endCondition.year === 'number' && isEndYearOption(endCondition.year)
            ? endCondition.year
            : null;

    for (let i = 0; i < count; i++) {
        if (humanPlayerIds.size > 0 && hasUnvotedPendingPolicy(state.macro, humanPlayerIds)) break;
        executeGameSimulationDay({
            state,
            broadcastState: sidecar,
            simulationRng,
            hooks,
            runYearlyOnJanFirst: () => processYearlyUpdates(state)
        });
        if (state.macro?.extinctionReached) break;
        if (endYear != null && getCurrentGameYear(state) >= endYear) break;
    }
}

/** Yearly rollup: decay, policy prune, valuation snapshot, regulatory drift. */
function processYearlyUpdates(state: GameState): void {
    state.macro.yearsElapsed++;
    decayStructuralRegimeShifts(state.macro);
    prunePolicyDecisions(state.macro);
    for (const company of state.companies.values()) {
        if (company.status === 'active') {
            company.valuationAtStartOfYear = company.valuation;
        }
    }
    applyIndustrySafetyRegulatoryDrift(state);
}
