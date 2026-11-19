import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';
import type { SpaceWarAction } from '#lib/game/actions/types.js';
import { reduceSpaceWar } from '#lib/game/actions/reduce.js';
import {
    createActionSyncClient,
    type ActionSyncApplyResult,
    type ActionSyncClient
} from 'multiplayer-framework/shared';
import { migrateSpaceWarState } from '#lib/game/simulation/shipPhysics.js';

/** Deep-clone authoritative state before reducer mutation or Svelte $state assignment.
 *  JSON round-trip: game state is JSON-serializable and this works on Svelte $state/$props proxies. */
export function cloneGameState(state: SpaceWarState): SpaceWarState {
    return JSON.parse(JSON.stringify(state)) as SpaceWarState;
}

export interface SpaceWarSyncState {
    state: SpaceWarState | null;
    localSeq: number;
}

export class SpaceWarSyncClient {
    private readonly client: ActionSyncClient<SpaceWarState, SpaceWarAction> = createActionSyncClient({
        reduce: reduceSpaceWar,
        clone: cloneGameState,
        prevMode: 'reference',
        getActionSeq: state => state.actionSeq,
        afterCloneSnapshot: migrateSpaceWarState
    });

    getSnapshot(): SpaceWarSyncState {
        const snap = this.client.getSnapshot();
        return { state: snap.state, localSeq: snap.localSeq };
    }

    onStateChange(callback: (state: SpaceWarState, prev: SpaceWarState | null) => void): void {
        this.client.onStateChange((state, prev) => callback(state, prev));
    }

    applySnapshot(gameState: SpaceWarState, seq: number, lastUpdateAt?: number): void {
        this.client.applySnapshot(gameState, seq, lastUpdateAt);
    }

    applyAction(seq: number, action: SpaceWarAction, lastUpdateAt?: number): ActionSyncApplyResult {
        return this.client.applyAction(seq, action, lastUpdateAt);
    }

    applyLocalAction(action: SpaceWarAction): void {
        this.client.applyLocalAction(action);
    }

    reset(initial: SpaceWarState, seq?: number): void {
        this.client.reset(initial, seq);
    }
}
