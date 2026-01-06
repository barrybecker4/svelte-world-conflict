/**
 * AI Decision Maker
 * Handles AI decision logic for property purchases based on difficulty
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { RentCalculator } from '$lib/game/mechanics/RentCalculator';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

export interface AiAction {
    type: 'buy-property' | 'decline-property' | 'pay-rent' | 'pay-tax' | 'draw-card' | 'trade-accept' | 'trade-reject' | 'none';
    propertyId?: number;
    propertyName?: string;
    rent?: number;
    ownerSlot?: number;
    ownerName?: string;
    cardType?: 'random-events' | 'social-admin';
    taxAmount?: number;
    taxType?: 'wealth-tax' | 'luxury-tax';
    message?: string;
}

export class AiDecisionMaker {
    /**
     * Get the adjusted property price (base price * multiplier)
     */
    private static getAdjustedPropertyPrice(
        state: GalactopolyGameState,
        propertyId: number
    ): number {
        const propertyPrice = PropertyManager.getPropertyPrice(state, propertyId);
        return Math.floor(propertyPrice * state.state.settings.planetsCostMultiple);
    }

    /**
     * Get properties of the same color that the player already owns
     */
    private static getSameColorProperties(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number
    ): number[] {
        const property = state.getPropertyById(propertyId);
        if (!property) return [];

        const playerProps = state.getPlayerProperties(playerSlot);
        return state.state.properties
            .filter(p => p.color === property.color && playerProps.includes(p.id))
            .map(p => p.id);
    }

    /**
     * Determine if AI should buy a property
     */
    static shouldBuyProperty(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number,
        difficulty: AiDifficulty
    ): boolean {
        const player = state.getPlayerBySlot(playerSlot);
        if (!player) return false;

        const currentCredits = state.getPlayerCredits(playerSlot);
        const adjustedPrice = this.getAdjustedPropertyPrice(state, propertyId);

        // Check if can afford
        if (currentCredits < adjustedPrice) {
            return false;
        }

        // Calculate reserve percentage based on difficulty
        let reservePercentage: number;
        switch (difficulty) {
            case 'easy':
                reservePercentage = 0.5; // Keep 50% in reserve
                break;
            case 'medium':
                reservePercentage = 0.3; // Keep 30% in reserve
                break;
            case 'hard':
                reservePercentage = 0.1; // Keep 10% in reserve
                break;
        }

        // Calculate minimum reserve
        const minimumReserve = currentCredits * reservePercentage;
        const creditsAfterPurchase = currentCredits - adjustedPrice;

        // Must maintain minimum reserve
        if (creditsAfterPurchase < minimumReserve) {
            return false;
        }

        // Additional considerations for harder AI
        if (difficulty === 'hard') {
            // Hard AI is more aggressive - buy if it's a good deal
            return this.isGoodPropertyDeal(state, playerSlot, propertyId, adjustedPrice);
        } else if (difficulty === 'medium') {
            // Medium AI considers property value and monopoly potential
            return this.isReasonableProperty(state, playerSlot, propertyId, adjustedPrice);
        } else {
            // Easy AI is conservative - only buy if very safe
            return creditsAfterPurchase >= minimumReserve * 1.5; // Extra buffer for easy
        }
    }

    /**
     * Check if property is a good deal (for hard AI)
     */
    private static isGoodPropertyDeal(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number,
        price: number
    ): boolean {
        // Check if player already owns properties in same color group (monopoly potential)
        const sameColorProps = this.getSameColorProperties(state, playerSlot, propertyId);

        // If player has properties in same color, more likely to buy
        if (sameColorProps.length > 0) {
            return true;
        }

        // Check property value (rent vs price ratio)
        const property = state.getPropertyById(propertyId);
        if (!property) return false;

        const baseRent = property.baseRent;
        const rentToPriceRatio = baseRent / price;

        // Buy if rent-to-price ratio is reasonable (at least 0.05 or 5%)
        return rentToPriceRatio >= 0.05;
    }

    /**
     * Check if property is reasonable (for medium AI)
     */
    private static isReasonableProperty(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number,
        price: number
    ): boolean {
        // Medium AI is more selective - check monopoly potential
        const sameColorProps = this.getSameColorProperties(state, playerSlot, propertyId);

        // If player has properties in same color, buy
        if (sameColorProps.length > 0) {
            return true;
        }

        // Otherwise, be more conservative
        return false;
    }

    /**
     * Make a decision for an AI action based on landing
     */
    static makeDecision(
        state: GalactopolyGameState,
        playerSlot: number,
        landingAction: any
    ): AiAction {
        const player = state.getPlayerBySlot(playerSlot);
        if (!player) {
            return { type: 'none' };
        }

        const difficulty = (player.difficulty || 'medium') as AiDifficulty;

        switch (landingAction.type) {
            case 'buy-property':
                if (landingAction.propertyId && landingAction.propertyPrice !== undefined) {
                    const shouldBuy = this.shouldBuyProperty(
                        state,
                        playerSlot,
                        landingAction.propertyId,
                        difficulty
                    );

                    if (shouldBuy) {
                        // Calculate the actual purchase price (with multiplier)
                        const adjustedPrice = this.getAdjustedPropertyPrice(state, landingAction.propertyId);
                        return {
                            type: 'buy-property',
                            propertyId: landingAction.propertyId,
                            propertyName: landingAction.propertyName,
                            message: `<strong>${player.name}</strong> buys <strong>${landingAction.propertyName}</strong> for ${adjustedPrice} credits`
                        };
                    } else {
                        return {
                            type: 'decline-property',
                            propertyId: landingAction.propertyId,
                            propertyName: landingAction.propertyName,
                            message: `<strong>${player.name}</strong> declines to buy <strong>${landingAction.propertyName}</strong>`
                        };
                    }
                }
                break;

            case 'pay-rent':
                return {
                    type: 'pay-rent',
                    propertyId: landingAction.propertyId,
                    propertyName: landingAction.propertyName,
                    rent: landingAction.rent,
                    ownerSlot: landingAction.ownerSlot,
                    ownerName: landingAction.ownerName,
                    message: `<strong>${player.name}</strong> pays <strong>${landingAction.ownerName}</strong> ${landingAction.rent} credits in rent for <strong>${landingAction.propertyName}</strong>`
                };

            case 'draw-card':
                return {
                    type: 'draw-card',
                    cardType: landingAction.cardType,
                    message: `<strong>${player.name}</strong> draws a ${landingAction.cardType === 'random-events' ? 'Random Events' : 'Social Admin'} card`
                };

            case 'tax':
                const space = landingAction.space;
                const taxType = space?.type === 'wealth-tax' ? 'wealth-tax' : 'luxury-tax';
                return {
                    type: 'pay-tax',
                    taxAmount: landingAction.taxAmount || 0, // Placeholder, will be recalculated in executeDecision
                    taxType
                    // Message will be set in executeDecision with actual calculated amount
                };

            default:
                return { type: 'none' };
        }

        return { type: 'none' };
    }

    /**
     * Evaluate a trade offer for AI decision making
     * Returns the net value of the trade for the AI player
     */
    static evaluateTradeOffer(
        state: GalactopolyGameState,
        aiPlayerSlot: number,
        tradeOffer: import('$lib/game/entities/gameTypes').TradeOffer
    ): number {
        // Calculate value of what AI is giving up
        let givingUpValue = 0;
        
        // Value of properties being given up
        for (const propId of (aiPlayerSlot === tradeOffer.initiatorSlot 
            ? tradeOffer.initiatorProperties 
            : tradeOffer.recipientProperties)) {
            const price = this.getAdjustedPropertyPrice(state, propId);
            givingUpValue += price;
        }
        
        // Value of money being given up
        givingUpValue += aiPlayerSlot === tradeOffer.initiatorSlot 
            ? tradeOffer.initiatorMoney 
            : tradeOffer.recipientMoney;
        
        // Calculate value of what AI is receiving
        let receivingValue = 0;
        
        // Value of properties being received
        for (const propId of (aiPlayerSlot === tradeOffer.initiatorSlot 
            ? tradeOffer.recipientProperties 
            : tradeOffer.initiatorProperties)) {
            const price = this.getAdjustedPropertyPrice(state, propId);
            receivingValue += price;
        }
        
        // Value of money being received
        receivingValue += aiPlayerSlot === tradeOffer.initiatorSlot 
            ? tradeOffer.recipientMoney 
            : tradeOffer.initiatorMoney;
        
        // Return net value (positive = beneficial, negative = not beneficial)
        return receivingValue - givingUpValue;
    }

    /**
     * Decide whether AI should accept a trade offer
     */
    static shouldAcceptTrade(
        state: GalactopolyGameState,
        aiPlayerSlot: number,
        tradeOffer: import('$lib/game/entities/gameTypes').TradeOffer
    ): boolean {
        const player = state.getPlayerBySlot(aiPlayerSlot);
        if (!player) return false;
        
        const difficulty = (player.difficulty || 'medium') as AiDifficulty;
        
        // Calculate value of what AI is giving up
        const givingUpValue = aiPlayerSlot === tradeOffer.initiatorSlot
            ? tradeOffer.initiatorProperties.reduce((sum, id) => sum + this.getAdjustedPropertyPrice(state, id), 0) + tradeOffer.initiatorMoney
            : tradeOffer.recipientProperties.reduce((sum, id) => sum + this.getAdjustedPropertyPrice(state, id), 0) + tradeOffer.recipientMoney;
        
        // Calculate value of what AI is receiving
        const receivingValue = aiPlayerSlot === tradeOffer.initiatorSlot
            ? tradeOffer.recipientProperties.reduce((sum, id) => sum + this.getAdjustedPropertyPrice(state, id), 0) + tradeOffer.recipientMoney
            : tradeOffer.initiatorProperties.reduce((sum, id) => sum + this.getAdjustedPropertyPrice(state, id), 0) + tradeOffer.initiatorMoney;
        
        // Easy AI accepts if receiving value is at least half of giving up value
        if (difficulty === 'easy') {
            return receivingValue >= givingUpValue * 0.5;
        }
        
        // Medium and Hard AI only accept beneficial trades
        const netValue = receivingValue - givingUpValue;
        
        if (difficulty === 'medium') {
            // Medium AI accepts if trade is at least slightly beneficial (5% threshold)
            return netValue >= 0;
        } else if (difficulty === 'hard') {
            // Hard AI requires more significant benefit (10% of giving up value)
            const threshold = givingUpValue * 0.1;
            return netValue >= threshold;
        }
        
        return false;
    }
}

