import type { WarfrontState } from '$lib/game/entities/gameTypes';
import type { WarfrontAction } from '$lib/game/actions/types';
import { reduceWarfront } from '$lib/game/actions/reduce';
import { createActionSyncClient, type ActionSyncClient } from 'multiplayer-framework/shared';

/** Deep-clone authoritative state before reducer mutation or Svelte $state assignment.
 *  JSON round-trip: game state is JSON-serializable and this works on Svelte $state/$props proxies. */
export function cloneGameState(state: WarfrontState): WarfrontState {
    return JSON.parse(JSON.stringify(state)) as WarfrontState;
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
        getActionSeq: state => state.actionSeq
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

    applyAction(seq: number, action: WarfrontAction, lastUpdateAt?: number): boolean {
        return this.client.applyAction(seq, action, lastUpdateAt) === 'ok';
    }

    async resyncFromRoom(
        loadGame: (gameId: string) => Promise<{ gameState?: WarfrontState; lastUpdateAt?: number } | null>,
        gameId: string
    ): Promise<void> {
        await this.client.resyncFromRoom(
            async id => {
                const loaded = await loadGame(id);
                const gs = loaded?.gameState;
                if (!gs) return null;
                return { gameState: gs, lastUpdateAt: loaded.lastUpdateAt };
            },
            gameId,
            loaded => ({ seq: loaded.gameState.actionSeq, lastUpdateAt: loaded.lastUpdateAt })
        );
    }

    reset(initial: WarfrontState, seq?: number): void {
        this.client.reset(initial, seq);
    }
}
