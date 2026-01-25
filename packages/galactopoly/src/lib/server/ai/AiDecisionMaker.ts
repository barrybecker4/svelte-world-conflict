/**
 * AI Decision Maker
 * Handles AI decision logic for property purchases based on difficulty
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { RentCalculator } from '$lib/game/mechanics/RentCalculator';
import { getPropertyByAnyType } from '$lib/game/mechanics/propertyUtils';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

export interface AiAction {
    type: 'buy-property' | 'decline-property' | 'pay-rent' | 'pay-tax' | 'draw-card' | 'trade-offer' | 'trade-accept' | 'trade-reject' | 'build-colony' | 'build-city' | 'none';
    propertyId?: number;
    propertyName?: string;
    rent?: number;
    ownerSlot?: number;
    ownerName?: string;
    cardType?: 'random-events' | 'social-admin';
    taxAmount?: number;
    taxType?: 'wealth-tax' | 'luxury-tax';
    cost?: number;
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
     * Get the value of a completed set for a specific property
     * Returns the completedSetValue for the property's set
     */
    private static getCompletedSetValueForProperty(propertyId: number): number {
        const property = getPropertyByAnyType(propertyId);
        if (!property) return 0;
        return property.completedSetValue || 0;
    }

    /**
     * Get two-of-three bonus for a property
     */
    private static getTwoOfThreeBonusForProperty(propertyId: number): number {
        const property = getPropertyByAnyType(propertyId);
        if (!property) return 0;
        return property.twoOfThreeBonus || 0;
    }

    /**
     * Get the total completed set value for properties being gained
     * This sums up the set values for any sets that would be completed
     */
    private static getCompletedSetValue(
        state: GalactopolyGameState,
        playerSlot: number,
        propertiesGaining: number[],
        propertiesLosing: number[]
    ): number {
        const currentProps = new Set(state.getPlayerProperties(playerSlot));
        
        // Remove properties being lost
        for (const propId of propertiesLosing) {
            currentProps.delete(propId);
        }
        
        // Add properties being gained
        for (const propId of propertiesGaining) {
            currentProps.add(propId);
        }
        
        const completedSets = new Set<string>();
        
        for (const propId of propertiesGaining) {
            const property = getPropertyByAnyType(propId);
            if (!property) continue;
            
            if (property.type === 'property') {
                const color = property.color;
                const allPropsOfColor = state.state.properties.filter(p => p.color === color);
                const wouldHaveAll = allPropsOfColor.every(p => currentProps.has(p.id));
                
                if (wouldHaveAll) {
                    const allUnmortgaged = allPropsOfColor.every(propId => {
                        if (propertiesGaining.includes(propId)) return true;
                        return !state.isPropertyMortgaged(propId);
                    });
                    if (allUnmortgaged) {
                        completedSets.add(`planet-${color}`);
                    }
                }
            } else if (property.type === 'spaceport') {
                const wouldHaveAllSpaceports = SPACEPORT_PROPERTIES.every(sp => currentProps.has(sp.id));
                if (wouldHaveAllSpaceports) {
                    const allUnmortgaged = SPACEPORT_PROPERTIES.every(sp => {
                        if (propertiesGaining.includes(sp.id)) return true;
                        return !state.isPropertyMortgaged(sp.id);
                    });
                    if (allUnmortgaged) {
                        completedSets.add('spaceport');
                    }
                }
            } else if (property.type === 'utility') {
                const wouldHaveAllUtilities = UTILITY_PROPERTIES.every(u => currentProps.has(u.id));
                if (wouldHaveAllUtilities) {
                    const allUnmortgaged = UTILITY_PROPERTIES.every(u => {
                        if (propertiesGaining.includes(u.id)) return true;
                        return !state.isPropertyMortgaged(u.id);
                    });
                    if (allUnmortgaged) {
                        completedSets.add('utility');
                    }
                }
            }
        }
        
        // Sum up the set values for completed sets
        let totalValue = 0;
        for (const propId of propertiesGaining) {
            const setKey = this.getSetKeyForProperty(propId);
            if (setKey && completedSets.has(setKey)) {
                totalValue += this.getCompletedSetValueForProperty(propId);
                // Only count each set once
                completedSets.delete(setKey);
            }
        }
        
        return totalValue;
    }

    /**
     * Get set key for a property (for tracking completed sets)
     */
    private static getSetKeyForProperty(propertyId: number): string | null {
        const property = getPropertyByAnyType(propertyId);
        if (!property) return null;
        
        if (property.type === 'property') {
            return `planet-${property.color}`;
        } else if (property.type === 'spaceport') {
            return 'spaceport';
        } else if (property.type === 'utility') {
            return 'utility';
        }
        
        return null;
    }

    /**
     * Check which sets would be completed by a player after a trade
     * Returns the number of sets that would be newly completed
     */
    private static getCompletedSetsFromTrade(
        state: GalactopolyGameState,
        playerSlot: number,
        propertiesGaining: number[],
        propertiesLosing: number[]
    ): number {
        // Create a temporary copy of player properties to simulate the trade
        const currentProps = new Set(state.getPlayerProperties(playerSlot));
        
        // Remove properties being lost
        for (const propId of propertiesLosing) {
            currentProps.delete(propId);
        }
        
        // Add properties being gained
        for (const propId of propertiesGaining) {
            currentProps.add(propId);
        }
        
        // Check each property being gained to see if it completes a set
        const completedSets = new Set<string>(); // Use set names to avoid duplicates
        
        for (const propId of propertiesGaining) {
            const property = getPropertyByAnyType(propId);
            if (!property) continue;
            
            // Check if this property would complete a set
            if (property.type === 'property') {
                const color = property.color;
                // Check if player would have all properties of this color
                const allPropsOfColor = state.state.properties.filter(p => p.color === color);
                const wouldHaveAll = allPropsOfColor.every(p => currentProps.has(p.id));
                
                if (wouldHaveAll) {
                    // Verify all properties in the set would be unmortgaged
                    // (We assume properties being traded are unmortgaged based on trade validation)
                    const allUnmortgaged = allPropsOfColor.every(propId => {
                        // If it's a property being gained, assume unmortgaged (trade validation ensures this)
                        if (propertiesGaining.includes(propId)) return true;
                        // Otherwise check current state
                        return !state.isPropertyMortgaged(propId);
                    });
                    
                    if (allUnmortgaged) {
                        completedSets.add(`planet-${color}`);
                    }
                }
            } else if (property.type === 'spaceport') {
                // Check if player would own all 4 spaceports
                const wouldHaveAllSpaceports = SPACEPORT_PROPERTIES.every(sp => currentProps.has(sp.id));
                if (wouldHaveAllSpaceports) {
                    // Verify all would be unmortgaged
                    const allUnmortgaged = SPACEPORT_PROPERTIES.every(sp => {
                        if (propertiesGaining.includes(sp.id)) return true;
                        return !state.isPropertyMortgaged(sp.id);
                    });
                    if (allUnmortgaged) {
                        completedSets.add('spaceport');
                    }
                }
            } else if (property.type === 'utility') {
                // Check if player would own both utilities
                const wouldHaveAllUtilities = UTILITY_PROPERTIES.every(u => currentProps.has(u.id));
                if (wouldHaveAllUtilities) {
                    // Verify both would be unmortgaged
                    const allUnmortgaged = UTILITY_PROPERTIES.every(u => {
                        if (propertiesGaining.includes(u.id)) return true;
                        return !state.isPropertyMortgaged(u.id);
                    });
                    if (allUnmortgaged) {
                        completedSets.add('utility');
                    }
                }
            }
        }
        
        return completedSets.size;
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
     * Get detailed reason why a trade offer was rejected
     */
    static getTradeRejectionReason(
        state: GalactopolyGameState,
        aiPlayerSlot: number,
        tradeOffer: import('$lib/game/entities/gameTypes').TradeOffer
    ): string {
        const player = state.getPlayerBySlot(aiPlayerSlot);
        if (!player) return 'Player not found';
        
        const difficulty = (player.difficulty || 'medium') as AiDifficulty;
        
        // Determine what AI is giving up and receiving
        const isInitiator = aiPlayerSlot === tradeOffer.initiatorSlot;
        const givingUpProperties = isInitiator ? tradeOffer.initiatorProperties : tradeOffer.recipientProperties;
        const receivingProperties = isInitiator ? tradeOffer.recipientProperties : tradeOffer.initiatorProperties;
        const givingUpMoney = isInitiator ? tradeOffer.initiatorMoney : tradeOffer.recipientMoney;
        const receivingMoney = isInitiator ? tradeOffer.recipientMoney : tradeOffer.initiatorMoney;
        
        // Calculate property values
        const givingUpPropertyValues = givingUpProperties.map(id => ({
            id,
            value: this.getAdjustedPropertyPrice(state, id)
        }));
        const receivingPropertyValues = receivingProperties.map(id => ({
            id,
            value: this.getAdjustedPropertyPrice(state, id)
        }));
        
        // Calculate completed set bonuses
        const otherPlayerSlot = isInitiator ? tradeOffer.recipientSlot : tradeOffer.initiatorSlot;
        const aiSetBonus = this.getCompletedSetValue(state, aiPlayerSlot, receivingProperties, givingUpProperties);
        const otherPlayerSetBonus = this.getCompletedSetValue(state, otherPlayerSlot, givingUpProperties, receivingProperties);
        
        // AI loses the value of sets the other player completes, gains value from sets AI completes
        const givingUpValue = givingUpPropertyValues.reduce((sum, p) => sum + p.value, 0) + givingUpMoney + otherPlayerSetBonus;
        const receivingValue = receivingPropertyValues.reduce((sum, p) => sum + p.value, 0) + receivingMoney + aiSetBonus;
        const netValue = receivingValue - givingUpValue;
        
        // Build detailed reason
        const givingUpParts: string[] = [];
        if (givingUpProperties.length > 0) {
            givingUpParts.push(`${givingUpProperties.length} propert${givingUpProperties.length === 1 ? 'y' : 'ies'} (${givingUpPropertyValues.reduce((sum, p) => sum + p.value, 0)} credits)`);
        }
        if (givingUpMoney > 0) {
            givingUpParts.push(`${givingUpMoney} credits`);
        }
        const givingUpText = givingUpParts.length > 0 ? givingUpParts.join(' + ') : 'nothing';
        
        const receivingParts: string[] = [];
        if (receivingProperties.length > 0) {
            receivingParts.push(`${receivingProperties.length} propert${receivingProperties.length === 1 ? 'y' : 'ies'} (${receivingPropertyValues.reduce((sum, p) => sum + p.value, 0)} credits)`);
        }
        if (receivingMoney > 0) {
            receivingParts.push(`${receivingMoney} credits`);
        }
        const receivingText = receivingParts.length > 0 ? receivingParts.join(' + ') : 'nothing';
        
        // Add completed set information
        let setInfo = '';
        if (aiSetBonus > 0 || otherPlayerSetBonus > 0) {
            setInfo = ` Completed sets: AI would gain ${aiSetBonus} credits, other player would gain ${otherPlayerSetBonus} credits.`;
        }
        
        let reason = `AI (${difficulty}) rejecting trade: Giving up ${givingUpText} (total: ${givingUpValue} credits) for ${receivingText} (total: ${receivingValue} credits).${setInfo} `;
        reason += `Net value: ${netValue >= 0 ? '+' : ''}${netValue} credits. `;
        
        if (difficulty === 'easy') {
            const requiredValue = Math.floor(givingUpValue * 0.5);
            reason += `Easy AI requires receiving at least ${requiredValue} credits (50% of giving up value), but only receiving ${receivingValue} credits.`;
        } else if (difficulty === 'medium') {
            const threshold = Math.floor(-0.20 * givingUpValue);
            reason += `Medium AI requires net value >= ${threshold} credits (up to 20% not in favor), but net value is ${netValue} credits.`;
        } else if (difficulty === 'hard') {
            reason += `Hard AI requires net value >= 0 credits (at least 0% in favor), but net value is ${netValue} credits.`;
        }
        
        return reason;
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
        
        // Determine what AI is giving up and receiving
        const isInitiator = aiPlayerSlot === tradeOffer.initiatorSlot;
        const givingUpProperties = isInitiator ? tradeOffer.initiatorProperties : tradeOffer.recipientProperties;
        const receivingProperties = isInitiator ? tradeOffer.recipientProperties : tradeOffer.initiatorProperties;
        const givingUpMoney = isInitiator ? tradeOffer.initiatorMoney : tradeOffer.recipientMoney;
        const receivingMoney = isInitiator ? tradeOffer.recipientMoney : tradeOffer.initiatorMoney;
        
        // Calculate property values
        const givingUpPropertyValue = givingUpProperties.reduce((sum, id) => sum + this.getAdjustedPropertyPrice(state, id), 0);
        const receivingPropertyValue = receivingProperties.reduce((sum, id) => sum + this.getAdjustedPropertyPrice(state, id), 0);
        
        // Calculate completed set bonuses
        const otherPlayerSlot = isInitiator ? tradeOffer.recipientSlot : tradeOffer.initiatorSlot;
        const aiSetBonus = this.getCompletedSetValue(state, aiPlayerSlot, receivingProperties, givingUpProperties);
        const otherPlayerSetBonus = this.getCompletedSetValue(state, otherPlayerSlot, givingUpProperties, receivingProperties);
        
        // AI loses the value of sets the other player completes, gains value from sets AI completes
        const givingUpValue = givingUpPropertyValue + givingUpMoney + otherPlayerSetBonus;
        const receivingValue = receivingPropertyValue + receivingMoney + aiSetBonus;
        
        // Easy AI accepts if receiving value is at least half of giving up value
        if (difficulty === 'easy') {
            return receivingValue >= givingUpValue * 0.5;
        }
        
        // Medium and Hard AI only accept beneficial trades
        const netValue = receivingValue - givingUpValue;
        
        if (difficulty === 'medium') {
            // Medium AI accepts negotiated proposals up to 20% not in favor
            return netValue >= -0.20 * givingUpValue;
        } else if (difficulty === 'hard') {
            // Hard AI accepts any trade that is at least 0% in their favor
            return netValue >= 0;
        }
        
        return false;
    }
}

