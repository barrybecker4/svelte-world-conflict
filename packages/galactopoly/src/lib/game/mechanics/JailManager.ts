/**
 * Jail mechanics for Interstellar Prison
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { GALACTOPOLY_CONSTANTS } from '../constants/gameConstants';
import { DiceRoller } from './DiceRoller';

export class JailManager {
    /**
     * Pay to get out of jail
     */
    static payToGetOut(
        state: GalactopolyGameState,
        playerSlot: number
    ): { success: boolean; error?: string } {
        if (!state.isPlayerInJail(playerSlot)) {
            return { success: false, error: 'Player is not in jail' };
        }

        const jailStatus = state.getJailStatus(playerSlot);
        if (!jailStatus || !jailStatus.canPay) {
            return { success: false, error: 'Cannot pay to get out of jail' };
        }

        if (!state.canAfford(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE)) {
            return { success: false, error: 'Insufficient credits' };
        }

        state.subtractCredits(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE);
        state.releaseFromJail(playerSlot);

        return { success: true };
    }

    /**
     * Use Get Out of Jail Free card
     */
    static useGetOutOfJailCard(
        state: GalactopolyGameState,
        playerSlot: number
    ): { success: boolean; error?: string } {
        if (!state.isPlayerInJail(playerSlot)) {
            return { success: false, error: 'Player is not in jail' };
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
        if (!state.isPlayerInJail(playerSlot)) {
            return { success: false, isDoubles: false, error: 'Player is not in jail' };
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
                // Force payment if can afford
                if (state.canAfford(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE)) {
                    const result = this.payToGetOut(state, playerSlot);
                    return { ...result, isDoubles: false };
                }
            }
            
            return { success: false, isDoubles: false };
        }
    }
}

