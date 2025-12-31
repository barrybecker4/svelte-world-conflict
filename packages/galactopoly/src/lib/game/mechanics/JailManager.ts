/**
 * Jail mechanics for Interstellar Prison
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { GALACTOPOLY_CONSTANTS } from '../constants/gameConstants';
import { DiceRoller } from './DiceRoller';
import { validatePlayerInJail } from './validationHelpers';

export class JailManager {
    /**
     * Core payment logic to get out of jail (without validation checks)
     */
    private static performJailPayment(
        state: GalactopolyGameState,
        playerSlot: number
    ): void {
        state.subtractCredits(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE);
        state.releaseFromJail(playerSlot);
    }

    /**
     * Pay to get out of jail
     */
    static payToGetOut(
        state: GalactopolyGameState,
        playerSlot: number
    ): { success: boolean; error?: string } {
        const jailError = validatePlayerInJail(state, playerSlot);
        if (jailError) {
            return { success: false, error: jailError };
        }

        const jailStatus = state.getJailStatus(playerSlot);
        if (!jailStatus || !jailStatus.canPay) {
            return { success: false, error: 'Cannot pay to get out of jail' };
        }

        if (!state.canAfford(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE)) {
            return { success: false, error: 'Insufficient credits' };
        }

        this.performJailPayment(state, playerSlot);
        return { success: true };
    }

    /**
     * Use Get Out of Jail Free card
     */
    static useGetOutOfJailCard(
        state: GalactopolyGameState,
        playerSlot: number
    ): { success: boolean; error?: string } {
        const jailError = validatePlayerInJail(state, playerSlot);
        if (jailError) {
            return { success: false, error: jailError };
        }

        if (state.getGetOutOfJailCards(playerSlot) === 0) {
            return { success: false, error: 'No Get Out of Jail Free cards' };
        }

        state.useGetOutOfJailCard(playerSlot);
        state.releaseFromJail(playerSlot);

        return { success: true };
    }

    /**
     * Try to roll doubles to get out of jail
     */
    static rollDoubles(
        state: GalactopolyGameState,
        playerSlot: number
    ): { success: boolean; isDoubles: boolean; error?: string } {
        const jailError = validatePlayerInJail(state, playerSlot);
        if (jailError) {
            return { success: false, isDoubles: false, error: jailError };
        }

        const roll = DiceRoller.roll(state);
        state.state.lastDiceRoll = roll;

        if (roll.isDoubles) {
            state.releaseFromJail(playerSlot);
            return { success: true, isDoubles: true };
        } else {
            // Increment jail turns
            state.incrementJailTurns(playerSlot);
            const jailStatus = state.getJailStatus(playerSlot);
            
            // If 3 turns, must pay
            if (jailStatus && jailStatus.turns >= GALACTOPOLY_CONSTANTS.MAX_JAIL_TURNS) {
                jailStatus.canPay = true;
                // Force payment if can afford (use core payment logic to avoid circular dependency)
                if (state.canAfford(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE)) {
                    this.performJailPayment(state, playerSlot);
                    return { success: true, isDoubles: false };
                }
            }
            
            return { success: false, isDoubles: false };
        }
    }
}

