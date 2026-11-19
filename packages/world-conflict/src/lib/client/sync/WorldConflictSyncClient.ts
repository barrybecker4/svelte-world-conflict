import type { GameStateData } from '#lib/game/entities/gameTypes.js';
import type { WorldConflictAction } from '#lib/game/actions/types.js';
import { reduceWorldConflict } from '#lib/game/actions/reduce.js';
import { createActionSyncClient, type ActionSyncClient } from 'multiplayer-framework/shared';

export interface WorldConflictSyncState {
    state: GameStateData | null;
    localSeq: number;
    prevState: GameStateData | null;
}

export class WorldConflictSyncClient {
    private readonly client: ActionSyncClient<GameStateData, WorldConflictAction> = createActionSyncClient({
        reduce: reduceWorldConflict,
        prevMode: 'clone'
    });

    getSnapshot(): WorldConflictSyncState {
        return this.client.getSnapshot();
    }

    onStateChange(
        callback: (state: GameStateData, prev: GameStateData | null, action?: WorldConflictAction) => void
    ): void {
        this.client.onStateChange(callback);
    }

    applySnapshot(gameState: GameStateData, seq: number, lastUpdateAt?: number): void {
        this.client.applySnapshot(gameState, seq, lastUpdateAt);
    }

    applyAction(seq: number, action: WorldConflictAction, lastUpdateAt?: number): boolean {
        return this.client.applyAction(seq, action, lastUpdateAt) === 'ok';
    }

    async resyncFromRoom(
        loadGame: (gameId: string) => Promise<{ worldConflictState?: GameStateData; lastMoveAt?: number } | null>,
        gameId: string
    ): Promise<void> {
        await this.client.resyncFromRoom(async id => {
            const loaded = await loadGame(id);
            const gs = loaded?.worldConflictState;
            if (!gs) return null;
            return { gameState: gs, lastUpdateAt: loaded.lastMoveAt };
        }, gameId);
    }

    reset(initial: GameStateData, seq?: number): void {
        this.client.reset(initial, seq);
    }
}
