/**
 * Client-side sync client for Into the Singularity (ADR 0009).
 *
 * Applies `gameAction` messages incrementally or replaces state on `gameSnapshot`.
 * For `advanceSimulation` actions, applies presentation deltas to the serialized state.
 * For player/proposal actions, tracks seq only — full state arrives via tick HTTP poll.
 */

import type { GameStateData, GameState } from '$lib/game/types';
import type { SingularityWireAction, SingularityActionPresentation } from '$lib/game/actions/types';
import { detectSeqGap, shouldApplySnapshot } from 'multiplayer-framework/shared';
import { serializeGameState } from '$lib/game/state/gameStateSerializer';
import { applyPolicySyncPresentationToData } from '$lib/game/state/policySyncPresentation';

export interface SingularitySyncState {
    state: GameStateData | null;
    localSeq: number;
    prevState: GameStateData | null;
}

function applySimulationPresentationToData(
    state: GameStateData,
    presentation: SingularityActionPresentation
): void {
    if (presentation.newEventLogEntries?.length) {
        state.eventLog = [...(state.eventLog ?? []), ...presentation.newEventLogEntries];
    }
    if (presentation.newMacroHistoryEntries?.length) {
        const entries = presentation.newMacroHistoryEntries.map(e => ({
            date: e.date,
            indicators: e.indicators
        }));
        state.macroHistory = [...(state.macroHistory ?? []), ...entries];
    }
    if (presentation.tickCount !== undefined) {
        state.tickCount = presentation.tickCount;
    }
    if (presentation.currentDate !== undefined) {
        state.currentDate = presentation.currentDate;
    }
    applyPolicySyncPresentationToData(state, presentation);
}

function cloneGameStateData(state: GameStateData): GameStateData {
    return JSON.parse(JSON.stringify(state)) as GameStateData;
}

/** Live store state uses Maps; JSON clone drops them. Normalize to wire format first. */
function toWireGameStateData(state: GameStateData | GameState): GameStateData {
    if (state.companies instanceof Map) {
        return cloneGameStateData(serializeGameState(state as GameState));
    }
    return cloneGameStateData(state as GameStateData);
}

export class SingularitySyncClient {
    private syncState: SingularitySyncState = {
        state: null,
        localSeq: 0,
        prevState: null
    };

    private onChange:
        | ((
              state: GameStateData,
              prev: GameStateData | null,
              action?: SingularityWireAction
          ) => void)
        | null = null;

    getSnapshot(): SingularitySyncState {
        return this.syncState;
    }

    onStateChange(
        callback: (
            state: GameStateData,
            prev: GameStateData | null,
            action?: SingularityWireAction
        ) => void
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
            state: cloneGameStateData(gameState),
            localSeq: seq,
            prevState: prev ? cloneGameStateData(prev) : null
        };
        this.onChange?.(this.syncState.state!, prev);
    }

    applyAction(
        seq: number,
        action: SingularityWireAction,
        lastUpdateAt?: number
    ): 'ok' | 'duplicate' | 'stale' | 'gap' | 'no_state' {
        const gap = detectSeqGap(this.syncState.localSeq, seq);
        if (gap.kind === 'duplicate') {
            // Even duplicate actions should apply presentation if present (Galactopoly lesson)
            if (action.type === 'advanceSimulation' && action.presentation && this.syncState.state) {
                applySimulationPresentationToData(this.syncState.state, action.presentation);
                this.onChange?.(this.syncState.state, this.syncState.prevState, action);
            }
            return seq < this.syncState.localSeq ? 'stale' : 'duplicate';
        }
        if (gap.kind === 'gap') {
            return 'gap';
        }

        if (!this.syncState.state) {
            return 'no_state';
        }

        void lastUpdateAt;

        const prev = cloneGameStateData(this.syncState.state);
        const next = cloneGameStateData(this.syncState.state);

        if (action.type === 'advanceSimulation' && action.presentation) {
            applySimulationPresentationToData(next, action.presentation);
        }
        // Player and proposal actions: seq-tracked only; state unchanged until next snapshot/tick

        next.actionSeq = seq;
        this.syncState.state = next;
        this.syncState.localSeq = seq;
        this.syncState.prevState = prev;
        this.onChange?.(next, prev, action);
        return 'ok';
    }

    async resyncFromRoom(
        loadGame: (gameId: string) => Promise<{ gameState?: GameStateData; actionSeq?: number } | null>,
        gameId: string
    ): Promise<void> {
        const loaded = await loadGame(gameId);
        const gs = loaded?.gameState;
        if (!gs) return;
        this.applySnapshot(gs, loaded?.actionSeq ?? gs.actionSeq ?? 0);
    }

    reset(initial: GameStateData | GameState, seq?: number): void {
        const wire = toWireGameStateData(initial);
        this.syncState = {
            state: wire,
            localSeq: seq ?? wire.actionSeq ?? 0,
            prevState: null
        };
        this.onChange?.(this.syncState.state!, null);
    }
}
