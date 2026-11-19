import type { GameRecord } from '@dnd/game-core/types';
import {
    resolveLoadGamePhase,
    shouldFetchFullGame,
    type LoadGamePhaseAction,
    type UiPhase
} from '#lib/client/game/gamePhaseResolver.js';
import { LOAD_TIMEOUT_MS } from './constants';
import { withTimeout } from './timeouts';

export type LoadGamePhaseInput = {
    game: GameRecord;
    uiPhase: UiPhase;
    silent: boolean;
    savedSlot: number | null;
    hostSlotIndex: number | null;
    savedClaimId: string | null;
    slotForFetch: number | undefined;
};

export function resolveLoadGameAction(input: LoadGamePhaseInput): LoadGamePhaseAction {
    return resolveLoadGamePhase(
        input.game,
        input.uiPhase,
        input.silent,
        input.savedSlot,
        input.hostSlotIndex,
        input.savedClaimId,
        input.slotForFetch
    );
}

export function needsFullGameFetch(
    game: GameRecord,
    slotForFetch: number | undefined,
    action: LoadGamePhaseAction
): boolean {
    return shouldFetchFullGame(game, slotForFetch, action);
}

export type FetchFullGameDeps = {
    getGameState: (gameId: string, slot?: number) => Promise<GameRecord>;
};

export async function fetchFullGameIfNeeded(
    gameId: string,
    slotForFetch: number | undefined,
    action: LoadGamePhaseAction,
    partialGame: GameRecord,
    deps: FetchFullGameDeps
): Promise<GameRecord> {
    if (!needsFullGameFetch(partialGame, slotForFetch, action)) return partialGame;
    return withTimeout(deps.getGameState(gameId), LOAD_TIMEOUT_MS, 'Reloading adventure timed out. Please retry.');
}
