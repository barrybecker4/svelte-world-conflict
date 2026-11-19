import type { GameState, GameRecord } from '#lib/game/types.js';
import { deserializeGameState } from '#lib/game/state/gameStateDeserializer.js';
import type { GameStorage } from '../../storage/GameStorage';
import { hydrateGameState, createSharePriceSidecar } from '#lib/game/simulation/hydrateGameState.js';
import type { SharePriceBroadcastState } from '#lib/game/simulation/companyDaily.js';

export interface ActiveLoopEntry {
    state: GameState;
    broadcastState: SharePriceBroadcastState;
    game: GameRecord;
    lastTick: number;
    lastBroadcast: number;
    lastSaveAt: number;
    accumulatedDays: number;
}

/**
 * When our cached state has more macroHistory entries than the fresh state (e.g. we advanced
 * time but save failed), keep our longer macroHistory so chart data is not lost.
 */
export function mergeMacroHistoryIfLonger(freshDeserialized: GameState, prevState: GameState): GameState {
    const prevCount = (prevState.macroHistory ?? []).length;
    const freshCount = (freshDeserialized.macroHistory ?? []).length;
    if (prevCount > freshCount && prevState.macroHistory && prevState.macroHistory.length > 0) {
        return { ...freshDeserialized, macroHistory: prevState.macroHistory };
    }
    return freshDeserialized;
}

function activateGameState(state: GameState): { state: GameState; broadcastState: SharePriceBroadcastState } {
    hydrateGameState(state);
    return { state, broadcastState: createSharePriceSidecar(state) };
}

/**
 * When another Pages instance (or the DO tick path) saved a newer `lastUpdateAt`, this worker's
 * cached entry still holds old policy votes / pending questions. Reload from the DO before ticking
 * so multiplayer policy resolution and time pause match storage (avoids stuck "everyone voted" UI).
 */
export async function reloadActiveLoopIfStorageIsNewer(
    gameId: string,
    storage: GameStorage,
    active: ActiveLoopEntry
): Promise<void> {
    const meta = await storage.getGameMeta(gameId);
    if (!meta) return;
    const local = active.game.lastUpdateAt ?? 0;
    if (meta.lastUpdateAt <= local) return;
    const fresh = await storage.getGame(gameId);
    if (!fresh?.gameState || fresh.status === 'COMPLETED') return;
    const freshDeserialized = deserializeGameState(fresh.gameState);
    const mergedState = mergeMacroHistoryIfLonger(freshDeserialized, active.state);
    active.game = fresh;
    const activated = activateGameState(mergedState);
    active.state = activated.state;
    active.broadcastState = activated.broadcastState;
}

/**
 * Reload game from storage after version conflict and update active entry with merged state.
 * Returns the fresh GameRecord, or null if not found. Caller should delete from activeLoops
 * when fresh.status === 'COMPLETED'.
 */
export async function reloadAndMergeGameStateAfterConflict(
    gameId: string,
    storage: GameStorage,
    active: ActiveLoopEntry | undefined
): Promise<GameRecord | null> {
    const fresh = await storage.getGame(gameId);
    if (!fresh) return null;
    if (fresh.status === 'COMPLETED') return fresh;
    if (!active || !fresh.gameState) return fresh;
    const freshDeserialized = deserializeGameState(fresh.gameState);
    const mergedState = mergeMacroHistoryIfLonger(freshDeserialized, active.state);
    active.game = fresh;
    const activated = activateGameState(mergedState);
    active.state = activated.state;
    active.broadcastState = activated.broadcastState;
    return fresh;
}
