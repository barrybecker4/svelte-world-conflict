import type { WarfrontState } from '$lib/game/entities/gameTypes';
import type { WarfrontAction } from '$lib/game/actions/types';
import { reduceWarfront } from '$lib/game/actions/reduce';
import { normalizeWarfrontState } from '$lib/game/maps/normalizeArena';
import {
    createActionSyncClient,
    type ActionSyncApplyResult,
    type ActionSyncClient
} from 'multiplayer-framework/shared';

/** Deep-clone authoritative state before reducer mutation or Svelte $state assignment.
 *  JSON round-trip: packs walkable, drops runtime walkableGrid, then re-normalizes. */
export function cloneGameState(state: WarfrontState): WarfrontState {
    const json = JSON.stringify(state, (key, value) => (key === 'walkableGrid' ? undefined : value));
    return normalizeWarfrontState(JSON.parse(json) as WarfrontState);
}

export interface WarfrontSyncState {
    state: WarfrontState | null;
    localSeq: number;
}

export class WarfrontSyncClient {
    private readonly client: ActionSyncClient<WarfrontState, WarfrontAction> = createActionSyncClient({
        reduce: reduceWarfront,
        clone: cloneGameState,
        prevMode: 'reference',
        getActionSeq: state => state.actionSeq,
        afterCloneSnapshot: normalizeWarfrontState
    });

    getSnapshot(): WarfrontSyncState {
        const snap = this.client.getSnapshot();
        return { state: snap.state, localSeq: snap.localSeq };
    }

    onStateChange(callback: (state: WarfrontState, prev: WarfrontState | null) => void): void {
        this.client.onStateChange((state, prev) => callback(state, prev));
    }

    applySnapshot(gameState: WarfrontState, seq: number, lastUpdateAt?: number): void {
        this.client.applySnapshot(gameState, seq, lastUpdateAt);
    }

    applyAction(seq: number, action: WarfrontAction, lastUpdateAt?: number): ActionSyncApplyResult {
        return this.client.applyAction(seq, action, lastUpdateAt);
    }

    applyLocalAction(action: WarfrontAction): void {
        this.client.applyLocalAction(action);
    }

    reset(initial: WarfrontState, seq?: number): void {
        this.client.reset(initial, seq);
    }
}
