import type { TimePeriod } from '#lib/game/macro/macroHistory.js';
import type { GameState, GameStateData } from '#lib/game/types.js';
import { logger } from 'multiplayer-framework/shared';
import {
    fetchMacroHistory,
    getRefreshIntervalMs,
    shouldStoreFetchedMacroHistory,
    type MacroHistoryFetchResult
} from './useMacroHistory';

export type UpdateGameStateFn = (state: GameStateData | GameState, playerId?: string, gameId?: string) => void;

/**
 * Environment passed from chart pages so refresh logic stays testable without Svelte.
 */
export interface MacroHistorySyncEnv {
    getGameId: () => string | null;
    getTimePeriod: () => TimePeriod;
    getMacroHistoryForCharts: () => MacroHistoryFetchResult | null;
    setMacroHistoryForCharts: (v: MacroHistoryFetchResult | null) => void;
    getRefreshIntervalId: () => ReturnType<typeof setInterval> | null;
    setRefreshIntervalId: (id: ReturnType<typeof setInterval> | null) => void;
}

export interface MacroHistoryRefreshOptions {
    /** When true, skip starting the interval if document.hidden; interval callback also no-ops while hidden. */
    skipIfDocumentHidden?: boolean;
}

/**
 * Macro history is not always fully replicated over the game WebSocket; these pages poll
 * `/api/game/:id/macro-history` on an interval keyed by chart time period. Visibility pausing
 * avoids background tab churn (Markets / World only).
 */
export function useMacroHistoryPageSync(env: MacroHistorySyncEnv) {
    async function refetchMacroHistory(): Promise<void> {
        const gameId = env.getGameId();
        if (!gameId) return;
        const result = await fetchMacroHistory(gameId);
        if (!result) return;
        if (!shouldStoreFetchedMacroHistory(env.getMacroHistoryForCharts(), result)) return;
        env.setMacroHistoryForCharts(result);
    }

    function clearRefreshInterval(): void {
        const id = env.getRefreshIntervalId();
        if (id) {
            clearInterval(id);
            env.setRefreshIntervalId(null);
        }
    }

    function setupRefreshInterval(options: MacroHistoryRefreshOptions = {}): void {
        clearRefreshInterval();
        const gameId = env.getGameId();
        if (!gameId || typeof setInterval === 'undefined') return;
        if (options.skipIfDocumentHidden && typeof document !== 'undefined' && document.hidden) return;
        const ms = getRefreshIntervalMs(env.getTimePeriod());
        env.setRefreshIntervalId(
            setInterval(() => {
                if (options.skipIfDocumentHidden && typeof document !== 'undefined' && document.hidden) {
                    return;
                }
                void refetchMacroHistory();
            }, ms)
        );
    }

    function onVisibilityChange(): void {
        if (typeof document === 'undefined') return;
        if (document.hidden) {
            clearRefreshInterval();
            return;
        }
        if (env.getGameId()) setupRefreshInterval({ skipIfDocumentHidden: true });
    }

    return { refetchMacroHistory, setupRefreshInterval, onVisibilityChange, clearRefreshInterval };
}

/**
 * Best-effort hydration from REST when opening a chart tab; complements WebSocket snapshots.
 */
export function hydrateGameStateFromApi(gameId: string, updateGameState: UpdateGameStateFn): void {
    if (typeof fetch === 'undefined') return;
    fetch(`/api/game/${gameId}/state`, { cache: 'no-store' })
        .then(r => (r.ok ? r.json() : null))
        .then((data: unknown) => {
            const d = data as { gameState?: GameStateData | GameState; gameId?: string } | null;
            if (d?.gameState) updateGameState(d.gameState, undefined, d.gameId ?? gameId);
        })
        .catch((error: unknown) => {
            logger.warn('hydrateGameStateFromApi failed:', error);
        });
}
