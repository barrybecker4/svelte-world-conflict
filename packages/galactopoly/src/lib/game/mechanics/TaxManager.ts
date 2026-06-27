/**
 * Tax management for Galactopoly
 * Handles wealth tax and luxury tax calculations
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { getPropertyPrice } from './propertyUtils';
import { addToLotteryPool } from '../utils/lotteryPoolUtils';

export class TaxManager {
    /**
     * Calculate wealth tax
     * Player pays the minimum of $200 credits or 10% of all their current credits
     */
    static calculateWealthTax(state: GalactopolyGameState, playerSlot: number): number {
        const credits = state.getPlayerCredits(playerSlot);
        const tenPercent = Math.floor(credits * 0.1);
        return Math.min(200, tenPercent);
    }

    /**
     * Calculate luxury tax
     * Player pays 10% of all wealth (credits + face cost of all properties) that is above $1000
     */
    static calculateLuxuryTax(state: GalactopolyGameState, playerSlot: number): number {
        const credits = state.getPlayerCredits(playerSlot);

        // Calculate total property value (face cost)
        const playerProps = state.getPlayerProperties(playerSlot);
        const propertyValue = playerProps.reduce((total, propId) => {
            return total + getPropertyPrice(propId);
        }, 0);

        const totalWealth = credits + propertyValue;
        const wealthAbove1000 = Math.max(0, totalWealth - 1000);
        return Math.floor(wealthAbove1000 * 0.1);
    }

    /**
     * Common payment logic for taxes
     */
    private static payTax(
        state: GalactopolyGameState,
        playerSlot: number,
        amount: number,
        taxName: string
    ): { success: boolean; amount: number; error?: string } {
        if (amount === 0) {
            return { success: true, amount: 0 };
        }

        // Taxes are mandatory - allow negative credits
        state.forceSubtractCredits(playerSlot, amount);
        addToLotteryPool(state, amount);

        // Set timer if credits are now negative
        if (state.getPlayerCredits(playerSlot) < 0) {
            state.setNegativeCreditsTimer(playerSlot, Date.now());
        }

        return { success: true, amount };
    }

    /**
     * Pay wealth tax
     */
    static payWealthTax(
        state: GalactopolyGameState,
        playerSlot: number
    ): { success: boolean; amount: number; error?: string } {
        const amount = this.calculateWealthTax(state, playerSlot);
        return this.payTax(state, playerSlot, amount, 'wealth tax');
    }

    /**
     * Pay luxury tax
     */
    static payLuxuryTax(
        state: GalactopolyGameState,
        playerSlot: number
    ): { success: boolean; amount: number; error?: string } {
        const amount = this.calculateLuxuryTax(state, playerSlot);
        return this.payTax(state, playerSlot, amount, 'luxury tax');
    }
}
