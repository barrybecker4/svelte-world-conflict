/**
 * Singularity action reducer.
 *
 * Works on both client and server:
 * - Server: pass `serverContext` with injected handlers (executePlayerAction, executeAdvanceSimulation).
 *   Simulation ticks call the pure kernel in `lib/game/simulation/advanceSimulation.ts` (ADR 0009 Phase 5).
 * - Client: omit context; `advanceSimulation` applies presentation deltas only; player actions are
 *   seq-tracked without state mutation (full state via snapshot). Do not full-reduce on the client
 *   until Phase 5b closes day-pipeline `Math.random` behind `simulationRng`.
 */

import type { GameState, GameRecord, PlayerRecord } from '#lib/game/types.js';
import type {
    SingularityWireAction,
    SingularityPlayerAction,
    SingularityProposalAction,
    SingularityActionPresentation
} from './types';
import type { SerializedGameEvent } from '#lib/game/types/events/gameEvent.js';
import type { MacroHistoryEntry } from '#lib/game/types.js';
import { applyPolicySyncPresentationToData } from '#lib/game/state/policySyncPresentation.js';
import {
    applyCompanyFinancialSyncToData,
    applyMacroTickSyncToData
} from '#lib/game/state/tickSyncPresentation.js';

// ─── Result types ─────────────────────────────────────────────────────────────

export interface ReduceSingularityResult {
    presentation?: SingularityActionPresentation;
    extra?: {
        assetTrade?: { quantity?: number; executedPrice?: number };
        daysProcessed?: number;
        policyResolved?: boolean;
        stateMutated?: boolean;
        gameCompleted?: boolean;
        /** Present when gameCompleted; caller should copy onto GameRecord. */
        endReason?: GameRecord['endReason'];
        winnerCompanyId?: string;
        proposalId?: string;
        newProposalId?: string;
        aiResponse?: 'accept' | 'decline' | 'counter';
        acquisitionImpact?: unknown;
        playerDealEventId?: string;
    };
}

// ─── Server-injected context ──────────────────────────────────────────────────

export interface AdvanceSimulationServerResult {
    daysProcessed: number;
    policyResolved: boolean;
    stateMutated: boolean;
    gameCompleted: boolean;
    newAccumulatedDays: number;
    presentationDeltas: SingularityActionPresentation;
    /** Present when gameCompleted is true; callers should copy onto their GameRecord. */
    endReason?: GameRecord['endReason'];
    winnerCompanyId?: string;
}

export interface PlayerActionServerResult {
    ok: true;
    assetTrade?: { quantity?: number; executedPrice?: number };
}

export interface ProposalActionServerResult {
    ok: true;
    presentation?: SingularityActionPresentation;
}

export interface SingularityReducerServerContext {
    executePlayerAction(game: GameRecord, action: SingularityPlayerAction): PlayerActionServerResult;
    executeAdvanceSimulation(game: GameRecord, now: number, elapsedSeconds: number): AdvanceSimulationServerResult;
    executeProposalAction(game: GameRecord, action: SingularityProposalAction): ProposalActionServerResult;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function makeMinimalGameRecord(state: GameState, players: PlayerRecord[]): GameRecord {
    return {
        gameId: '',
        status: 'ACTIVE' as const,
        players,
        gameState: state,
        createdAt: 0,
        lastUpdateAt: 0
    };
}

function applySimulationDeltas(state: GameState, pres: SingularityActionPresentation): void {
    const asData = state as unknown as import('#lib/game/types.js').GameStateData;
    applyMacroTickSyncToData(asData, pres.macroSync);
    applyCompanyFinancialSyncToData(asData, pres.companiesFinancials);
    if (pres.newEventLogEntries?.length) {
        const newEntries = pres.newEventLogEntries.map((e: SerializedGameEvent) => ({
            ...e,
            timestamp: new Date(e.timestamp)
        }));
        state.eventLog = [...(state.eventLog ?? []), ...newEntries];
    }
    if (pres.newMacroHistoryEntries?.length) {
        const newEntries: MacroHistoryEntry[] = pres.newMacroHistoryEntries.map(e => ({
            date: new Date(e.date),
            indicators: e.indicators
        }));
        state.macroHistory = [...(state.macroHistory ?? []), ...newEntries];
    }
    if (pres.tickCount !== undefined) {
        state.tickCount = pres.tickCount;
    }
    if (pres.currentDate) {
        state.currentDate = new Date(pres.currentDate);
    }
    applyPolicySyncPresentationToData(asData, pres);
}

// ─── Main reducer ─────────────────────────────────────────────────────────────

export function reduceSingularity(
    state: GameState,
    players: PlayerRecord[],
    action: SingularityWireAction,
    serverContext?: SingularityReducerServerContext
): ReduceSingularityResult {
    let presentation: SingularityActionPresentation | undefined;
    let extra: ReduceSingularityResult['extra'] = {};

    switch (action.type) {
        case 'advanceSimulation': {
            if (serverContext) {
                const game = makeMinimalGameRecord(state, players);
                const result = serverContext.executeAdvanceSimulation(game, action.now, action.elapsedSeconds);
                state.simulationAccumulatedDays = result.newAccumulatedDays;
                presentation = result.presentationDeltas;
                extra = {
                    daysProcessed: result.daysProcessed,
                    policyResolved: result.policyResolved,
                    stateMutated: result.stateMutated,
                    gameCompleted: result.gameCompleted,
                    endReason: result.endReason,
                    winnerCompanyId: result.winnerCompanyId
                };
            } else {
                // Client path (Phase 5b pending): presentation deltas only — not full kernel replay.
                if (action.presentation) {
                    applySimulationDeltas(state, action.presentation);
                }
            }
            break;
        }

        case 'proposal_create':
        case 'proposal_respond': {
            if (serverContext) {
                const game = makeMinimalGameRecord(state, players);
                const result = serverContext.executeProposalAction(game, action as SingularityProposalAction);
                presentation = result.presentation;
            }
            // Client path: no-op; state updated via snapshot/tick response
            break;
        }

        default: {
            // Player action
            if (serverContext) {
                const game = makeMinimalGameRecord(state, players);
                const result = serverContext.executePlayerAction(game, action as SingularityPlayerAction);
                if (result.assetTrade) {
                    presentation = { assetTradeResult: result.assetTrade };
                    extra = { assetTrade: result.assetTrade };
                }
            }
            // Client path: seq-tracked only; state unchanged until next snapshot
            break;
        }
    }

    state.actionSeq = (state.actionSeq ?? 0) + 1;

    return { presentation, extra };
}

// ─── Wire action builder ──────────────────────────────────────────────────────

export function toWireAction(action: SingularityWireAction, result?: ReduceSingularityResult): SingularityWireAction {
    const pres = result?.presentation;
    if (!pres) return action;

    const hasContent =
        (pres.newEventLogEntries?.length ?? 0) > 0 ||
        (pres.newMacroHistoryEntries?.length ?? 0) > 0 ||
        (pres.companiesFinancials != null && Object.keys(pres.companiesFinancials).length > 0) ||
        pres.macroSync !== undefined ||
        pres.tickCount !== undefined ||
        pres.currentDate !== undefined ||
        pres.policyPauseForHumanVotes !== undefined ||
        pres.pendingPolicyQuestions !== undefined ||
        pres.policyDecisions !== undefined ||
        pres.assetTradeResult !== undefined ||
        pres.proposalId !== undefined ||
        pres.newProposalId !== undefined ||
        pres.gameCompleted === true;

    if (!hasContent) return action;

    return { ...action, presentation: pres };
}
