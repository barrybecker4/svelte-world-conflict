/**
 * Card drawing and execution mechanics
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import type { Card } from '../entities/gameTypes';
import { GALACTOPOLY_CONSTANTS } from '../constants/gameConstants';

export class CardManager {
    /**
     * Draw a Random Events card
     */
    static drawChanceCard(state: GalactopolyGameState): Card {
        const card = state.state.chanceCards[state.state.chanceDeckIndex];
        state.state.chanceDeckIndex = (state.state.chanceDeckIndex + 1) % state.state.chanceCards.length;
        return card;
    }

    /**
     * Draw a Social Administration card
     */
    static drawSocialAdminCard(state: GalactopolyGameState): Card {
        const card = state.state.socialAdminCards[state.state.socialAdminDeckIndex];
        state.state.socialAdminDeckIndex = (state.state.socialAdminDeckIndex + 1) % state.state.socialAdminCards.length;
        return card;
    }

    /**
     * Execute a card action
     */
    static executeCardAction(
        state: GalactopolyGameState,
        playerSlot: number,
        card: Card
    ): { success: boolean; newPosition?: number; credits?: number; error?: string } {
        const action = card.action;

        switch (action.type) {
            case 'move':
                if (action.targetSpace !== undefined) {
                    // Move to specific space
                    const currentPos = state.getPlayerPosition(playerSlot);
                    let newPos = action.targetSpace;
                    
                    // Check if passing Hyperwarp
                    if (newPos < currentPos && action.value) {
                        state.addCredits(playerSlot, action.value);
                    }
                    
                    state.setPlayerPosition(playerSlot, newPos);
                    return { success: true, newPosition: newPos, credits: action.value };
                } else if (action.value !== undefined) {
                    // Move relative (backward if negative)
                    const newPos = state.movePlayer(playerSlot, action.value);
                    return { success: true, newPosition: newPos };
                }
                break;

            case 'money':
                if (action.value !== undefined) {
                    if (action.value > 0) {
                        state.addCredits(playerSlot, action.value);
                    } else {
                        const amount = Math.abs(action.value);
                        if (!state.subtractCredits(playerSlot, amount)) {
                            return { success: false, error: 'Insufficient credits' };
                        }
                    }
                    return { success: true, credits: action.value };
                }
                break;

            case 'jail':
                state.putPlayerInJail(playerSlot);
                return { success: true };

            case 'get-out-of-jail':
                state.addGetOutOfJailCard(playerSlot);
                return { success: true };

            case 'repairs':
                // Calculate repair costs
                let totalCost = 0;
                const playerProps = state.getPlayerProperties(playerSlot);
                
                for (const propId of playerProps) {
                    if (state.isPropertyMortgaged(propId)) continue;
                    
                    const { colonies, cities } = state.getBuildingCount(propId);
                    if (action.perHouse && colonies > 0) {
                        totalCost += colonies * action.perHouse;
                    }
                    if (action.perHotel && cities > 0) {
                        totalCost += cities * action.perHotel;
                    }
                }
                
                if (totalCost > 0) {
                    if (!state.subtractCredits(playerSlot, totalCost)) {
                        return { success: false, error: 'Insufficient credits' };
                    }
                }
                return { success: true, credits: -totalCost };

            case 'lottery':
                // Add to lottery pool or give to player
                if (action.value) {
                    if (state.state.settings.lotteryIncludesFees) {
                        state.state.lotteryPool += action.value;
                    } else {
                        state.addCredits(playerSlot, action.value);
                    }
                }
                return { success: true, credits: action.value };
        }

        return { success: false, error: 'Unknown card action' };
    }
}

