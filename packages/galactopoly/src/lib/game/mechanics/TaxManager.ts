/**
 * Tax management for Galactopoly
 * Handles wealth tax and luxury tax calculations
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { getPropertyById } from '../constants/properties';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '../constants/boardLayout';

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
        let propertyValue = 0;
        const playerProps = state.getPlayerProperties(playerSlot);
        
        for (const propId of playerProps) {
            // Check if it's a regular property
            const property = getPropertyById(propId);
            if (property) {
                propertyValue += property.price;
                continue;
            }
            
            // Check if it's a spaceport
            const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.id === propId);
            if (spaceport) {
                propertyValue += spaceport.price;
                continue;
            }
            
            // Check if it's a utility
            const utility = UTILITY_PROPERTIES.find(u => u.id === propId);
            if (utility) {
                propertyValue += utility.price;
            }
        }
        
        const totalWealth = credits + propertyValue;
        const wealthAbove1000 = Math.max(0, totalWealth - 1000);
        return Math.floor(wealthAbove1000 * 0.1);
    }

    /**
     * Pay wealth tax
     */
    static payWealthTax(state: GalactopolyGameState, playerSlot: number): { success: boolean; amount: number; error?: string } {
        const amount = this.calculateWealthTax(state, playerSlot);
        
        if (!state.subtractCredits(playerSlot, amount)) {
            return { success: false, amount, error: 'Insufficient credits to pay wealth tax' };
        }
        
        return { success: true, amount };
    }

    /**
     * Pay luxury tax
     */
    static payLuxuryTax(state: GalactopolyGameState, playerSlot: number): { success: boolean; amount: number; error?: string } {
        const amount = this.calculateLuxuryTax(state, playerSlot);
        
        if (amount === 0) {
            // No tax if wealth is $1000 or less
            return { success: true, amount: 0 };
        }
        
        if (!state.subtractCredits(playerSlot, amount)) {
            return { success: false, amount, error: 'Insufficient credits to pay luxury tax' };
        }
        
        return { success: true, amount };
    }
}

