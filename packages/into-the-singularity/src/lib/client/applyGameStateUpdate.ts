import { get } from 'svelte/store';
import { gameState, updateGameState } from '$lib/stores/gameState';
import { logger } from 'multiplayer-framework/shared';
import { getMyCompanyFromState, getTimeVoteFromState } from './getMyCompanyFromState';
import type { GameStateData, Company } from '$lib/game/types';

export interface ApplyGameStateUpdateOptions {
    gameStateData: GameStateData;
    playerId: string | null;
    gameId: string | null;
    getHasSentReconnect: () => boolean;
    setHasSentReconnect: (value: boolean) => void;
    requestedTimeRate: number;
    sendTimeRateVote: (rate: number, retryCount: number) => Promise<void>;
    getCurrentCompany: () => Company | null;
    onApplied: (company: Company | null) => void;
}

/**
 * Apply a game state update (from WebSocket or tick): preserve local time vote,
 * update store, optionally send reconnect + time vote, restore local vote, then notify caller.
 */
export function applyGameStateUpdate(options: ApplyGameStateUpdateOptions): void {
    const {
        gameStateData,
        playerId,
        gameId,
        getHasSentReconnect,
        setHasSentReconnect,
        requestedTimeRate,
        sendTimeRateVote,
        getCurrentCompany,
        onApplied
    } = options;

    const currentState = get(gameState);
    const localVote = playerId && currentState?.timeControl.playerVotes.get(playerId);
    const serverVote = getTimeVoteFromState(
        gameStateData as { timeControl?: { playerVotes: Record<string, number> } },
        playerId
    );
    const shouldPreserveLocalVote =
        localVote !== undefined && localVote !== serverVote;

    const pendingInState = gameStateData?.macro?.pendingPolicyQuestions;
    if (pendingInState?.length) {
        logger.info(
            `[applyGameStateUpdate] ${pendingInState.length} pending policy question(s): [${pendingInState.map((pq: { question?: { id?: string } }) => pq.question?.id).join(', ')}]`
        );
    }

    updateGameState(gameStateData, playerId);

    if (playerId && gameId && !getHasSentReconnect()) {
        const myCompany = getMyCompanyFromState(gameStateData, playerId);
        if (myCompany?.status === 'active') {
            setHasSentReconnect(true);
            fetch(`/api/game/${gameId}/player-event`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'reconnect', playerId, timestamp: Date.now() })
            }).catch(() => {});
            const rate =
                typeof serverVote === 'number' ? serverVote : requestedTimeRate;
            sendTimeRateVote(rate, 0);
        }
    }

    if (shouldPreserveLocalVote && playerId && typeof localVote === 'number') {
        const updatedState = get(gameState);
        if (updatedState) {
            updatedState.timeControl.playerVotes.set(playerId, localVote);
        }
    }

    onApplied(getCurrentCompany());
}
