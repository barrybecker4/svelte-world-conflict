import type { ArenaState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { WarfrontAction } from '#lib/game/actions/types.js';
import { reduceWarfront } from '#lib/game/actions/reduce.js';
import { normalizeAutoBuild, normalizeWarfrontState } from '#lib/game/maps/normalizeArena.js';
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
 * Mutable gameplay fields go through JSON; the arena terrain is rebuilt cheaply so we
 * do not re-stringify packed walkable/water maps every tick (major GC cost).
 */
let lastCloneMs = 0;

export function getLastCloneMs(): number {
    return lastCloneMs;
}

export function cloneGameState(state: WarfrontState): WarfrontState {
    const t0 = performance.now();
    const srcArena = state.arena;
    const walkableGrid = srcArena.walkableGrid;
    const waterGrid = srcArena.waterGrid;

    const json = JSON.stringify(state, (key, value) => {
        if (key === 'arena' || key === 'walkableGrid' || key === 'waterGrid') return undefined;
        return value;
    });
    const next = JSON.parse(json) as WarfrontState;

    // Terrain strings/spawns are immutable; mines mutate extractorId; grids are mutated in place on build.
    next.arena = {
        arenaId: srcArena.arenaId,
        width: srcArena.width,
        height: srcArena.height,
        cols: srcArena.cols,
        rows: srcArena.rows,
        walkable: srcArena.walkable,
        water: srcArena.water,
        bridgeSpans: srcArena.bridgeSpans,
        mines: srcArena.mines.map(m => ({ ...m })),
        spawns: srcArena.spawns
    };
    if (walkableGrid) {
        attachRuntimeGrid(next.arena, 'walkableGrid', walkableGrid.slice());
    }
    if (waterGrid) {
        attachRuntimeGrid(next.arena, 'waterGrid', waterGrid.slice());
    }

    // Hot path: grids already present — skip unpack. Still normalize structure/research shape.
    if (walkableGrid && waterGrid) {
        for (const structure of Object.values(next.structures)) {
            structure.autoBuild = normalizeAutoBuild(structure.autoBuild);
        }
    } else {
        normalizeWarfrontState(next);
    }

    lastCloneMs = performance.now() - t0;
    return next;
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
