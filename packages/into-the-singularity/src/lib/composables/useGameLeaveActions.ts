/**
 * Boot-vote, bankruptcy, and leave-game HTTP actions extracted from `GameView.svelte`.
 */
import { goto } from '$app/navigation';
import { logger } from 'multiplayer-framework/shared';
import { fetchWithConflictRetry } from '#lib/utils/fetchWithConflictRetry.js';

export interface GameLeaveActionsDeps {
    getGameId(): string | null;
    getPlayerId(): string | null;
    isSpectator(): boolean;
    getIsSendingBootVote(): boolean;
    setIsSendingBootVote(value: boolean): void;
    setHasQuitGame(value: boolean): void;
}

export function useGameLeaveActions(deps: GameLeaveActionsDeps) {
    async function sendBootVote() {
        const gameId = deps.getGameId();
        const playerId = deps.getPlayerId();
        if (deps.isSpectator() || !gameId || !playerId || deps.getIsSendingBootVote()) return;
        deps.setIsSendingBootVote(true);
        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'boot_vote', playerId, data: {} })
            });
            if (!response.ok) {
                const jsonPromise = response.json();
                const errorPayload = await jsonPromise.catch(() => ({ error: 'Failed' }));
                logger.warn('[GameView] Boot vote failed:', errorPayload);
            }
        } finally {
            deps.setIsSendingBootVote(false);
        }
    }

    async function declareBankruptcy() {
        const gameId = deps.getGameId();
        const playerId = deps.getPlayerId();
        if (deps.isSpectator() || !gameId || !playerId) return;
        try {
            const response = await fetchWithConflictRetry(
                `/api/game/${gameId}/action`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'declare_bankruptcy',
                        playerId,
                        data: {}
                    })
                },
                { maxRetries: 3 }
            );
            if (!response.ok) {
                const textPromise = response.text();
                const errorText = await textPromise.catch(() => '');
                throw new Error(errorText || 'Failed to declare bankruptcy');
            }
            deps.setHasQuitGame(true);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            logger.error('[GameView] Failed to declare bankruptcy:', error);
            alert(`Failed to declare bankruptcy: ${message}`);
        }
    }

    async function handleLeaveToHome() {
        if (deps.isSpectator()) {
            goto('/');
            return;
        }
        const gameId = deps.getGameId();
        const playerId = deps.getPlayerId();
        if (gameId && playerId) {
            try {
                await fetch(`/api/game/${gameId}/leave`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ playerId })
                });
            } catch (e) {
                logger.warn('[GameView] Leave API failed (navigating anyway):', e);
            }
        }
        goto('/');
    }

    return { sendBootVote, declareBankruptcy, handleLeaveToHome };
}
