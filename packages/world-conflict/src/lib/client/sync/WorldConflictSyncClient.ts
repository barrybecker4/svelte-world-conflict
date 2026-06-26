import type { GameStateData } from '$lib/game/entities/gameTypes';
import type { WorldConflictAction } from '$lib/game/actions/types';
import { reduceWorldConflict } from '$lib/game/actions/reduce';
import { detectSeqGap, shouldApplySnapshot } from 'multiplayer-framework/shared';

function cloneGameState(state: GameStateData): GameStateData {
    return JSON.parse(JSON.stringify(state)) as GameStateData;
}

export interface WorldConflictSyncState {
    state: GameStateData | null;
    localSeq: number;
    prevState: GameStateData | null;
}

export class WorldConflictSyncClient {
    private syncState: WorldConflictSyncState = {
        state: null,
        localSeq: 0,
        prevState: null
    };

    private onChange: ((state: GameStateData, prev: GameStateData | null, action?: WorldConflictAction) => void) | null =
        null;

    getSnapshot(): WorldConflictSyncState {
        return this.syncState;
    }

    onStateChange(
        callback: (state: GameStateData, prev: GameStateData | null, action?: WorldConflictAction) => void
    ): void {
        this.onChange = callback;
    }

    applySnapshot(gameState: GameStateData, seq: number, lastUpdateAt?: number): void {
        if (!gameState) return;

        if (
            this.syncState.state &&
            !shouldApplySnapshot(this.syncState.localSeq, seq, lastUpdateAt, undefined)
        ) {
            return;
        }

        const prev = this.syncState.state;
        this.syncState = {
            state: cloneGameState(gameState),
            localSeq: seq,
            prevState: prev ? cloneGameState(prev) : null
        };
        this.onChange?.(this.syncState.state!, prev);
    }

    applyAction(seq: number, action: WorldConflictAction, lastUpdateAt?: number): boolean {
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

        const prev = cloneGameState(this.syncState.state);
        const next = cloneGameState(this.syncState.state);
        reduceWorldConflict(next, action);
        this.syncState.state = next;
        this.syncState.localSeq = seq;
        this.syncState.prevState = prev;
        void lastUpdateAt;
        this.onChange?.(next, prev, action);
        return true;
    }

    async resyncFromRoom(
        loadGame: (gameId: string) => Promise<{ worldConflictState?: GameStateData; lastMoveAt?: number } | null>,
        gameId: string
    ): Promise<void> {
        const loaded = await loadGame(gameId);
        const gs = loaded?.worldConflictState;
        if (!gs) return;
        this.applySnapshot(gs, gs.actionSeq ?? 0, loaded.lastMoveAt);
    }

    reset(initial: GameStateData, seq?: number): void {
        this.syncState = {
            state: cloneGameState(initial),
            localSeq: seq ?? initial.actionSeq ?? 0,
            prevState: null
        };
        this.onChange?.(this.syncState.state!, null);
    }
}
