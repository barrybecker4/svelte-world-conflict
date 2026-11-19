import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
import type { TankBattleAction } from '#lib/game/actions/types.js';
import { reduceTankBattle } from '#lib/game/actions/reduce.js';
import {
    createActionSyncClient,
    type ActionSyncApplyResult,
    type ActionSyncClient
} from 'multiplayer-framework/shared';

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

    applyAction(seq: number, action: TankBattleAction, lastUpdateAt?: number): ActionSyncApplyResult {
        return this.client.applyAction(seq, action, lastUpdateAt);
    }

    applyLocalAction(action: TankBattleAction): void {
        this.client.applyLocalAction(action);
    }

    reset(initial: TankBattleState, seq?: number): void {
        this.client.reset(initial, seq);
    }
}
