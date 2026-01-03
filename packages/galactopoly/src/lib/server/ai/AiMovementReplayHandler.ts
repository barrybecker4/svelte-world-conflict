/**
 * AI Movement Replay Handler
 * Handles creation and storage of movement replays for AI player actions
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import type { MovementReplay } from '$lib/game/entities/gameTypes';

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
        // For diagonal moves without dice roll (second replay in "go to prison" sequence),
        // calculate spaces based on the positions
        const spaces = isDiagonal ? 0 : roll.total;
        const replayTimestamp = timestamp ?? Date.now();
        
        const movementReplay: MovementReplay = {
            id: `movement-${gameId}-${replayTimestamp}-${playerSlot}-${Math.random()}`,
            playerSlotIndex: playerSlot,
            fromPosition: rollStartPosition,
            toPosition: newPosition,
            spaces,
            // Only include diceRoll for the first replay (stepwise movement to "go to prison")
            diceRoll: isDiagonal ? undefined : {
                die1: roll.die1,
                die2: roll.die2,
                total: roll.total
            },
            isDiagonal,
            timestamp: replayTimestamp
        };

        if (!gameState.state.recentMovementReplays) {
            gameState.state.recentMovementReplays = [];
        }
        gameState.state.recentMovementReplays.push(movementReplay);
        if (gameState.state.recentMovementReplays.length > 10) {
            gameState.state.recentMovementReplays.shift();
        }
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
        // First replay: Stepwise movement to "go to prison" space
        this.createAndStoreMovementReplay(
            gameState,
            gameId,
            playerSlot,
            rollStartPosition,
            goToPrisonPosition,
            roll,
            false // Not diagonal
        );
        
        // Second replay: Diagonal movement from "go to prison" to prison
        // Use a slightly later timestamp to ensure proper ordering
        const baseTimestamp = Date.now();
        this.createAndStoreMovementReplay(
            gameState,
            gameId,
            playerSlot,
            goToPrisonPosition,
            0, // Prison
            roll,
            true, // Diagonal
            baseTimestamp + 1 // Slightly later timestamp
        );
    }
}

