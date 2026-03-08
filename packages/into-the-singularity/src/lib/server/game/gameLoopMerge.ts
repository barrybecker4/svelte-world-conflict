import type { GameState, GameRecord } from '$lib/game/types';
import { GameLoop } from './GameLoop';
import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';
import type { GameStorage } from '../storage/GameStorage';

export interface ActiveLoopEntry {
    loop: GameLoop;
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
export function mergeMacroHistoryIfLonger(
    freshDeserialized: GameState,
    prevState: GameState
): GameState {
    const prevCount = (prevState.macroHistory ?? []).length;
    const freshCount = (freshDeserialized.macroHistory ?? []).length;
    if (prevCount > freshCount && prevState.macroHistory && prevState.macroHistory.length > 0) {
        return { ...freshDeserialized, macroHistory: prevState.macroHistory };
    }
    return freshDeserialized;
}

/**
 * Reload game from storage after version conflict and update active loop with merged state.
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
    const prevState = active.loop.getState();
    const freshDeserialized = deserializeGameState(fresh.gameState);
    const mergedState = mergeMacroHistoryIfLonger(freshDeserialized, prevState);
    active.game = fresh;
    active.loop = new GameLoop(mergedState);
    return fresh;
}
