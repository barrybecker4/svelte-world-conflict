/**
 * Client-side sync client for Into the Singularity (ADR 0009).
 *
 * Applies `gameAction` messages incrementally or replaces state on `gameSnapshot`.
 * For `advanceSimulation`, applies presentation deltas only (Phase 5b will full-reduce via
 * the pure kernel once day-pipeline RNG is deterministic). Player/proposal actions are
 * seq-tracked; authoritative state arrives via `gameSnapshot` / resync.
 */

import type { GameStateData, GameState } from '#lib/game/types.js';
import type { SingularityWireAction, SingularityActionPresentation } from '#lib/game/actions/types.js';
import { createActionSyncClient, type ActionSyncClient } from 'multiplayer-framework/shared';
import { serializeGameState } from '#lib/game/state/gameStateSerializer.js';
import { applyPolicySyncPresentationToData } from '#lib/game/state/policySyncPresentation.js';
import {
    applyCompanyFinancialSyncToData,
    applyMacroTickSyncToData
} from '#lib/game/state/tickSyncPresentation.js';

export interface SingularitySyncState {
    state: GameStateData | null;
    localSeq: number;
    prevState: GameStateData | null;
}

function applySimulationPresentationToData(state: GameStateData, presentation: SingularityActionPresentation): void {
    // Macro before policy so client-side consumers see up-to-date fiatConfidence with pending votes.
    applyMacroTickSyncToData(state, presentation.macroSync);
    applyCompanyFinancialSyncToData(state, presentation.companiesFinancials);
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
    private readonly client: ActionSyncClient<GameStateData, SingularityWireAction> = createActionSyncClient({
        reduce: () => {
            /* presentation / seq-only — see applyActionToState */
        },
        clone: cloneGameStateData,
        prevMode: 'clone',
        reportStale: true,
        applyActionToState: (next, action, seq) => {
            if (action.type === 'advanceSimulation' && action.presentation) {
                applySimulationPresentationToData(next, action.presentation);
            }
            next.actionSeq = seq;
        },
        onDuplicate: ({ action, seq, state, prevState, localSeq, notify }) => {
            if (action.type === 'advanceSimulation' && action.presentation && state) {
                applySimulationPresentationToData(state, action.presentation);
                notify(state, prevState, action);
            }
            return seq < localSeq ? 'stale' : 'duplicate';
        }
    });

    getSnapshot(): SingularitySyncState {
        return this.client.getSnapshot();
    }

    onStateChange(
        callback: (state: GameStateData, prev: GameStateData | null, action?: SingularityWireAction) => void
    ): void {
        this.client.onStateChange(callback);
    }

    applySnapshot(gameState: GameStateData, seq: number, lastUpdateAt?: number): void {
        this.client.applySnapshot(gameState, seq, lastUpdateAt);
    }

    applyAction(
        seq: number,
        action: SingularityWireAction,
        lastUpdateAt?: number
    ): 'ok' | 'duplicate' | 'stale' | 'gap' | 'no_state' {
        return this.client.applyAction(seq, action, lastUpdateAt);
    }

    async resyncFromRoom(
        loadGame: (gameId: string) => Promise<{ gameState?: GameStateData; actionSeq?: number } | null>,
        gameId: string
    ): Promise<void> {
        await this.client.resyncFromRoom(loadGame, gameId);
    }

    reset(initial: GameStateData | GameState, seq?: number): void {
        this.client.reset(toWireGameStateData(initial), seq);
    }
}
