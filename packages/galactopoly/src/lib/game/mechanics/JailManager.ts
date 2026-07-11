/**
 * Jail mechanics for Interstellar Prison
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { GALACTOPOLY_CONSTANTS } from '../constants/gameConstants';
import { DiceRoller } from './DiceRoller';
import { validatePlayerInJail } from './validationHelpers';
import { addToLotteryPool } from '../utils/lotteryPoolUtils';

export class JailManager {
    /**
     * Core payment logic to get out of jail (without validation checks)
     */
    private static performJailPayment(state: GalactopolyGameState, playerSlot: number): void {
        state.subtractCredits(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE);
        addToLotteryPool(state, GALACTOPOLY_CONSTANTS.JAIL_FINE);
        state.releaseFromJail(playerSlot);
    }

    /**
     * Pay to get out of jail
     * Returns roll information so the caller can move the player immediately
     */
    static payToGetOut(
        state: GalactopolyGameState,
        playerSlot: number,
        authoritativeRoll?: { die1: number; die2: number; total: number; isDoubles: boolean }
    ): { success: boolean; error?: string; roll?: { die1: number; die2: number; total: number; isDoubles: boolean } } {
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

        // Roll dice immediately after paying
        const roll = DiceRoller.resolve(state, authoritativeRoll);
        state.state.lastDiceRoll = roll;

        return { success: true, roll };
    }

    /**
     * Use Get Out of Jail Free card
     */
    static useGetOutOfJailCard(state: GalactopolyGameState, playerSlot: number): { success: boolean; error?: string } {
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
     * Returns roll information so the caller can move the player if they got out
     */
    static rollDoubles(
        state: GalactopolyGameState,
        playerSlot: number,
        authoritativeRoll?: { die1: number; die2: number; total: number; isDoubles: boolean }
    ): {
        success: boolean;
        isDoubles: boolean;
        error?: string;
        roll?: { die1: number; die2: number; total: number; isDoubles: boolean };
        forcedPayment?: boolean;
    } {
        const jailError = validatePlayerInJail(state, playerSlot);
        if (jailError) {
            return { success: false, isDoubles: false, error: jailError };
        }

        const roll = DiceRoller.resolve(state, authoritativeRoll);
        state.state.lastDiceRoll = roll;

        if (roll.isDoubles) {
            state.releaseFromJail(playerSlot);
            // Doubles free you and move you, but do not grant another roll this turn
            state.state.doublesCount = 0;
            state.state.hasRolled = true;
            return { success: true, isDoubles: true, roll };
        } else {
            // Failed to roll doubles - turn ends
            state.state.hasRolled = true;
            // Increment jail turns
            state.incrementJailTurns(playerSlot);
            const jailStatus = state.getJailStatus(playerSlot);

            // If 3 turns, must pay
            if (jailStatus && jailStatus.turns >= GALACTOPOLY_CONSTANTS.MAX_JAIL_TURNS) {
                jailStatus.canPay = true;
                // Force payment if can afford (use core payment logic to avoid circular dependency)
                if (state.canAfford(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE)) {
                    this.performJailPayment(state, playerSlot);
                    // Use the roll that failed for movement
                    return { success: true, isDoubles: false, roll, forcedPayment: true };
                }
            }

            // Failed to roll doubles, stay in jail, turn ends
            state.state.doublesCount = 0; // Reset doubles count
            return { success: false, isDoubles: false, roll };
        }
    }
}
