/**
 * Builds a `SingularityReducerServerContext` that injects server-side handlers
 * (executeAction, advanceSimulation, proposal handlers) into reduceSingularity.
 *
 * Keeps `lib/game/actions/reduce.ts` free of server-only imports so it remains
 * importable by the client-side sync client.
 */

import { executeAction } from '$lib/server/routes/actionHandlers';
import { advanceSimulation } from '$lib/game/simulation/advanceSimulation';
import { createProposal } from '$lib/game/proposals/proposals';
import { respondToProposal } from '$lib/game/proposals/proposals';
import { evaluateProposalForAI } from '$lib/game/ai/AiProposalDecision';
import { findCompanyIdByFounderId, resolveCompaniesMap, resolvePlayersList } from '$lib/game/proposals/proposalUtils';
import { applyGameEndChecks } from '$lib/game/lifecycle/gameEndChecks';
import { appendGameEndEvent } from '$lib/game/lifecycle/appendGameEndEvent';
import { logger } from 'multiplayer-framework/shared';
import type { ActiveLoopEntry } from '$lib/server/game/loop/gameLoopMerge';
import type { GameRecord, GameState, PlayerRecord } from '$lib/game/types';
import type {
    SingularityReducerServerContext,
    AdvanceSimulationServerResult,
    PlayerActionServerResult,
    ProposalActionServerResult
} from '$lib/game/actions/reduce';
import type { SingularityPlayerAction, SingularityProposalAction, SingularityActionPresentation } from '$lib/game/actions/types';
import type { GameEvent, SerializedGameEvent } from '$lib/game/types/events/gameEvent';
import { buildPolicySyncPresentation } from '$lib/game/state/policySyncPresentation';

function serializeEventEntry(e: GameEvent): SerializedGameEvent {
    return {
        id: e.id,
        type: e.type,
        title: e.title,
        description: e.description,
        timestamp: e.timestamp instanceof Date ? e.timestamp.toISOString() : (e.timestamp as string),
        ...(e.severity !== undefined && { severity: e.severity }),
        ...(e.companyId !== undefined && { companyId: e.companyId }),
        ...(e.companyName !== undefined && { companyName: e.companyName }),
        ...(e.isGood !== undefined && { isGood: e.isGood }),
        ...(e.data !== undefined && { data: e.data })
    };
}

function buildSimulationPresentation(
    state: GameState,
    players: PlayerRecord[],
    prevEventLogLen: number,
    prevMacroHistoryLen: number,
    daysProcessed: number,
    policyResolved: boolean,
    gameCompleted: boolean
): SingularityActionPresentation {
    const newEventLogEntries = (state.eventLog ?? [])
        .slice(prevEventLogLen)
        .map(serializeEventEntry);

    const newMacroHistoryEntries = (state.macroHistory ?? [])
        .slice(prevMacroHistoryLen)
        .map(entry => ({
            date: entry.date instanceof Date ? entry.date.toISOString() : String(entry.date),
            indicators: entry.indicators
        }));

    return {
        tickCount: state.tickCount,
        currentDate: state.currentDate instanceof Date
            ? state.currentDate.toISOString()
            : String(state.currentDate),
        newEventLogEntries: newEventLogEntries.length > 0 ? newEventLogEntries : undefined,
        newMacroHistoryEntries: newMacroHistoryEntries.length > 0 ? newMacroHistoryEntries : undefined,
        daysProcessed,
        policyResolved,
        gameCompleted,
        ...buildPolicySyncPresentation(state, players, policyResolved)
    };
}

export function createSingularityServerContext(active: ActiveLoopEntry): SingularityReducerServerContext {
    return {
        executePlayerAction(
            game: GameRecord,
            action: SingularityPlayerAction
        ): PlayerActionServerResult {
            const result = executeAction({
                game,
                playerId: action.playerId,
                action: action.type,
                data: 'data' in action ? action.data : undefined
            });
            if (!result.ok) {
                throw new Error(result.message);
            }
            return result.ok ? { ok: true, assetTrade: result.assetTrade } : { ok: true };
        },

        executeAdvanceSimulation(
            game: GameRecord,
            now: number,
            elapsedSeconds: number
        ): AdvanceSimulationServerResult {
            const state = active.state;
            const prevEventLogLen = state.eventLog?.length ?? 0;
            const prevMacroHistoryLen = state.macroHistory?.length ?? 0;
            const accumulatedDays = active.accumulatedDays;

            const tickResult = advanceSimulation({
                state,
                players: game.players,
                elapsedSeconds,
                accumulatedDays,
                nowMs: now,
                broadcastState: active.broadcastState
            });

            // Sync persisted cursor back to entry
            active.accumulatedDays = tickResult.accumulatedDays;

            const presentationDeltas = buildSimulationPresentation(
                state,
                game.players,
                prevEventLogLen,
                prevMacroHistoryLen,
                tickResult.daysProcessed,
                tickResult.policyResolved,
                tickResult.gameCompleted
            );

            return {
                daysProcessed: tickResult.daysProcessed,
                policyResolved: tickResult.policyResolved,
                stateMutated: tickResult.stateMutated,
                gameCompleted: tickResult.gameCompleted,
                newAccumulatedDays: tickResult.accumulatedDays,
                presentationDeltas,
                endReason: tickResult.endReason,
                winnerCompanyId: tickResult.winnerCompanyId
            };
        },

        executeProposalAction(
            game: GameRecord,
            action: SingularityProposalAction
        ): ProposalActionServerResult {
            if (!game.gameState) {
                throw new Error('Game state not available for proposal action');
            }
            const state = game.gameState;

            if (action.type === 'proposal_create') {
                const proposal = createProposal(
                    action.fromCompanyId,
                    action.toCompanyId,
                    action.proposalType,
                    action.terms,
                    state
                );

                const companies = resolveCompaniesMap(state);
                const players = resolvePlayersList(game, companies);
                const toPlayer = players.find(p => {
                    const cid = p.companyId ?? findCompanyIdByFounderId(companies, p.playerId);
                    return cid === action.toCompanyId;
                });

                let presentation: SingularityActionPresentation = { proposalId: proposal.id };

                if (toPlayer?.isAI) {
                    const toCompany = companies.get(action.toCompanyId);
                    if (toCompany) {
                        const difficulty = state.config?.aiDifficulty ?? 'medium';
                        const aiResp = evaluateProposalForAI(proposal, state, toCompany.id, difficulty);
                        const respondResult = respondToProposal(proposal.id, aiResp.response, state);
                        if (respondResult.success) {
                            presentation = {
                                ...presentation,
                                aiResponse: aiResp.response,
                                newProposalId: respondResult.newProposalId,
                                acquisitionImpact: respondResult.acquisitionImpact,
                                playerDealEventId: respondResult.playerDealEventId
                            };
                        }
                    }
                }

                if (applyGameEndChecks(game, state)) {
                    appendGameEndEvent(state, game);
                }

                logger.debug(`[serverContext] proposal_create id=${proposal.id} from=${action.fromCompanyId} to=${action.toCompanyId}`);
                return { ok: true, presentation };
            }

            if (action.type === 'proposal_respond') {
                const result = respondToProposal(
                    action.proposalId,
                    action.response,
                    state,
                    action.counterTerms
                );
                if (!result.success) {
                    throw new Error(result.error ?? 'Failed to respond to proposal');
                }

                if (applyGameEndChecks(game, state)) {
                    appendGameEndEvent(state, game);
                }

                const presentation: SingularityActionPresentation = {
                    newProposalId: result.newProposalId,
                    acquisitionImpact: result.acquisitionImpact,
                    playerDealEventId: result.playerDealEventId
                };
                return { ok: true, presentation };
            }

            throw new Error(`Unknown proposal action type: ${(action as { type: string }).type}`);
        }
    };
}
