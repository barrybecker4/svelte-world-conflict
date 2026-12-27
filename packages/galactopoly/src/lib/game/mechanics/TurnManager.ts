/**
 * Turn management for Galactopoly
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import type { Player } from '../entities/gameTypes';
import { clearPendingPurchase, hasPendingPurchase } from '../utils/pendingPurchase';
import { getActivePlayers } from './playerUtils';

/**
 * When the current seat is no longer active (just eliminated/disconnected), pick the
 * next active seat after them in turnOrder instead of always wrapping to index 0.
 */
export function nextActiveSlotAfter(
    currentSlot: number,
    activePlayers: Player[],
    turnOrder: number[] | undefined
): number {
    const activeSlots = activePlayers.map(p => p.slotIndex);
    const order = turnOrder && turnOrder.length > 0 ? turnOrder : activeSlots;
    const start = order.indexOf(currentSlot);
    if (start < 0) {
        return activePlayers[0].slotIndex;
    }
    for (let i = 1; i <= order.length; i++) {
        const slot = order[(start + i) % order.length];
        if (activeSlots.includes(slot)) {
            return slot;
        }
    }
    return activePlayers[0].slotIndex;
}

export class TurnManager {
    /**
     * Advance to next player's turn
     */
    static advanceTurn(state: GalactopolyGameState): void {
        const activePlayers = getActivePlayers(state);

        if (activePlayers.length <= 1) {
            // Game over
            state.state.status = 'COMPLETED';
            if (activePlayers.length === 1) {
                state.state.endResult = activePlayers[0];
            } else {
                state.state.endResult = 'DRAWN_GAME';
            }
            clearPendingPurchase(state);
            return;
        }

        // Find current player among actives. If they were just eliminated/disconnected,
        // findIndex is -1 — advance from their place in turnOrder, not from index 0.
        let nextSlot: number;
        const currentIndex = activePlayers.findIndex(p => p.slotIndex === state.currentPlayerSlot);
        if (currentIndex >= 0) {
            nextSlot = activePlayers[(currentIndex + 1) % activePlayers.length].slotIndex;
        } else {
            nextSlot = nextActiveSlotAfter(state.currentPlayerSlot, activePlayers, state.state.turnOrder);
        }

        state.currentPlayerSlot = nextSlot;
        state.state.turnNumber += 1;
        state.state.hasRolled = false;
        state.state.doublesCount = 0;
        state.state.canBuild = false;
        state.state.lastDiceRoll = undefined;
        clearPendingPurchase(state);
    }

    /**
     * Check if player can end turn
     */
    static canEndTurn(state: GalactopolyGameState, playerSlot: number): boolean {
        if (state.currentPlayerSlot !== playerSlot) {
            return false;
        }

        // Must have rolled
        if (!state.state.hasRolled) {
            return false;
        }

        // Must resolve Buy / Decline before ending the turn
        if (hasPendingPurchase(state, playerSlot)) {
            return false;
        }

        // If player is in jail and has rolled, they can end turn
        // (This handles the case where they went to jail from "go to prison" space or triple doubles)
        if (state.isPlayerInJail(playerSlot)) {
            // Cannot end turn with negative credits even in jail
            if (state.getPlayerCredits(playerSlot) < 0) {
                return false;
            }
            return true;
        }

        // If rolled doubles, can roll again (unless 3 doubles = jail)
        // However, if doublesCount is 0, it means the player got out of jail with doubles
        // and should be able to end their turn (no extra roll after jail escape)
        if (state.state.lastDiceRoll?.isDoubles && state.state.doublesCount > 0 && state.state.doublesCount < 3) {
            return false; // Can roll again (only if doublesCount > 0, meaning not from jail escape)
        }

        // Cannot end turn with negative credits
        if (state.getPlayerCredits(playerSlot) < 0) {
            return false;
        }

        return true;
    }

    /**
     * Check and auto-bankrupt players with expired timers
     * Returns array of player slots that were auto-bankrupted
     */
    static checkAndAutoBankrupt(state: GalactopolyGameState, timeoutMs: number): number[] {
        const bankruptedSlots: number[] = [];
        const activePlayers = getActivePlayers(state);

        for (const player of activePlayers) {
            const playerSlot = player.slotIndex;
            if (state.getPlayerCredits(playerSlot) < 0 && state.shouldAutoBankrupt(playerSlot, timeoutMs)) {
                // Auto-bankrupt this player
                this.eliminatePlayer(state, playerSlot);
                state.state.playerCredits[playerSlot] = 0;
                state.clearNegativeCreditsTimer(playerSlot);
                bankruptedSlots.push(playerSlot);
            }
        }

        return bankruptedSlots;
    }

    /**
     * Check if game should end (only one player remaining) and end it if so
     * This should be called after any operation that might eliminate players
     */
    static checkAndEndGameIfNeeded(state: GalactopolyGameState): void {
        // Only check if game is still active
        if (state.state.status !== 'ACTIVE') {
            return;
        }

        const activePlayers = getActivePlayers(state);

        if (activePlayers.length <= 1) {
            // Game over
            state.state.status = 'COMPLETED';
            if (activePlayers.length === 1) {
                state.state.endResult = activePlayers[0];
            } else {
                state.state.endResult = 'DRAWN_GAME';
            }
        }
    }

    /**
     * Eliminate a player
     */
    static eliminatePlayer(state: GalactopolyGameState, playerSlot: number): void {
        if (state.isPlayerEliminated(playerSlot)) {
            return;
        }

        // Return all properties to bank
        const playerProps = state.getPlayerProperties(playerSlot);
        for (const propId of playerProps) {
            state.removeProperty(playerSlot, propId);
            state.unmortgageProperty(propId);
        }

        // Clear buildings
        state.state.buildings[playerSlot] = [];

        // Add to eliminated list
        if (!state.state.eliminatedPlayers.includes(playerSlot)) {
            state.state.eliminatedPlayers.push(playerSlot);
        }

        // Check if only one player remains - declare them the winner!
        const activePlayers = getActivePlayers(state);
        if (activePlayers.length === 1) {
            state.state.status = 'COMPLETED';
            state.state.endResult = activePlayers[0];
            return;
        }

        // If it was current player's turn, advance turn
        if (state.currentPlayerSlot === playerSlot) {
            this.advanceTurn(state);
        }
    }
}
