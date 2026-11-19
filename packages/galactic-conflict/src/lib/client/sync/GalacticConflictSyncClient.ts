import type { GalacticGameStateData } from '#lib/game/entities/gameTypes.js';
import type { GalacticConflictAction } from '#lib/game/actions/types.js';
import { reduceGalacticConflict } from '#lib/game/actions/reduce.js';
import {
    createActionSyncClient,
    type ActionSyncClient
} from 'multiplayer-framework/shared';

export interface GalacticConflictSyncState {
    state: GalacticGameStateData | null;
    localSeq: number;
}

export class GalacticConflictSyncClient {
    private readonly client: ActionSyncClient<GalacticGameStateData, GalacticConflictAction> =
        createActionSyncClient({
            reduce: reduceGalacticConflict,
            prevMode: 'none'
        });

    getSnapshot(): GalacticConflictSyncState {
        const snap = this.client.getSnapshot();
        return { state: snap.state, localSeq: snap.localSeq };
    }

    onStateChange(callback: (state: GalacticGameStateData, action?: GalacticConflictAction) => void): void {
        this.client.onStateChange((state, _prev, action) => callback(state, action));
    }

    applySnapshot(gameState: GalacticGameStateData, seq: number, lastUpdateAt?: number): void {
        this.client.applySnapshot(gameState, seq, lastUpdateAt);
    }

    applyAction(
        seq: number,
        action: GalacticConflictAction,
        lastUpdateAt?: number
    ): 'ok' | 'duplicate' | 'gap' | 'no_state' {
        const result = this.client.applyAction(seq, action, lastUpdateAt);
        return result === 'stale' ? 'duplicate' : result;
    }

    async resyncFromRoom(
        loadGame: (gameId: string) => Promise<{ gameState?: GalacticGameStateData; actionSeq?: number } | null>,
        gameId: string
    ): Promise<void> {
        await this.client.resyncFromRoom(loadGame, gameId);
    }

    reset(initial: GalacticGameStateData, seq?: number): void {
        this.client.reset(initial, seq);
    }
}
