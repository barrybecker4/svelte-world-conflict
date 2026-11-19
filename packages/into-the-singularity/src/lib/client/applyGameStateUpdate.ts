import { get } from 'svelte/store';
import { gameState, updateGameState } from '#lib/stores/gameState.js';
import { logger } from 'multiplayer-framework/shared';
import { getMyCompanyFromState, getTimeVoteFromState } from './getMyCompanyFromState';
import type { GameStateData, Company } from '#lib/game/types.js';

export interface ApplyGameStateUpdateOptions {
    gameStateData: GameStateData;
    playerId: string | null;
    gameId: string | null;
    /** From GameRecord / tick / WS — enables stale snapshot rejection in `updateGameState`. */
    gameStateLastUpdateAt?: number;
    /** When true, always apply (e.g. policy_vote response must win over lastUpdateAt ordering). */
    gameStateForceApply?: boolean;
    getHasSentReconnect: () => boolean;
    setHasSentReconnect: (value: boolean) => void;
    requestedTimeRate: number;
    sendTimeRateVote: (rate: number) => Promise<void>;
    getCurrentCompany: () => Company | null;
    onApplied: (company: Company | null) => void;
}

function sendReconnectRequest(gameId: string, playerId: string): void {
    const url = `/api/game/${gameId}/player-event`;
    const options = {
        method: 'POST' as const,
        headers: { 'Content-Type': 'application/json' as const },
        body: JSON.stringify({ type: 'reconnect', playerId, timestamp: Date.now() })
    };
    fetch(url, options).catch(err => {
        logger.warn('[applyGameStateUpdate] Reconnect player-event failed', err);
    });
}

function sendReconnectAndTimeVote(
    playerId: string | null,
    gameId: string | null,
    gameStateData: GameStateData,
    serverVote: number | undefined,
    requestedTimeRate: number,
    getHasSentReconnect: () => boolean,
    setHasSentReconnect: (value: boolean) => void,
    sendTimeRateVote: (rate: number) => Promise<void>
): void {
    if (!playerId || !gameId || getHasSentReconnect()) return;
    const myCompany = getMyCompanyFromState(gameStateData, playerId);
    if (!myCompany || myCompany.status !== 'active') return;
    setHasSentReconnect(true);
    sendReconnectRequest(gameId, playerId);
    const rate = typeof serverVote === 'number' ? serverVote : requestedTimeRate;
    // Defer so this turn’s applyGameStateUpdate stack finishes before the next POST /action (time_vote),
    // avoiding a rare race where time_vote is processed before the prior action’s save is visible.
    queueMicrotask(() => {
        void sendTimeRateVote(rate);
    });
}

function restoreLocalTimeVoteIfNeeded(
    shouldPreserveLocalVote: boolean,
    playerId: string | null,
    localVote: number | undefined
): void {
    if (!shouldPreserveLocalVote || !playerId || typeof localVote !== 'number') return;
    const updatedState = get(gameState);
    if (!updatedState) return;
    const playerVotes = updatedState.timeControl.playerVotes;
    playerVotes.set(playerId, localVote);
    delete updatedState.serverActualTimeRate;
    updateGameState(updatedState, playerId);
}

function prepareUpdateContext(options: ApplyGameStateUpdateOptions): {
    localVote: number | undefined;
    serverVote: number | undefined;
    shouldPreserveLocalVote: boolean;
} {
    const currentState = get(gameState);
    const timeControl = currentState?.timeControl;
    const localVote = options.playerId && timeControl ? timeControl.playerVotes.get(options.playerId) : undefined;
    const serverVote = getTimeVoteFromState(options.gameStateData, options.playerId);
    const shouldPreserveLocalVote = localVote !== undefined && localVote !== serverVote;
    return { localVote, serverVote, shouldPreserveLocalVote };
}

/**
 * Apply a game state update (from WebSocket or tick): preserve local time vote,
 * update store, optionally send reconnect + time vote, restore local vote, then notify caller.
 */
export function applyGameStateUpdate(options: ApplyGameStateUpdateOptions): void {
    const context = prepareUpdateContext(options);
    updateGameState(options.gameStateData, options.playerId, options.gameId, {
        lastUpdateAt: options.gameStateLastUpdateAt,
        forceApply: options.gameStateForceApply
    });
    sendReconnectAndTimeVote(
        options.playerId,
        options.gameId,
        options.gameStateData,
        context.serverVote,
        options.requestedTimeRate,
        options.getHasSentReconnect,
        options.setHasSentReconnect,
        options.sendTimeRateVote
    );
    restoreLocalTimeVoteIfNeeded(context.shouldPreserveLocalVote, options.playerId, context.localVote);
    const currentCompany = options.getCurrentCompany();
    options.onApplied(currentCompany);
}
