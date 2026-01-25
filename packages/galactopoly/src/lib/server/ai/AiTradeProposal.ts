/**
 * AI Trade Proposal
 * Handles AI trade proposal logic for finding and proposing beneficial trades
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { TradeManager } from '$lib/game/mechanics/TradeManager';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { getPropertyByAnyType } from '$lib/game/mechanics/propertyUtils';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';
import { PROPERTIES } from '$lib/game/constants/properties';
import { RentCalculator } from '$lib/game/mechanics/RentCalculator';
import type { AiDifficulty } from './AiDecisionMaker';
import { logger } from 'multiplayer-framework/shared';

interface TradeCandidate {
    recipientSlot: number;
    initiatorProperties: number[];
    recipientProperties: number[];
    initiatorMoney: number;
    recipientMoney: number;
    aiValue: number; // Net value for the AI
    recipientValue: number; // Net value for the recipient
    aiCompletesSet: boolean;
    recipientCompletesSet: boolean;
}

export class AiTradeProposal {
    /**
     * Get completed set value for a property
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
     * Get adjusted property price (with multiplier)
     */
    private static getAdjustedPropertyPrice(
        state: GalactopolyGameState,
        propertyId: number
    ): number {
        const propertyPrice = PropertyManager.getPropertyPrice(state, propertyId);
        return Math.floor(propertyPrice * state.state.settings.planetsCostMultiple);
    }

    /**
     * Check if a player would complete a set after gaining/losing properties
     */
    private static wouldCompleteSet(
        state: GalactopolyGameState,
        playerSlot: number,
        propertiesGaining: number[],
        propertiesLosing: number[]
    ): boolean {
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
        for (const propId of propertiesGaining) {
            const property = getPropertyByAnyType(propId);
            if (!property) continue;
            
            if (property.type === 'property') {
                const color = property.color;
                const allPropsOfColor = state.state.properties.filter(p => p.color === color);
                const wouldHaveAll = allPropsOfColor.every(p => currentProps.has(p.id));
                
                if (wouldHaveAll) {
                    const allUnmortgaged = allPropsOfColor.every(prop => {
                        if (propertiesGaining.includes(prop.id)) return true;
                        return !state.isPropertyMortgaged(prop.id);
                    });
                    if (allUnmortgaged) {
                        return true;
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
                        return true;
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
                        return true;
                    }
                }
            }
        }
        
        return false;
    }

    /**
     * Calculate two-of-three bonus for acquiring properties
     * Returns bonus if player would have 2 of a set where the 3rd (or remaining) isn't owned by anyone
     */
    private static calculateTwoOfThreeBonus(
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
        
        let bonus = 0;
        const processedSets = new Set<string>();
        
        for (const propId of propertiesGaining) {
            const property = getPropertyByAnyType(propId);
            if (!property) continue;
            
            if (property.type === 'property') {
                const color = property.color;
                const setKey = `planet-${color}`;
                if (processedSets.has(setKey)) continue;
                processedSets.add(setKey);
                
                const allPropsOfColor = state.state.properties.filter(p => p.color === color);
                const ownedCount = allPropsOfColor.filter(p => currentProps.has(p.id)).length;
                
                // Check if player would have 2 of a 3-property set (or 2 of 2 for brown/blue)
                // and the remaining properties aren't owned by anyone
                if (ownedCount >= 2) {
                    const unownedProps = allPropsOfColor.filter(p => {
                        const owner = state.getPropertyOwner(p.id);
                        return owner === undefined;
                    });
                    
                    // If there are unowned properties in the set, apply bonus
                    if (unownedProps.length > 0 && !this.wouldCompleteSet(state, playerSlot, propertiesGaining, propertiesLosing)) {
                        const bonusValue = this.getTwoOfThreeBonusForProperty(propId);
                        if (bonusValue > 0) {
                            bonus += bonusValue;
                        }
                    }
                }
            } else if (property.type === 'spaceport') {
                const setKey = 'spaceport';
                if (processedSets.has(setKey)) continue;
                processedSets.add(setKey);
                
                const ownedCount = SPACEPORT_PROPERTIES.filter(sp => currentProps.has(sp.id)).length;
                
                // For spaceports, check if player would have 2 of 4 and remaining aren't owned
                if (ownedCount >= 2) {
                    const unownedSpaceports = SPACEPORT_PROPERTIES.filter(sp => {
                        const owner = state.getPropertyOwner(sp.id);
                        return owner === undefined;
                    });
                    
                    if (unownedSpaceports.length > 0 && !this.wouldCompleteSet(state, playerSlot, propertiesGaining, propertiesLosing)) {
                        const bonusValue = this.getTwoOfThreeBonusForProperty(propId);
                        if (bonusValue > 0) {
                            bonus += bonusValue;
                        }
                    }
                }
            }
        }
        
        return bonus;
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
                    const allUnmortgaged = allPropsOfColor.every(prop => {
                        if (propertiesGaining.includes(prop.id)) return true;
                        return !state.isPropertyMortgaged(prop.id);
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
     * Evaluate trade value for a player
     */
    private static evaluateTradeValue(
        state: GalactopolyGameState,
        playerSlot: number,
        propertiesGaining: number[],
        propertiesLosing: number[],
        moneyGaining: number,
        moneyLosing: number,
        includeTwoOfThreeBonus: boolean
    ): number {
        // Base property values
        let gainingValue = propertiesGaining.reduce((sum, id) => sum + this.getAdjustedPropertyPrice(state, id), 0);
        let losingValue = propertiesLosing.reduce((sum, id) => sum + this.getAdjustedPropertyPrice(state, id), 0);
        
        // Add money
        gainingValue += moneyGaining;
        losingValue += moneyLosing;
        
        // Add completed set bonuses
        if (this.wouldCompleteSet(state, playerSlot, propertiesGaining, propertiesLosing)) {
            // Get the set value from the first property being gained (they should all have the same value)
            if (propertiesGaining.length > 0) {
                const setValue = this.getCompletedSetValueForProperty(propertiesGaining[0]);
                gainingValue += setValue;
            }
        }
        
        // Add two-of-three bonus if requested
        if (includeTwoOfThreeBonus) {
            const twoOfThreeBonus = this.calculateTwoOfThreeBonus(state, playerSlot, propertiesGaining, propertiesLosing);
            gainingValue += twoOfThreeBonus;
        }
        
        return gainingValue - losingValue;
    }

    /**
     * Find beneficial trades for the AI player
     */
    static findBeneficialTrades(
        state: GalactopolyGameState,
        aiPlayerSlot: number,
        difficulty: AiDifficulty
    ): TradeCandidate[] {
        const candidates: TradeCandidate[] = [];
        const aiPlayer = state.getPlayerBySlot(aiPlayerSlot);
        if (!aiPlayer) return candidates;
        
        const aiProperties = state.getPlayerProperties(aiPlayerSlot);
        
        // Filter out properties with buildings or mortgaged
        const tradableAiProperties = aiProperties.filter(propId => {
            if (state.isPropertyMortgaged(propId)) return false;
            const { colonies, cities } = state.getBuildingCount(propId);
            return colonies === 0 && cities === 0;
        });
        
        // Iterate through all other players
        for (const otherPlayer of state.players) {
            if (otherPlayer.slotIndex === aiPlayerSlot) continue;
            if (state.isPlayerEliminated(otherPlayer.slotIndex)) continue;
            
            const otherProperties = state.getPlayerProperties(otherPlayer.slotIndex);
            const tradableOtherProperties = otherProperties.filter(propId => {
                if (state.isPropertyMortgaged(propId)) return false;
                const { colonies, cities } = state.getBuildingCount(propId);
                return colonies === 0 && cities === 0;
            });
            
            // Find properties that would complete sets for either player
            for (const aiPropId of tradableAiProperties) {
                for (const otherPropId of tradableOtherProperties) {
                    // Check if this trade would complete sets
                    const aiCompletes = this.wouldCompleteSet(
                        state,
                        aiPlayerSlot,
                        [otherPropId],
                        [aiPropId]
                    );
                    const otherCompletes = this.wouldCompleteSet(
                        state,
                        otherPlayer.slotIndex,
                        [aiPropId],
                        [otherPropId]
                    );
                    
                    // Medium AI only considers trades where both complete sets
                    if (difficulty === 'medium' && (!aiCompletes || !otherCompletes)) {
                        continue;
                    }
                    
                    // Evaluate trade value
                    const aiValue = this.evaluateTradeValue(
                        state,
                        aiPlayerSlot,
                        [otherPropId],
                        [aiPropId],
                        0,
                        0,
                        difficulty === 'hard' // Include twoOfThreeBonus for hard AI
                    );
                    
                    const recipientValue = this.evaluateTradeValue(
                        state,
                        otherPlayer.slotIndex,
                        [aiPropId],
                        [otherPropId],
                        0,
                        0,
                        false // Recipient evaluation doesn't need twoOfThreeBonus
                    );
                    
                    // For medium AI, propose balanced trades
                    if (difficulty === 'medium') {
                        if (aiCompletes && otherCompletes && Math.abs(aiValue - recipientValue) < 200) {
                            candidates.push({
                                recipientSlot: otherPlayer.slotIndex,
                                initiatorProperties: [aiPropId],
                                recipientProperties: [otherPropId],
                                initiatorMoney: 0,
                                recipientMoney: 0,
                                aiValue,
                                recipientValue,
                                aiCompletesSet: aiCompletes,
                                recipientCompletesSet: otherCompletes
                            });
                        }
                    } else if (difficulty === 'hard') {
                        // Hard AI can propose trades 0-40% in favor
                        // Calculate what the AI is effectively giving up (property value + opponent's set bonus)
                        const propertyValue = this.getAdjustedPropertyPrice(state, aiPropId);
                        const opponentSetBonus = otherCompletes 
                            ? this.getCompletedSetValue(state, otherPlayer.slotIndex, [aiPropId], [otherPropId])
                            : 0;
                        const givingUpValue = propertyValue + opponentSetBonus;
                        
                        // Adjust aiValue to account for opponent's set bonus as a negative
                        // aiValue already includes AI's set bonus, but we need to subtract opponent's bonus
                        const adjustedAiValue = aiValue - opponentSetBonus;
                        
                        // Calculate what percentage in favor this would be
                        const favorPercentage = givingUpValue > 0 ? (adjustedAiValue / givingUpValue) * 100 : 0;
                        
                        // Only consider trades that are 0-40% in favor
                        if (favorPercentage >= 0 && favorPercentage <= 40) {
                            candidates.push({
                                recipientSlot: otherPlayer.slotIndex,
                                initiatorProperties: [aiPropId],
                                recipientProperties: [otherPropId],
                                initiatorMoney: 0,
                                recipientMoney: 0,
                                aiValue,
                                recipientValue,
                                aiCompletesSet: aiCompletes,
                                recipientCompletesSet: otherCompletes
                            });
                        }
                    }
                }
            }
        }
        
        return candidates;
    }

    /**
     * Determine if AI should propose a trade based on difficulty and probability
     */
    static shouldProposeTrade(difficulty: AiDifficulty, hasBeneficialTrade: boolean): boolean {
        if (difficulty === 'easy') {
            return false; // Easy AI never proposes
        }
        
        if (!hasBeneficialTrade) {
            return false;
        }
        
        const random = Math.random();
        if (difficulty === 'medium') {
            return random < 0.3; // 30% chance
        } else if (difficulty === 'hard') {
            return random < 0.7; // 70% chance
        }
        
        return false;
    }

    /**
     * Propose a trade
     */
    static proposeTrade(
        state: GalactopolyGameState,
        aiPlayerSlot: number,
        candidate: TradeCandidate
    ): { success: boolean; error?: string; tradeOffer?: any } {
        const result = TradeManager.createTradeOffer(
            state,
            aiPlayerSlot,
            candidate.recipientSlot,
            candidate.initiatorProperties,
            candidate.recipientProperties,
            candidate.initiatorMoney,
            candidate.recipientMoney
        );
        
        return result;
    }
}
