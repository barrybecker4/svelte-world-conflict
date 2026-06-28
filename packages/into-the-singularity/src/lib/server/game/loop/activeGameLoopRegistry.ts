import type { GameRecord, GameState } from '$lib/game/types';
import type { ActiveLoopEntry } from './gameLoopMerge';
import { hydrateGameState, createSharePriceSidecar } from '$lib/game/simulation/hydrateGameState';

const activeLoops = new Map<string, ActiveLoopEntry>();

export function hasActiveLoop(gameId: string): boolean {
    return activeLoops.has(gameId);
}

export function deleteActiveLoop(gameId: string): boolean {
    return activeLoops.delete(gameId);
}

export function getActiveLoop(gameId: string): ActiveLoopEntry | undefined {
    return activeLoops.get(gameId);
}

export function getActiveLoopIds(): string[] {
    return Array.from(activeLoops.keys());
}

export function getActiveGameState(gameId: string): GameState | null {
    const active = activeLoops.get(gameId);
    return active ? active.state : null;
}

export function getOrCreateActiveLoop(gameId: string, gameState: GameState, game: GameRecord): ActiveLoopEntry {
    const now = Date.now();
    const existing = activeLoops.get(gameId);
    if (existing) {
        // Re-hydrate state (normalise policy shape etc.) and refresh record
        hydrateGameState(existing.state);
        existing.broadcastState = createSharePriceSidecar(existing.state);
        existing.game = game;
        existing.lastTick = now;
        return existing;
    }
    hydrateGameState(gameState);
    const created: ActiveLoopEntry = {
        state: gameState,
        broadcastState: createSharePriceSidecar(gameState),
        game,
        lastTick: now,
        lastBroadcast: now,
        lastSaveAt: 0,
        // Restore persisted fractional-day cursor (ADR 0009)
        accumulatedDays: gameState.simulationAccumulatedDays ?? 0
    };
    activeLoops.set(gameId, created);
    return created;
}

export function setActiveLoop(gameId: string, entry: ActiveLoopEntry): void {
    activeLoops.set(gameId, entry);
}
