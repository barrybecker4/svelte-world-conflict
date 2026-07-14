import type { TankBattleState } from '$lib/game/entities/gameTypes';
import type { TankBattleAction } from '$lib/game/actions/types';
import { reduceTankBattle } from '$lib/game/actions/reduce';
import { createActionSyncClient, type ActionSyncClient } from 'multiplayer-framework/shared';

/** Deep-clone authoritative state before reducer mutation or Svelte $state assignment.
 *  JSON round-trip: game state is JSON-serializable and this works on Svelte $state/$props proxies. */
export function cloneGameState(state: TankBattleState): TankBattleState {
    return JSON.parse(JSON.stringify(state)) as TankBattleState;
}

export interface TankBattleSyncState {
    state: TankBattleState | null;
    localSeq: number;
}

export class TankBattleSyncClient {
    private readonly client: ActionSyncClient<TankBattleState, TankBattleAction> = createActionSyncClient({
        reduce: reduceTankBattle,
        clone: cloneGameState,
        prevMode: 'reference',
        getActionSeq: state => state.actionSeq
    });

    getSnapshot(): TankBattleSyncState {
        const snap = this.client.getSnapshot();
        return { state: snap.state, localSeq: snap.localSeq };
    }

    onStateChange(callback: (state: TankBattleState, prev: TankBattleState | null) => void): void {
        this.client.onStateChange((state, prev) => callback(state, prev));
    }

    applySnapshot(gameState: TankBattleState, seq: number, lastUpdateAt?: number): void {
        this.client.applySnapshot(gameState, seq, lastUpdateAt);
    }

    applyAction(seq: number, action: TankBattleAction, lastUpdateAt?: number): boolean {
        return this.client.applyAction(seq, action, lastUpdateAt) === 'ok';
    }

    async resyncFromRoom(
        loadGame: (gameId: string) => Promise<{ gameState?: TankBattleState; lastUpdateAt?: number } | null>,
        gameId: string
    ): Promise<void> {
        await this.client.resyncFromRoom(async id => {
            const loaded = await loadGame(id);
            const gs = loaded?.gameState;
            if (!gs) return null;
            return { gameState: gs, lastUpdateAt: loaded.lastUpdateAt };
        }, gameId, loaded => ({ seq: loaded.gameState.actionSeq, lastUpdateAt: loaded.lastUpdateAt }));
    }

    reset(initial: TankBattleState, seq?: number): void {
        this.client.reset(initial, seq);
    }
}
