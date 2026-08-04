import type { SnakeState } from '$lib/game/entities/gameTypes';
import type { SnakeAction } from '$lib/game/actions/types';
import { reduceSnake } from '$lib/game/actions/reduce';
import {
    createActionSyncClient,
    type ActionSyncApplyResult,
    type ActionSyncClient
} from 'multiplayer-framework/shared';

/** Deep-clone authoritative state before reducer mutation or Svelte $state assignment.
 *  JSON round-trip: game state is JSON-serializable and this works on Svelte $state/$props proxies. */
export function cloneGameState(state: SnakeState): SnakeState {
    return JSON.parse(JSON.stringify(state)) as SnakeState;
}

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
        this.client.onStateChange((state, prev) => callback(state, prev));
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
