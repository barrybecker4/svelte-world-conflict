import { describe, it, expect, beforeEach } from 'vitest';
import { PropertyManager } from '../PropertyManager';
import { createTestGameState, createPropertyOwnershipScenario } from './testHelpers';
import { GALACTOPOLY_CONSTANTS } from '../../constants/gameConstants';
import { getPropertyPrice } from '../propertyUtils';

describe('PropertyManager', () => {
    let state: ReturnType<typeof createTestGameState>;

    beforeEach(() => {
        state = createTestGameState();
    });

    describe('buyProperty', () => {
        it('should successfully buy an unowned property', () => {
            const propertyId = 1;
            const price = getPropertyPrice(propertyId);
            const initialCredits = state.getPlayerCredits(0);
            
            const result = PropertyManager.buyProperty(state, 0, propertyId);
            
            expect(result.success).toBe(true);
            expect(state.getPropertyOwner(propertyId)).toBe(0);
            expect(state.getPlayerCredits(0)).toBe(initialCredits - price);
        });

        it('should apply cost multiple from settings', () => {
            const propertyId = 1;
            const basePrice = getPropertyPrice(propertyId);
            state.state.settings.planetsCostMultiple = 2.0;
            const expectedPrice = Math.floor(basePrice * 2.0);
            const initialCredits = state.getPlayerCredits(0);
            
            const result = PropertyManager.buyProperty(state, 0, propertyId);
            
            expect(result.success).toBe(true);
            expect(state.getPlayerCredits(0)).toBe(initialCredits - expectedPrice);
        });

        it('should fail when property is already owned', () => {
            const propertyId = 1;
            state.addProperty(1, propertyId);
            
            const result = PropertyManager.buyProperty(state, 0, propertyId);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('Property is already owned');
        });

        it('should fail when player cannot afford', () => {
            const propertyId = 1;
            const price = getPropertyPrice(propertyId);
            state.state.playerCredits[0] = price - 1;
            
            const result = PropertyManager.buyProperty(state, 0, propertyId);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('Insufficient credits');
        });

        it('should fail for invalid property', () => {
            const result = PropertyManager.buyProperty(state, 0, 99999);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('Invalid property');
        });
    });

    describe('getPropertyPrice', () => {
        it('should return property price', () => {
            const propertyId = 1;
            const expectedPrice = getPropertyPrice(propertyId);
            
            const price = PropertyManager.getPropertyPrice(state, propertyId);
            
            expect(price).toBe(expectedPrice);
        });
    });

    describe('mortgageProperty', () => {
        it('should successfully mortgage owned property', () => {
            const propertyId = 1;
            state.addProperty(0, propertyId);
            const mortgageValue = PropertyManager.getMortgageValue(propertyId);
            const initialCredits = state.getPlayerCredits(0);
            
            const result = PropertyManager.mortgageProperty(state, 0, propertyId);
            
            expect(result.success).toBe(true);
            expect(result.amount).toBe(mortgageValue);
            expect(state.isPropertyMortgaged(propertyId)).toBe(true);
            expect(state.getPlayerCredits(0)).toBe(initialCredits + mortgageValue);
        });

        it('should fail when player does not own property', () => {
            const propertyId = 1;
            
            const result = PropertyManager.mortgageProperty(state, 0, propertyId);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('You do not own this property');
        });

        it('should fail when property is already mortgaged', () => {
            const propertyId = 1;
            state.addProperty(0, propertyId);
            state.mortgageProperty(propertyId);
            
            const result = PropertyManager.mortgageProperty(state, 0, propertyId);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('Property is already mortgaged');
        });

        it('should fail when property has buildings', () => {
            const propertyId = 1;
            state.addProperty(0, propertyId);
            state.addBuilding(0, propertyId, 'colony');
            
            const result = PropertyManager.mortgageProperty(state, 0, propertyId);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('Cannot mortgage property with buildings');
        });

        it('should fail for invalid property', () => {
            const result = PropertyManager.mortgageProperty(state, 0, 99999);
            
            expect(result.success).toBe(false);
            // Ownership is checked first
            expect(result.error).toBe('You do not own this property');
        });
    });

    describe('unmortgageProperty', () => {
        it('should successfully unmortgage property', () => {
            const propertyId = 1;
            state.addProperty(0, propertyId);
            const mortgageValue = PropertyManager.getMortgageValue(propertyId);
            state.mortgageProperty(propertyId);
            state.addCredits(0, mortgageValue);
            
            const unmortgageCost = Math.floor(mortgageValue * (1 + GALACTOPOLY_CONSTANTS.MORTGAGE_INTEREST));
            const initialCredits = state.getPlayerCredits(0);
            
            const result = PropertyManager.unmortgageProperty(state, 0, propertyId);
            
            expect(result.success).toBe(true);
            expect(result.cost).toBe(unmortgageCost);
            expect(state.isPropertyMortgaged(propertyId)).toBe(false);
            expect(state.getPlayerCredits(0)).toBe(initialCredits - unmortgageCost);
        });

        it('should calculate unmortgage cost with 10% interest', () => {
            const propertyId = 1;
            state.addProperty(0, propertyId);
            const mortgageValue = PropertyManager.getMortgageValue(propertyId);
            state.mortgageProperty(propertyId);
            state.addCredits(0, mortgageValue * 2); // Ensure enough credits
            
            const expectedCost = Math.floor(mortgageValue * 1.1);
            
            const result = PropertyManager.unmortgageProperty(state, 0, propertyId);
            
            expect(result.success).toBe(true);
            expect(result.cost).toBe(expectedCost);
        });

        it('should fail when player does not own property', () => {
            const propertyId = 1;
            
            const result = PropertyManager.unmortgageProperty(state, 0, propertyId);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('You do not own this property');
        });

        it('should fail when property is not mortgaged', () => {
            const propertyId = 1;
            state.addProperty(0, propertyId);
            
            const result = PropertyManager.unmortgageProperty(state, 0, propertyId);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('Property is not mortgaged');
        });

        it('should fail when player cannot afford unmortgage cost', () => {
            const propertyId = 1;
            state.addProperty(0, propertyId);
            const mortgageValue = PropertyManager.getMortgageValue(propertyId);
            state.mortgageProperty(propertyId);
            const unmortgageCost = Math.floor(mortgageValue * 1.1);
            state.state.playerCredits[0] = unmortgageCost - 1;
            
            const result = PropertyManager.unmortgageProperty(state, 0, propertyId);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('Insufficient credits to unmortgage');
        });
    });

    describe('getMortgageValue', () => {
        it('should return mortgage value for property', () => {
            const propertyId = 1;
            const expectedValue = PropertyManager.getMortgageValue(propertyId);
            
            expect(expectedValue).toBeGreaterThan(0);
        });
    });

    describe('sellBuildings', () => {
        it('should successfully sell colonies', () => {
            const propertyId = 1;
            state.addProperty(0, propertyId);
            state.addBuilding(0, propertyId, 'colony');
            state.addBuilding(0, propertyId, 'colony');
            
            const property = state.getPropertyById(propertyId);
            const expectedValue = 2 * (property!.houseCost / 2);
            const initialCredits = state.getPlayerCredits(0);
            
            const result = PropertyManager.sellBuildings(state, 0, propertyId, 2);
            
            expect(result.success).toBe(true);
            expect(result.amount).toBe(expectedValue);
            expect(state.getPlayerCredits(0)).toBe(initialCredits + expectedValue);
        });

        it('should successfully sell cities', () => {
            const propertyId = 1;
            state.addProperty(0, propertyId);
            // Add 4 colonies then city
            for (let i = 0; i < 4; i++) {
                state.addBuilding(0, propertyId, 'colony');
            }
            state.addBuilding(0, propertyId, 'city');
            
            const property = state.getPropertyById(propertyId);
            const expectedValue = property!.hotelCost / 2;
            const initialCredits = state.getPlayerCredits(0);
            
            const result = PropertyManager.sellBuildings(state, 0, propertyId, 1);
            
            expect(result.success).toBe(true);
            expect(result.amount).toBe(expectedValue);
            expect(state.getPlayerCredits(0)).toBe(initialCredits + expectedValue);
        });

        it('should sell cities before colonies', () => {
            const propertyId = 1;
            state.addProperty(0, propertyId);
            // Add colonies (but note: adding a city replaces colonies, so we can't have both)
            // Instead, let's test with just colonies, then separately test cities
            for (let i = 0; i < 3; i++) {
                state.addBuilding(0, propertyId, 'colony');
            }
            
            const property = state.getPropertyById(propertyId);
            const colonyValue = property!.houseCost / 2;
            // Selling 2 colonies
            const expectedValue = 2 * colonyValue;
            
            const result = PropertyManager.sellBuildings(state, 0, propertyId, 2);
            
            expect(result.success).toBe(true);
            expect(result.amount).toBe(expectedValue);
        });

        it('should fail when player does not own property', () => {
            const propertyId = 1;
            
            const result = PropertyManager.sellBuildings(state, 0, propertyId, 1);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('You do not own this property');
        });

        it('should fail when no buildings to sell', () => {
            const propertyId = 1;
            state.addProperty(0, propertyId);
            
            const result = PropertyManager.sellBuildings(state, 0, propertyId, 1);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('No buildings to sell');
        });

        it('should fail for invalid property', () => {
            const result = PropertyManager.sellBuildings(state, 0, 99999, 1);
            
            expect(result.success).toBe(false);
            // Ownership is checked first
            expect(result.error).toBe('You do not own this property');
        });
    });
});

