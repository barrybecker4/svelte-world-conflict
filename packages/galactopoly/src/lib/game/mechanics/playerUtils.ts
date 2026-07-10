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
export function getOtherActivePlayers(state: GalactopolyGameState, playerSlot: number): Player[] {
    return state.players.filter(
        p =>
            p.slotIndex !== playerSlot &&
            !state.isPlayerEliminated(p.slotIndex) &&
            !state.isPlayerDisconnected(p.slotIndex)
    );
}

/**
 * Get all active players (excluding eliminated players)
 * @param state The game state
 * @returns Array of active players in turn order (if turnOrder is set) or slot order (otherwise)
 */
export function getActivePlayers(state: GalactopolyGameState): Player[] {
    const activePlayers = state.players.filter(
        p => !state.isPlayerEliminated(p.slotIndex) && !state.isPlayerDisconnected(p.slotIndex)
    );

    // If turn order is set, return players in that order (filtering out eliminated players)
    if (state.state.turnOrder && state.state.turnOrder.length > 0) {
        const turnOrder = state.state.turnOrder;
        const activeSlotSet = new Set(activePlayers.map(p => p.slotIndex));

        // Filter turn order to only include active players, maintaining the order
        const activeTurnOrder = turnOrder.filter(slotIndex => activeSlotSet.has(slotIndex));

        // Map to players in turn order
        const playerMap = new Map(activePlayers.map(p => [p.slotIndex, p]));
        return activeTurnOrder.map(slotIndex => playerMap.get(slotIndex)!).filter(Boolean);
    }

    // No turn order set, return in slot index order
    return activePlayers.sort((a, b) => a.slotIndex - b.slotIndex);
}
