import type { WebHockeyState } from '$lib/game/entities/gameTypes';
import type { WebHockeyAction } from '$lib/game/actions/types';
import { reduceWebHockey } from '$lib/game/actions/reduce';
import {
    createActionSyncClient,
    type ActionSyncApplyResult,
    type ActionSyncClient
} from 'multiplayer-framework/shared';

/** Deep-clone authoritative state before reducer mutation or Svelte $state assignment.
 *  JSON round-trip: game state is JSON-serializable and this works on Svelte $state/$props proxies. */
export function cloneGameState(state: WebHockeyState): WebHockeyState {
    return JSON.parse(JSON.stringify(state)) as WebHockeyState;
}

export interface WebHockeySyncState {
    state: WebHockeyState | null;
    localSeq: number;
}

export class WebHockeySyncClient {
    private readonly client: ActionSyncClient<WebHockeyState, WebHockeyAction> = createActionSyncClient({
        reduce: reduceWebHockey,
        clone: cloneGameState,
        prevMode: 'reference',
        getActionSeq: state => state.actionSeq
    });

    getSnapshot(): WebHockeySyncState {
        const snap = this.client.getSnapshot();
        return { state: snap.state, localSeq: snap.localSeq };
    }

    onStateChange(callback: (state: WebHockeyState, prev: WebHockeyState | null) => void): void {
        this.client.onStateChange((state, prev) => callback(state, prev));
    }

    applySnapshot(gameState: WebHockeyState, seq: number, lastUpdateAt?: number): void {
        this.client.applySnapshot(gameState, seq, lastUpdateAt);
    }

    applyAction(seq: number, action: WebHockeyAction, lastUpdateAt?: number): ActionSyncApplyResult {
        return this.client.applyAction(seq, action, lastUpdateAt);
    }

    applyLocalAction(action: WebHockeyAction): void {
        this.client.applyLocalAction(action);
    }

    reset(initial: WebHockeyState, seq?: number): void {
        this.client.reset(initial, seq);
    }
}
