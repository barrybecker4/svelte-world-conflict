/**
 * AI Trade Proposal
 * Handles AI trade proposal logic for finding and proposing beneficial trades
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { TradeManager } from '$lib/game/mechanics/TradeManager';
import { getPropertyByAnyType } from '$lib/game/mechanics/propertyUtils';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';
import type { AiDifficulty } from './AiDecisionMaker';
import { logger } from 'multiplayer-framework/shared';
import {
    getAdjustedPropertyPrice,
    getTwoOfThreeBonusForProperty,
    wouldCompleteSet,
    wouldHaveTwoOfThree,
    getCompletedSetValue
} from './aiPropertyUtils';

export interface TradeCandidate {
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
                    if (unownedProps.length > 0 && !wouldCompleteSet(state, playerSlot, propertiesGaining, propertiesLosing)) {
                        const bonusValue = getTwoOfThreeBonusForProperty(propId);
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
                    
                    if (unownedSpaceports.length > 0 && !wouldCompleteSet(state, playerSlot, propertiesGaining, propertiesLosing)) {
                        const bonusValue = getTwoOfThreeBonusForProperty(propId);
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
        let gainingValue = propertiesGaining.reduce((sum, id) => sum + getAdjustedPropertyPrice(state, id), 0);
        let losingValue = propertiesLosing.reduce((sum, id) => sum + getAdjustedPropertyPrice(state, id), 0);
        
        // Add money
        gainingValue += moneyGaining;
        losingValue += moneyLosing;
        
        // Add completed set bonuses (handles multiple completed sets correctly)
        gainingValue += getCompletedSetValue(state, playerSlot, propertiesGaining, propertiesLosing);
        
        // Add two-of-three bonus if requested
        if (includeTwoOfThreeBonus) {
            const twoOfThreeBonus = this.calculateTwoOfThreeBonus(state, playerSlot, propertiesGaining, propertiesLosing);
            gainingValue += twoOfThreeBonus;
        }
        
        return gainingValue - losingValue;
    }

    /**
     * Get tradable properties (no buildings, not mortgaged)
     */
    private static getTradableProperties(
        state: GalactopolyGameState,
        playerSlot: number
    ): number[] {
        const properties = state.getPlayerProperties(playerSlot);
        return properties.filter(propId => {
            if (state.isPropertyMortgaged(propId)) return false;
            const { colonies, cities } = state.getBuildingCount(propId);
            return colonies === 0 && cities === 0;
        });
    }

    /**
     * Evaluate a property swap trade
     */
    private static evaluatePropertySwap(
        state: GalactopolyGameState,
        aiPlayerSlot: number,
        otherPlayerSlot: number,
        aiPropId: number,
        otherPropId: number,
        difficulty: AiDifficulty
    ): { aiCompletes: boolean; otherCompletes: boolean; aiValue: number; recipientValue: number } | null {
        const aiCompletes = wouldCompleteSet(state, aiPlayerSlot, [otherPropId], [aiPropId]);
        const otherCompletes = wouldCompleteSet(state, otherPlayerSlot, [aiPropId], [otherPropId]);
        
        // Medium AI only considers trades where both complete sets
        if (difficulty === 'medium' && (!aiCompletes || !otherCompletes)) {
            return null;
        }
        
        const aiValue = this.evaluateTradeValue(
            state,
            aiPlayerSlot,
            [otherPropId],
            [aiPropId],
            0,
            0,
            difficulty === 'hard'
        );
        
        const recipientValue = this.evaluateTradeValue(
            state,
            otherPlayerSlot,
            [aiPropId],
            [otherPropId],
            0,
            0,
            false
        );
        
        return { aiCompletes, otherCompletes, aiValue, recipientValue };
    }

    /**
     * Check if a trade candidate meets medium AI criteria
     */
    private static isMediumTradeCandidate(
        aiCompletes: boolean,
        otherCompletes: boolean,
        aiValue: number,
        recipientValue: number
    ): boolean {
        return aiCompletes && otherCompletes && Math.abs(aiValue - recipientValue) < 200;
    }

    /**
     * Check if a trade candidate meets hard AI criteria
     */
    private static isHardTradeCandidate(
        state: GalactopolyGameState,
        aiPropId: number,
        otherPlayerSlot: number,
        otherPropId: number,
        otherCompletes: boolean,
        aiValue: number
    ): boolean {
        const propertyValue = getAdjustedPropertyPrice(state, aiPropId);
        const opponentSetBonus = otherCompletes 
            ? getCompletedSetValue(state, otherPlayerSlot, [aiPropId], [otherPropId])
            : 0;
        const givingUpValue = propertyValue + opponentSetBonus;
        const adjustedAiValue = aiValue - opponentSetBonus;
        const favorPercentage = givingUpValue > 0 ? (adjustedAiValue / givingUpValue) * 100 : 0;
        
        return favorPercentage >= 0 && favorPercentage <= 40;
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
        
        const tradableAiProperties = this.getTradableProperties(state, aiPlayerSlot);
        
        // Iterate through all other players
        for (const otherPlayer of state.players) {
            if (otherPlayer.slotIndex === aiPlayerSlot) continue;
            if (state.isPlayerEliminated(otherPlayer.slotIndex)) continue;
            
            const tradableOtherProperties = this.getTradableProperties(state, otherPlayer.slotIndex);
            
            // Find properties that would complete sets for either player
            for (const aiPropId of tradableAiProperties) {
                for (const otherPropId of tradableOtherProperties) {
                    const evaluation = this.evaluatePropertySwap(
                        state,
                        aiPlayerSlot,
                        otherPlayer.slotIndex,
                        aiPropId,
                        otherPropId,
                        difficulty
                    );
                    
                    if (!evaluation) continue;
                    
                    const { aiCompletes, otherCompletes, aiValue, recipientValue } = evaluation;
                    
                    // Check difficulty-specific criteria
                    let shouldInclude = false;
                    if (difficulty === 'medium') {
                        shouldInclude = this.isMediumTradeCandidate(aiCompletes, otherCompletes, aiValue, recipientValue);
                    } else if (difficulty === 'hard') {
                        const aiGainsTwoOfThree = wouldHaveTwoOfThree(state, aiPlayerSlot, [otherPropId], [aiPropId]);
                        const aiProgressesTowardSet = aiCompletes || aiGainsTwoOfThree;
                        shouldInclude = aiProgressesTowardSet && this.isHardTradeCandidate(
                            state,
                            aiPropId,
                            otherPlayer.slotIndex,
                            otherPropId,
                            otherCompletes,
                            aiValue
                        );
                    }
                    
                    if (shouldInclude) {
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

        const rejected = state.state.rejectedTradeOfferSignatures ?? [];
        return candidates.filter(c => {
            const sig = TradeManager.getTradeOfferSignature(
                aiPlayerSlot,
                c.recipientSlot,
                c.initiatorProperties,
                c.recipientProperties
            );
            return !rejected.includes(sig);
        });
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
