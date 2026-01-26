/**
 * Landing Handler
 * Determines what action should be taken when a player lands on a space
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import type { BoardSpace } from '../entities/gameTypes';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '../constants/boardLayout';
import { PropertyManager } from './PropertyManager';
import { RentCalculator } from './RentCalculator';
import { getPropertyByAnyType, getPropertyName } from './propertyUtils';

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
     * Extract property information from a space
     * Returns property ID, name, and price, or undefined if not found
     */
    private static extractPropertyInfo(
        state: GalactopolyGameState,
        space: BoardSpace
    ): { propertyId: number; propertyName: string; propertyPrice: number } | undefined {
        // Try to get property ID from space directly
        let propertyId: number | undefined;
        
        if ('id' in space && typeof space.id === 'number') {
            propertyId = space.id;
        } else if (space.type === 'spaceport') {
            const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.position === space.position);
            propertyId = spaceport?.id;
        } else if (space.type === 'utility') {
            const utility = UTILITY_PROPERTIES.find(u => u.position === space.position);
            propertyId = utility?.id;
        } else if (space.type === 'property') {
            // Fallback: find property by position
            const property = state.state.properties.find(p => p.position === space.position);
            propertyId = property?.id;
        }

        if (!propertyId) {
            return undefined;
        }

        const property = getPropertyByAnyType(propertyId);
        if (!property) {
            return undefined;
        }

        return {
            propertyId,
            propertyName: getPropertyName(propertyId),
            propertyPrice: PropertyManager.getPropertyPrice(propertyId)
        };
    }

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
            throw new Error(`Invalid position: ${position}. No board space found at this position.`);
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
        const propertyInfo = this.extractPropertyInfo(state, space);
        if (!propertyInfo) {
            return { type: 'none', space };
        }

        const { propertyId, propertyName, propertyPrice } = propertyInfo;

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

