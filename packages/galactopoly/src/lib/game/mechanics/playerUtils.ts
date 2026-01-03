/**
 * Player utility functions
 * Shared utilities for player-related operations
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import type { Player } from '../entities/gameTypes';

/**
 * Get all other active players (excluding the specified player and eliminated players)
 * @param state The game state
 * @param playerSlot The slot index of the player to exclude
 * @returns Array of other active players
 */
export function getOtherActivePlayers(
    state: GalactopolyGameState,
    playerSlot: number
): Player[] {
    return state.players.filter(
        p => p.slotIndex !== playerSlot && !state.isPlayerEliminated(p.slotIndex)
    );
}

/**
 * Get all active players (excluding eliminated players)
 * @param state The game state
 * @returns Array of active players
 */
export function getActivePlayers(state: GalactopolyGameState): Player[] {
    return state.players.filter(p => !state.isPlayerEliminated(p.slotIndex));
}

