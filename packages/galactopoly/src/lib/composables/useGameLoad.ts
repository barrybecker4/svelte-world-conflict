/**
 * Composable for loading game state and refreshing on version/connection errors
 */
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import type { GalactopolyActionPresentation } from '#lib/game/actions/types.js';
import { hydrateEvents } from '#lib/client/stores/playerEventStore.js';
import { stashOpeningPresentation } from '#lib/client/stores/pendingOpeningPresentation.js';
import { logger } from 'multiplayer-framework/shared';

function delay(ms: number): Promise<void> {
    return new Promise(r => setTimeout(r, ms));
}

export interface UseGameLoadCallbacks {
    setGameState: (state: GalactopolyGameStateData | null) => void;
    setLoading: (loading: boolean) => void;
    setError: (error: string | null) => void;
}

export interface UseGameLoadReturn {
    loadGame: () => Promise<void>;
    refreshIfOutOfDate: (err: unknown) => Promise<boolean>;
}

type GameStateResponse = {
    status?: string;
    gameState?: GalactopolyGameStateData | null;
    openingPresentation?: GalactopolyActionPresentation;
};

/**
 * Load game state from API and optionally refresh on version/connection errors
 */
export function useGameLoad(getGameId: () => string, callbacks: UseGameLoadCallbacks): UseGameLoadReturn {
    const { setGameState, setLoading, setError } = callbacks;
    let hasHydrated = false;

    async function loadGame(): Promise<void> {
        setLoading(true);
        setError(null);
        const isFirstHydrate = !hasHydrated;
        try {
            const gameId = getGameId();
            const apiClient = new GameApiClient(gameId);
            const response = (await apiClient.getGameState()) as GameStateResponse;

            if (!response) {
                throw new Error('No response from server');
            }

            logger.info(
                `[GalactopolyGame] loadGame response: status=${response.status}, hasGameState=${!!response.gameState}, hasOpeningPresentation=${!!response.openingPresentation}`
            );

            // Durable path: GET carries opening AI presentation when create/start stash was missed
            if (response.openingPresentation) {
                stashOpeningPresentation(gameId, response.openingPresentation);
            }

            if (response.gameState) {
                if (isFirstHydrate) {
                    // Restore persisted log (or clear when history is empty / older games)
                    hydrateEvents(response.gameState.playerEventHistory);
                }
                setGameState(response.gameState);
                hasHydrated = true;
                setLoading(false);
            } else if (response.status === 'PENDING') {
                throw new Error('Game has not started yet');
            } else {
                throw new Error(
                    `Game state not available - status: ${response.status}, gameState: ${response.gameState === null ? 'null' : 'undefined'}`
                );
            }
        } catch (err) {
            logger.error('[GalactopolyGame] Error in loadGame:', err);
            setError(err instanceof Error ? err.message : 'Failed to load game');
            setLoading(false);
            throw err;
        }
    }

    async function refreshIfOutOfDate(err: unknown): Promise<boolean> {
        const message = err instanceof Error ? err.message : '';
        const unreachable = message === 'Could not reach game server. Please check your connection and try again.';
        if (message === 'Not your turn' || message === 'Version conflict' || message === 'No active auction') {
            try {
                await loadGame();
                setError(null);
                return true;
            } catch {
                throw err;
            }
        }
        if (unreachable) {
            const retryDelaysMs = [0, 2000, 5000];
            for (let i = 0; i < retryDelaysMs.length; i++) {
                if (i > 0) await delay(retryDelaysMs[i]);
                try {
                    await loadGame();
                    setError(null);
                    return true;
                } catch {
                    if (i < retryDelaysMs.length - 1) {
                        setError('Connection lost. Retrying...');
                    } else {
                        return false;
                    }
                }
            }
            return false;
        }
        return false;
    }

    return { loadGame, refreshIfOutOfDate };
}
