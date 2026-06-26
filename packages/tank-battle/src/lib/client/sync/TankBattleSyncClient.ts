import type { TankBattleState } from '$lib/game/entities/gameTypes';
import type { TankBattleAction } from '$lib/game/actions/types';
import { reduceTankBattle } from '$lib/game/actions/reduce';
import { detectSeqGap, shouldApplySnapshot } from 'multiplayer-framework/shared';

/** Game state is JSON-serializable; JSON clone avoids Svelte $state proxy DataCloneError. */
function cloneGameState(state: TankBattleState): TankBattleState {
    return JSON.parse(JSON.stringify(state)) as TankBattleState;
}

export interface TankBattleSyncState {
    state: TankBattleState | null;
    localSeq: number;
    /** Previous authoritative state for render interpolation */
    prevState: TankBattleState | null;
}

export class TankBattleSyncClient {
    private syncState: TankBattleSyncState = {
        state: null,
        localSeq: 0,
        prevState: null
    };

    private onChange: ((state: TankBattleState, prev: TankBattleState | null) => void) | null = null;

    getSnapshot(): TankBattleSyncState {
        return this.syncState;
    }

    onStateChange(callback: (state: TankBattleState, prev: TankBattleState | null) => void): void {
        this.onChange = callback;
    }

    applySnapshot(gameState: TankBattleState, seq: number, lastUpdateAt?: number): void {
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
        this.syncState = {
            state: cloneGameState(gameState),
            localSeq: seq,
            prevState: prev ? cloneGameState(prev) : null
        };
        this.onChange?.(this.syncState.state!, prev);
    }

    applyAction(seq: number, action: TankBattleAction, lastUpdateAt?: number): boolean {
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

        const prev = this.syncState.state ? cloneGameState(this.syncState.state) : null;
        const next = cloneGameState(this.syncState.state);
        reduceTankBattle(next, action);
        this.syncState.state = next;
        this.syncState.localSeq = seq;
        this.syncState.prevState = prev;
        void lastUpdateAt;
        this.onChange?.(next, prev);
        return true;
    }

    async resyncFromRoom(
        loadGame: (gameId: string) => Promise<{ gameState?: TankBattleState; lastUpdateAt?: number } | null>,
        gameId: string
    ): Promise<void> {
        const loaded = await loadGame(gameId);
        const gs = loaded?.gameState;
        if (!gs) return;
        this.applySnapshot(gs, gs.actionSeq, loaded.lastUpdateAt);
    }

    reset(initial: TankBattleState, seq?: number): void {
        this.syncState = {
            state: cloneGameState(initial),
            localSeq: seq ?? initial.actionSeq,
            prevState: null
        };
        this.onChange?.(this.syncState.state!, null);
    }
}
