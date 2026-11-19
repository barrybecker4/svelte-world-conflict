import type { SnakeState } from '#lib/game/entities/gameTypes.js';
import type { SnakeAction } from '#lib/game/actions/types.js';
import { reduceSnake } from '#lib/game/actions/reduce.js';
import {
    createActionSyncClient,
    type ActionSyncApplyResult,
    type ActionSyncClient
} from 'multiplayer-framework/shared';
import { cloneGameState } from './cloneGameState';

export { cloneGameState } from './cloneGameState';

export interface SnakeSyncState {
    state: SnakeState | null;
    localSeq: number;
}

export class SnakeSyncClient {
    private readonly client: ActionSyncClient<SnakeState, SnakeAction> = createActionSyncClient({
        reduce: reduceSnake,
        clone: cloneGameState,
        prevMode: 'reference',
        getActionSeq: state => state.actionSeq
    });

    getSnapshot(): SnakeSyncState {
        const snap = this.client.getSnapshot();
        return { state: snap.state, localSeq: snap.localSeq };
    }

    onStateChange(callback: (state: SnakeState, prev: SnakeState | null) => void): void {
        this.client.onStateChange(callback);
    }

    applySnapshot(gameState: SnakeState, seq: number, lastUpdateAt?: number): void {
        this.client.applySnapshot(gameState, seq, lastUpdateAt);
    }

    applyAction(seq: number, action: SnakeAction, lastUpdateAt?: number): ActionSyncApplyResult {
        return this.client.applyAction(seq, action, lastUpdateAt);
    }

    advanceSeq(seq: number): ActionSyncApplyResult {
        return this.client.advanceSeq(seq);
    }

    applyLocalAction(action: SnakeAction): void {
        this.client.applyLocalAction(action);
    }

    reset(initial: SnakeState, seq?: number): void {
        this.client.reset(initial, seq);
    }
}
