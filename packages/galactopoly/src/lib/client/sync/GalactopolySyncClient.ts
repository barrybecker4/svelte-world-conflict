import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import type { GalactopolyAction, GalactopolyActionPresentation, GalactopolyWireAction } from '$lib/game/actions/types';
import { reduceGalactopoly } from '$lib/game/actions/reduce';
import { detectSeqGap, shouldApplySnapshot } from 'multiplayer-framework/shared';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { toMortgagedPropertyIds } from '$lib/game/mechanics/MortgageManager';

function cloneGameState(state: GalactopolyGameStateData): GalactopolyGameStateData {
    const json = GalactopolyGameState.fromJSON({
        ...state,
        mortgagedProperties: toMortgagedPropertyIds(state.mortgagedProperties) as unknown as Set<number>
    }).toJSON();
    return JSON.parse(JSON.stringify(json)) as GalactopolyGameStateData;
}

export interface GalactopolySyncState {
    state: GalactopolyGameStateData | null;
    localSeq: number;
    prevState: GalactopolyGameStateData | null;
}

export class GalactopolySyncClient {
    private syncState: GalactopolySyncState = {
        state: null,
        localSeq: 0,
        prevState: null
    };

    private onChange:
        | ((
              state: GalactopolyGameStateData,
              prev: GalactopolyGameStateData | null,
              action?: GalactopolyWireAction
          ) => void)
        | null = null;

    getSnapshot(): GalactopolySyncState {
        return this.syncState;
    }

    onStateChange(
        callback: (
            state: GalactopolyGameStateData,
            prev: GalactopolyGameStateData | null,
            action?: GalactopolyWireAction
        ) => void
    ): void {
        this.onChange = callback;
    }

    applySnapshot(
        gameState: GalactopolyGameStateData,
        seq: number,
        lastUpdateAt?: number,
        presentation?: GalactopolyActionPresentation
    ): void {
        if (!gameState) return;

        if (this.syncState.state && !shouldApplySnapshot(this.syncState.localSeq, seq, lastUpdateAt, undefined)) {
            return;
        }

        const prev = this.syncState.state;
        const normalized = cloneGameState(gameState);
        this.syncState = {
            state: normalized,
            localSeq: seq,
            prevState: prev ? cloneGameState(prev) : null
        };

        const actionWithPresentation: GalactopolyWireAction | undefined = presentation
            ? { type: 'roll', playerSlot: normalized.currentPlayerSlot, presentation }
            : undefined;

        this.onChange?.(normalized, prev, actionWithPresentation);
    }

    applyAction(
        seq: number,
        action: GalactopolyWireAction,
        lastUpdateAt?: number
    ): 'ok' | 'duplicate' | 'stale' | 'gap' | 'no_state' {
        const gap = detectSeqGap(this.syncState.localSeq, seq);
        if (gap.kind === 'duplicate') {
            if (seq < this.syncState.localSeq) {
                return 'stale';
            }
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
        const wireAction = action as GalactopolyWireAction;
        reduceGalactopoly(next, wireAction, { wirePresentation: wireAction.presentation });
        this.syncState.state = next;
        this.syncState.localSeq = seq;
        this.syncState.prevState = prev;
        void lastUpdateAt;
        this.onChange?.(next, prev, action);
        return 'ok';
    }

    async resyncFromRoom(
        loadGame: (gameId: string) => Promise<{ gameState?: GalactopolyGameStateData; actionSeq?: number } | null>,
        gameId: string
    ): Promise<void> {
        const loaded = await loadGame(gameId);
        const gs = loaded?.gameState;
        if (!gs) return;
        this.applySnapshot(gs, loaded.actionSeq ?? gs.actionSeq ?? 0);
    }

    reset(initial: GalactopolyGameStateData, seq?: number): void {
        this.syncState = {
            state: cloneGameState(initial),
            localSeq: seq ?? initial.actionSeq ?? 0,
            prevState: null
        };
        this.onChange?.(this.syncState.state!, null);
    }
}
