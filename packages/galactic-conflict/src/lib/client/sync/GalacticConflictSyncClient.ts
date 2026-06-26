import type { GalacticGameStateData } from '$lib/game/entities/gameTypes';
import type { GalacticConflictAction } from '$lib/game/actions/types';
import { reduceGalacticConflict } from '$lib/game/actions/reduce';
import { detectSeqGap, shouldApplySnapshot } from 'multiplayer-framework/shared';

function cloneGameState(state: GalacticGameStateData): GalacticGameStateData {
    return JSON.parse(JSON.stringify(state)) as GalacticGameStateData;
}

export interface GalacticConflictSyncState {
    state: GalacticGameStateData | null;
    localSeq: number;
    prevState: GalacticGameStateData | null;
}

export class GalacticConflictSyncClient {
    private syncState: GalacticConflictSyncState = {
        state: null,
        localSeq: 0,
        prevState: null
    };

    private onChange:
        | ((
              state: GalacticGameStateData,
              prev: GalacticGameStateData | null,
              action?: GalacticConflictAction
          ) => void)
        | null = null;

    getSnapshot(): GalacticConflictSyncState {
        return this.syncState;
    }

    onStateChange(
        callback: (
            state: GalacticGameStateData,
            prev: GalacticGameStateData | null,
            action?: GalacticConflictAction
        ) => void
    ): void {
        this.onChange = callback;
    }

    applySnapshot(gameState: GalacticGameStateData, seq: number, lastUpdateAt?: number): void {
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

    applyAction(seq: number, action: GalacticConflictAction, lastUpdateAt?: number): 'ok' | 'duplicate' | 'gap' | 'no_state' {
        const gap = detectSeqGap(this.syncState.localSeq, seq);
        if (gap.kind === 'duplicate') {
            return 'duplicate';
        }
        if (gap.kind === 'gap') {
            return 'gap';
        }

        if (!this.syncState.state) {
            return 'no_state';
        }

        const prev = cloneGameState(this.syncState.state);
        const next = cloneGameState(this.syncState.state);
        reduceGalacticConflict(next, action);
        this.syncState.state = next;
        this.syncState.localSeq = seq;
        this.syncState.prevState = prev;
        void lastUpdateAt;
        this.onChange?.(next, prev, action);
        return 'ok';
    }

    async resyncFromRoom(
        loadGame: (gameId: string) => Promise<{ gameState?: GalacticGameStateData; actionSeq?: number } | null>,
        gameId: string
    ): Promise<void> {
        const loaded = await loadGame(gameId);
        const gs = loaded?.gameState;
        if (!gs) return;
        this.applySnapshot(gs, loaded.actionSeq ?? gs.actionSeq ?? 0);
    }

    reset(initial: GalacticGameStateData, seq?: number): void {
        this.syncState = {
            state: cloneGameState(initial),
            localSeq: seq ?? initial.actionSeq ?? 0,
            prevState: null
        };
        this.onChange?.(this.syncState.state!, null);
    }
}
