import type { GameRecord, GameState } from '$lib/game/types';
import { GameLoop } from './GameLoop';
import type { ActiveLoopEntry } from './gameLoopMerge';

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
    return active ? active.loop.getState() : null;
}

export function getOrCreateActiveLoop(gameId: string, gameState: GameState, game: GameRecord): ActiveLoopEntry {
    const now = Date.now();
    const existing = activeLoops.get(gameId);
    if (existing) {
        existing.loop = new GameLoop(existing.loop.getState());
        existing.game = game;
        existing.lastTick = now;
        return existing;
    }
    const created: ActiveLoopEntry = {
        loop: new GameLoop(gameState),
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
