/**
 * AI Movement Replay Handler
 * Handles creation and storage of movement replays for AI player actions
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { createMovementReplay, createGoToPrisonReplays, addReplayToState } from '../movementReplayUtils';

export class AiMovementReplayHandler {
    /**
     * Create and store a movement replay in the game state
     */
    static createAndStoreMovementReplay(
        gameState: GalactopolyGameState,
        gameId: string,
        playerSlot: number,
        rollStartPosition: number,
        newPosition: number,
        roll: { die1: number; die2: number; total: number },
        isDiagonal: boolean,
        timestamp?: number
    ): void {
        const spaces = isDiagonal ? 0 : roll.total;
        const replay = createMovementReplay(
            gameId,
            playerSlot,
            rollStartPosition,
            newPosition,
            spaces,
            isDiagonal,
            isDiagonal ? undefined : roll
        );
        
        if (timestamp) {
            replay.timestamp = timestamp;
        }
        
        addReplayToState(gameState, [replay]);
    }

    /**
     * Create movement replays for "go to prison" scenario
     * When landing on "go to prison", creates two replays:
     * 1. Stepwise movement from starting position to "go to prison" space
     * 2. Diagonal movement from "go to prison" to prison
     */
    static createGoToPrisonMovementReplays(
        gameState: GalactopolyGameState,
        gameId: string,
        playerSlot: number,
        rollStartPosition: number,
        goToPrisonPosition: number,
        roll: { die1: number; die2: number; total: number }
    ): void {
        const replays = createGoToPrisonReplays(
            gameId,
            playerSlot,
            rollStartPosition,
            goToPrisonPosition,
            roll
        );
        addReplayToState(gameState, replays);
    }
}

