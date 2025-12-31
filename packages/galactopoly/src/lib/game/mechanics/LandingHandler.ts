/**
 * Landing Handler
 * Determines what action should be taken when a player lands on a space
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import type { BoardSpace } from '../entities/gameTypes';
import { getBoardSpaceAtPosition } from '../constants/boardLayout';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '../constants/boardLayout';
import { getPropertyById } from '../constants/properties';
import { PropertyManager } from './PropertyManager';
import { RentCalculator } from './RentCalculator';

export interface LandingAction {
    type: 'buy-property' | 'pay-rent' | 'draw-card' | 'go-to-jail' | 'hyperwarp' | 'lottery' | 'tax' | 'none';
    space?: BoardSpace;
    propertyId?: number;
    propertyName?: string;
    propertyPrice?: number;
    ownerSlot?: number;
    ownerName?: string;
    rent?: number;
    diceRoll?: number;
    cardType?: 'random-events' | 'social-admin';
    taxAmount?: number;
    passedHyperwarp?: boolean;
    message?: string; // Optional message to display to the player
}

export class LandingHandler {
    /**
     * Handle player landing on a space
     */
    static handleLanding(
        state: GalactopolyGameState,
        playerSlot: number,
        position: number,
        diceRoll?: number
    ): LandingAction {
        const space = state.getBoardSpaceAtPosition(position);
        
        if (!space) {
            return { type: 'none' };
        }

        // Check for "Go to Prison" space
        if (space.type === 'go-to-prison') {
            return {
                type: 'go-to-jail',
                space
            };
        }

        // Check for card spaces
        if (space.type === 'random-events') {
            return {
                type: 'draw-card',
                space,
                cardType: 'random-events'
            };
        }

        if (space.type === 'social-admin') {
            return {
                type: 'draw-card',
                space,
                cardType: 'social-admin'
            };
        }

        // Check for Hyperwarp (landing on it, not just passing)
        if (space.type === 'hyperwarp') {
            return {
                type: 'hyperwarp',
                space
            };
        }

        // Check for Lottery
        if (space.type === 'lottery') {
            return {
                type: 'lottery',
                space
            };
        }

        // Check for tax spaces
        if (space.type === 'wealth-tax') {
            const taxAmount = Math.floor(state.state.settings.hyperwarpPassingAmount * 0.1); // 10% of Hyperwarp amount
            return {
                type: 'tax',
                space,
                taxAmount
            };
        }

        if (space.type === 'luxury-tax') {
            const taxAmount = 75; // Fixed luxury tax
            return {
                type: 'tax',
                space,
                taxAmount
            };
        }

        // Check for property spaces (property, spaceport, utility)
        if (space.type === 'property' || space.type === 'spaceport' || space.type === 'utility') {
            return this.handlePropertyLanding(state, playerSlot, space, diceRoll);
        }

        // Interstellar Prison - just visiting (not landing from "go to prison")
        if (space.type === 'interstellar-prison') {
            return { type: 'none', space };
        }

        return { type: 'none', space };
    }

    /**
     * Handle landing on a property (regular property, spaceport, or utility)
     */
    private static handlePropertyLanding(
        state: GalactopolyGameState,
        playerSlot: number,
        space: BoardSpace,
        diceRoll?: number
    ): LandingAction {
        // Get property ID from space
        let propertyId: number | undefined;
        let propertyName: string = space.name;
        let propertyPrice: number = 0;

        // Determine property ID and price based on space type
        if (space.type === 'property') {
            // Properties in board layout have id field
            if ('id' in space && typeof space.id === 'number') {
                propertyId = space.id;
                const property = getPropertyById(propertyId);
                if (property) {
                    propertyName = property.name;
                    propertyPrice = PropertyManager.getPropertyPrice(state, propertyId);
                }
            } else {
                // Fallback: find property by position
                const property = state.state.properties.find(p => p.position === space.position);
                if (property) {
                    propertyId = property.id;
                    propertyName = property.name;
                    propertyPrice = PropertyManager.getPropertyPrice(state, propertyId);
                }
            }
        } else if (space.type === 'spaceport') {
            const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.position === space.position);
            if (spaceport) {
                propertyId = spaceport.id;
                propertyName = spaceport.name;
                propertyPrice = PropertyManager.getPropertyPrice(state, propertyId);
            }
        } else if (space.type === 'utility') {
            const utility = UTILITY_PROPERTIES.find(u => u.position === space.position);
            if (utility) {
                propertyId = utility.id;
                propertyName = utility.name;
                propertyPrice = PropertyManager.getPropertyPrice(state, propertyId);
            }
        }

        if (!propertyId) {
            return { type: 'none', space };
        }

        // Check if property is owned
        const ownerSlot = state.getPropertyOwner(propertyId);
        
        if (ownerSlot === undefined) {
            // Property is unowned - player can buy it
            return {
                type: 'buy-property',
                space,
                propertyId,
                propertyName,
                propertyPrice
            };
        }

        if (ownerSlot === playerSlot) {
            // Player owns this property - no action needed
            return { type: 'none', space };
        }

        // Property is owned by another player - calculate rent
        const rent = RentCalculator.calculateRent(state, propertyId, ownerSlot, diceRoll);
        const owner = state.getPlayerBySlot(ownerSlot);
        const ownerName = owner?.name || `Player ${ownerSlot + 1}`;

        return {
            type: 'pay-rent',
            space,
            propertyId,
            propertyName,
            ownerSlot,
            ownerName,
            rent,
            diceRoll
        };
    }
}

