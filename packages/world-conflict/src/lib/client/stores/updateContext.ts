import type { GameStateData } from '$lib/game/entities/gameTypes';
import { PlayerEliminationService } from '$lib/game/mechanics/PlayerEliminationService';

export interface UpdateContext {
    isNewTurn: boolean;
    previousPlayerSlot: number | undefined;
    isOtherPlayerMove: boolean;
    isNowMyTurn: boolean;
    willReplayTurn: boolean;
    replayAfterOurEndTurn: boolean;
    newlyEliminatedThisTurn: number[];
}

/**
 * Context for deciding how to handle an update (turn transitions, replay, eliminations)
 */
export function getUpdateContext(
    playerSlotIndex: number,
    currentState: GameStateData | null,
    cleanState: GameStateData,
    updatedState: GameStateData
): UpdateContext {
    const playerChanged = !!(currentState && updatedState.currentPlayerSlot !== currentState.currentPlayerSlot);
    const turnNumberIncreased = !!(currentState && updatedState.turnNumber > currentState.turnNumber);
    const isNewTurn = (playerChanged || turnNumberIncreased) || !currentState;
    const previousPlayerSlot = currentState?.currentPlayerSlot;
    const isOtherPlayerMove = previousPlayerSlot !== undefined && previousPlayerSlot !== playerSlotIndex;
    const isNowMyTurn = cleanState.currentPlayerSlot === playerSlotIndex;

    const hasTurnMovesToReplay = !!(cleanState.turnMoves && cleanState.turnMoves.length > 0);
    const turnMovesFromOtherPlayer =
        hasTurnMovesToReplay && previousPlayerSlot !== undefined && previousPlayerSlot !== playerSlotIndex;
    const replayAfterOurEndTurn =
        previousPlayerSlot === playerSlotIndex && isNewTurn;
    const willReplayTurn =
        (isOtherPlayerMove || turnMovesFromOtherPlayer || replayAfterOurEndTurn) &&
        previousPlayerSlot !== undefined;

    const eliminatedInNewState = PlayerEliminationService.checkForEliminations(cleanState);
    const eliminatedInOldState = new Set(
        currentState ? PlayerEliminationService.checkForEliminations(currentState) : []
    );
    const newlyEliminatedThisTurn = eliminatedInNewState.filter(slot => !eliminatedInOldState.has(slot));

    return {
        isNewTurn,
        previousPlayerSlot,
        isOtherPlayerMove,
        isNowMyTurn,
        willReplayTurn,
        replayAfterOurEndTurn,
        newlyEliminatedThisTurn
    };
}

/**
 * Find all AI players who had turns between the old state and the new state.
 * Walks the turn order from the player after oldState's current player up to
 * (but not including) newState's current player. Returns their slot indices in order.
 * When the game has ended (newState.endResult), uses oldState's turn order so we still
 * get the AI slots to replay (final state may have only the winner "active").
 */
export function findIntermediateAiSlots(
    playerSlotIndex: number,
    oldState: GameStateData,
    newState: GameStateData
): number[] {
    const players = oldState.players || newState.players || [];
    const eliminatedSlots = new Set(
        newState.endResult ? [] : PlayerEliminationService.checkForEliminations(newState)
    );
    if (newState.endResult) {
        const activeFromOld = players
            .filter(p => !PlayerEliminationService.checkForEliminations(oldState).includes(p.slotIndex))
            .sort((a, b) => a.slotIndex - b.slotIndex);
        if (activeFromOld.length <= 1) return [];
        const oldIdx = activeFromOld.findIndex(p => p.slotIndex === oldState.currentPlayerSlot);
        if (oldIdx === -1) return [];
        const result: number[] = [];
        let i = (oldIdx + 1) % activeFromOld.length;
        const start = i;
        do {
            const slot = activeFromOld[i].slotIndex;
            if (slot !== playerSlotIndex) result.push(slot);
            i = (i + 1) % activeFromOld.length;
        } while (i !== start);
        return result;
    }

    const activePlayers = players
        .filter(p => !eliminatedSlots.has(p.slotIndex))
        .sort((a, b) => a.slotIndex - b.slotIndex);

    if (activePlayers.length <= 1) return [];

    const oldIdx = activePlayers.findIndex(p => p.slotIndex === oldState.currentPlayerSlot);
    const newIdx = activePlayers.findIndex(p => p.slotIndex === newState.currentPlayerSlot);
    if (oldIdx === -1 || newIdx === -1) return [];

    const result: number[] = [];
    const seen = new Set<number>();
    let i = (oldIdx + 1) % activePlayers.length;
    while (i !== newIdx) {
        const slot = activePlayers[i].slotIndex;
        if (slot !== playerSlotIndex) {
            if (seen.has(slot)) {
                throw new Error(
                    `findIntermediateAiSlots: duplicate slot ${slot} in turn order (old=${oldState.currentPlayerSlot} new=${newState.currentPlayerSlot})`
                );
            }
            seen.add(slot);
            result.push(slot);
        }
        i = (i + 1) % activePlayers.length;
    }
    return result;
}
