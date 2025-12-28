/**
 * Turn management for Galactopoly
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { GALACTOPOLY_CONSTANTS } from '../constants/gameConstants';

export class TurnManager {
    /**
     * Advance to next player's turn
     */
    static advanceTurn(state: GalactopolyGameState): void {
        const activePlayers = state.players.filter(p => !state.isPlayerEliminated(p.slotIndex));
        
        if (activePlayers.length <= 1) {
            // Game over
            state.state.status = 'COMPLETED';
            if (activePlayers.length === 1) {
                state.state.endResult = activePlayers[0];
            } else {
                state.state.endResult = 'DRAWN_GAME';
            }
            return;
        }

        // Find current player index
        const currentIndex = activePlayers.findIndex(p => p.slotIndex === state.currentPlayerSlot);
        const nextIndex = (currentIndex + 1) % activePlayers.length;
        
        state.currentPlayerSlot = activePlayers[nextIndex].slotIndex;
        state.state.turnNumber += 1;
        state.state.hasRolled = false;
        state.state.doublesCount = 0;
        state.state.canBuild = false;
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

        // If rolled doubles, can roll again (unless 3 doubles = jail)
        if (state.state.lastDiceRoll?.isDoubles && state.state.doublesCount < 3) {
            return false; // Can roll again
        }

        return true;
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

        // If it was current player's turn, advance turn
        if (state.currentPlayerSlot === playerSlot) {
            this.advanceTurn(state);
        }
    }
}

