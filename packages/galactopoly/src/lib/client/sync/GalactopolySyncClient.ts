import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import type { GalactopolyActionPresentation, GalactopolyWireAction } from '#lib/game/actions/types.js';
import { reduceGalactopoly } from '#lib/game/actions/reduce.js';
import { createActionSyncClient, type ActionSyncClient } from 'multiplayer-framework/shared';
import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { toMortgagedPropertyIds } from '#lib/game/mechanics/MortgageManager.js';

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
    private readonly client: ActionSyncClient<GalactopolyGameStateData, GalactopolyWireAction> =
        createActionSyncClient({
            reduce: (state, action) => {
                reduceGalactopoly(state, action, { wirePresentation: action.presentation });
            },
            clone: cloneGameState,
            prevMode: 'clone',
            reportStale: true
        });

    getSnapshot(): GalactopolySyncState {
        return this.client.getSnapshot();
    }

    onStateChange(
        callback: (
            state: GalactopolyGameStateData,
            prev: GalactopolyGameStateData | null,
            action?: GalactopolyWireAction
        ) => void
    ): void {
        this.client.onStateChange(callback);
    }

    applySnapshot(
        gameState: GalactopolyGameStateData,
        seq: number,
        lastUpdateAt?: number,
        presentation?: GalactopolyActionPresentation
    ): void {
        const actionWithPresentation: GalactopolyWireAction | undefined = presentation
            ? { type: 'roll', playerSlot: gameState.currentPlayerSlot, presentation }
            : undefined;
        this.client.applySnapshot(gameState, seq, lastUpdateAt, actionWithPresentation);
    }

    applyAction(
        seq: number,
        action: GalactopolyWireAction,
        lastUpdateAt?: number
    ): 'ok' | 'duplicate' | 'stale' | 'gap' | 'no_state' {
        return this.client.applyAction(seq, action, lastUpdateAt);
    }

    async resyncFromRoom(
        loadGame: (gameId: string) => Promise<{ gameState?: GalactopolyGameStateData; actionSeq?: number } | null>,
        gameId: string
    ): Promise<void> {
        await this.client.resyncFromRoom(loadGame, gameId);
    }

    reset(initial: GalactopolyGameStateData, seq?: number): void {
        this.client.reset(initial, seq);
    }
}
