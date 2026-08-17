import type { SplashState } from '$lib/game/entities/gameTypes';
import type { SplashAction } from '$lib/game/actions/types';
import { reduceSplash } from '$lib/game/actions/reduce';
import {
    createActionSyncClient,
    type ActionSyncApplyResult,
    type ActionSyncClient
} from 'multiplayer-framework/shared';

/** Deep-clone authoritative state before reducer mutation or Svelte $state assignment.
 *  JSON round-trip: game state is JSON-serializable and this works on Svelte $state/$props proxies. */
export function cloneGameState(state: SplashState): SplashState {
    return JSON.parse(JSON.stringify(state)) as SplashState;
}

export interface SplashSyncState {
    state: SplashState | null;
    localSeq: number;
}

export class SplashSyncClient {
    private readonly client: ActionSyncClient<SplashState, SplashAction> = createActionSyncClient({
        reduce: reduceSplash,
        clone: cloneGameState,
        prevMode: 'reference',
        getActionSeq: state => state.actionSeq
    });

    getSnapshot(): SplashSyncState {
        const snap = this.client.getSnapshot();
        return { state: snap.state, localSeq: snap.localSeq };
    }

    onStateChange(callback: (state: SplashState, prev: SplashState | null) => void): void {
        this.client.onStateChange((state, prev) => callback(state, prev));
    }

    applySnapshot(gameState: SplashState, seq: number, lastUpdateAt?: number): void {
        this.client.applySnapshot(gameState, seq, lastUpdateAt);
    }

    applyAction(seq: number, action: SplashAction, lastUpdateAt?: number): ActionSyncApplyResult {
        return this.client.applyAction(seq, action, lastUpdateAt);
    }

    applyLocalAction(action: SplashAction): void {
        this.client.applyLocalAction(action);
    }

    reset(initial: SplashState, seq?: number): void {
        this.client.reset(initial, seq);
    }
}
