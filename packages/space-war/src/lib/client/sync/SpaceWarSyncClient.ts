import type { SpaceWarState } from '$lib/game/entities/gameTypes';
import type { SpaceWarAction } from '$lib/game/actions/types';
import { reduceSpaceWar } from '$lib/game/actions/reduce';
import { createActionSyncClient, type ActionSyncClient } from 'multiplayer-framework/shared';
import { migrateSpaceWarState } from '$lib/game/simulation/shipPhysics';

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

    applyAction(seq: number, action: SpaceWarAction, lastUpdateAt?: number): boolean {
        return this.client.applyAction(seq, action, lastUpdateAt) === 'ok';
    }

    async resyncFromRoom(
        loadGame: (gameId: string) => Promise<{ gameState?: SpaceWarState; lastUpdateAt?: number } | null>,
        gameId: string
    ): Promise<void> {
        await this.client.resyncFromRoom(async id => {
            const loaded = await loadGame(id);
            const gs = loaded?.gameState;
            if (!gs) return null;
            return { gameState: gs, lastUpdateAt: loaded.lastUpdateAt };
        }, gameId, loaded => ({ seq: loaded.gameState.actionSeq, lastUpdateAt: loaded.lastUpdateAt }));
    }

    reset(initial: SpaceWarState, seq?: number): void {
        this.client.reset(initial, seq);
    }
}
