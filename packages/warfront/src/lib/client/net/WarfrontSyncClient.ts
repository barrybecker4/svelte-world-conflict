import type { ArenaState, WarfrontState } from '$lib/game/entities/gameTypes';
import type { WarfrontAction } from '$lib/game/actions/types';
import { reduceWarfront } from '$lib/game/actions/reduce';
import { normalizeWarfrontState } from '$lib/game/maps/normalizeArena';
import {
    createActionSyncClient,
    type ActionSyncApplyResult,
    type ActionSyncClient
} from 'multiplayer-framework/shared';

function attachRuntimeGrid(
    arena: ArenaState,
    key: 'walkableGrid' | 'waterGrid',
    grid: Uint8Array
): void {
    Object.defineProperty(arena, key, {
        value: grid,
        writable: true,
        enumerable: false,
        configurable: true
    });
}

/**
 * Deep-clone authoritative state before reducer mutation or Svelte $state assignment.
 * JSON round-trip for plain data; runtime arena grids are copied with `slice()` so we
 * do not re-decode packed walkable/water on every tick (was a major GC/CPU cost).
 */
export function cloneGameState(state: WarfrontState): WarfrontState {
    const walkableGrid = state.arena.walkableGrid;
    const waterGrid = state.arena.waterGrid;
    const json = JSON.stringify(state, (key, value) =>
        key === 'walkableGrid' || key === 'waterGrid' ? undefined : value
    );
    const next = JSON.parse(json) as WarfrontState;
    if (walkableGrid) {
        attachRuntimeGrid(next.arena, 'walkableGrid', walkableGrid.slice());
    }
    if (waterGrid) {
        attachRuntimeGrid(next.arena, 'waterGrid', waterGrid.slice());
    }
    return normalizeWarfrontState(next);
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
