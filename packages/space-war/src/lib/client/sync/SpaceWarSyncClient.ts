import type { SpaceWarState } from '$lib/game/entities/gameTypes';
import type { SpaceWarAction } from '$lib/game/actions/types';
import { reduceSpaceWar } from '$lib/game/actions/reduce';
import { detectSeqGap, shouldApplySnapshot } from 'multiplayer-framework/shared';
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
    private syncState: SpaceWarSyncState = {
        state: null,
        localSeq: 0
    };

    private onChange: ((state: SpaceWarState, prev: SpaceWarState | null) => void) | null = null;

    getSnapshot(): SpaceWarSyncState {
        return this.syncState;
    }

    onStateChange(callback: (state: SpaceWarState, prev: SpaceWarState | null) => void): void {
        this.onChange = callback;
    }

    applySnapshot(gameState: SpaceWarState, seq: number, lastUpdateAt?: number): void {
        if (!gameState) {
            return;
        }

        if (
            this.syncState.state &&
            !shouldApplySnapshot(this.syncState.localSeq, seq, lastUpdateAt, undefined)
        ) {
            return;
        }

        const prev = this.syncState.state;
        const snapshot = cloneGameState(gameState);
        migrateSpaceWarState(snapshot);
        this.syncState = {
            state: snapshot,
            localSeq: seq
        };
        this.onChange?.(this.syncState.state!, prev);
    }

    applyAction(seq: number, action: SpaceWarAction, lastUpdateAt?: number): boolean {
        const gap = detectSeqGap(this.syncState.localSeq, seq);
        if (gap.kind === 'duplicate') {
            return false;
        }
        if (gap.kind === 'gap') {
            return false;
        }

        if (!this.syncState.state) {
            return false;
        }

        const prev = this.syncState.state;
        const next = cloneGameState(prev);
        reduceSpaceWar(next, action);
        this.syncState.state = next;
        this.syncState.localSeq = seq;
        void lastUpdateAt;
        this.onChange?.(next, prev);
        return true;
    }

    async resyncFromRoom(
        loadGame: (gameId: string) => Promise<{ gameState?: SpaceWarState; lastUpdateAt?: number } | null>,
        gameId: string
    ): Promise<void> {
        const loaded = await loadGame(gameId);
        const gs = loaded?.gameState;
        if (!gs) return;
        this.applySnapshot(gs, gs.actionSeq, loaded.lastUpdateAt);
    }

    reset(initial: SpaceWarState, seq?: number): void {
        this.syncState = {
            state: cloneGameState(initial),
            localSeq: seq ?? initial.actionSeq
        };
        this.onChange?.(this.syncState.state!, null);
    }
}
