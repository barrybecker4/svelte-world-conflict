import { describe, it, expect } from 'vitest';
import {
    validateOwnership,
    validateNotMortgaged,
    validatePlayerInJail,
    validateBasicBuildingRequirements
} from '../validationHelpers';
import { createTestGameState, createPropertyOwnershipScenario } from './testHelpers';

describe('validationHelpers', () => {
    describe('validateOwnership', () => {
        it('should return null when player owns the property', () => {
            const state = createTestGameState();
            const propertyId = 1;
            state.addProperty(0, propertyId);
            
            const result = validateOwnership(state, 0, propertyId);
            
            expect(result).toBeNull();
        });

        it('should return error when player does not own the property', () => {
            const state = createTestGameState();
            const propertyId = 1;
            state.addProperty(1, propertyId); // Owned by player 1
            
            const result = validateOwnership(state, 0, propertyId);
            
            expect(result).toBe('You do not own this property');
        });

        it('should return error when property is unowned', () => {
            const state = createTestGameState();
            const propertyId = 1;
            
            const result = validateOwnership(state, 0, propertyId);
            
            expect(result).toBe('You do not own this property');
        });
    });

    describe('validateNotMortgaged', () => {
        it('should return null when property is not mortgaged', () => {
            const state = createTestGameState();
            const propertyId = 1;
            
            const result = validateNotMortgaged(state, propertyId);
            
            expect(result).toBeNull();
        });

        it('should return error when property is mortgaged', () => {
            const state = createTestGameState();
            const propertyId = 1;
            state.mortgageProperty(propertyId);
            
            const result = validateNotMortgaged(state, propertyId);
            
            expect(result).toBe('Cannot perform this action on mortgaged property');
        });
    });

    describe('validatePlayerInJail', () => {
        it('should return null when player is in jail', () => {
            const state = createTestGameState();
            state.putPlayerInJail(0);
            
            const result = validatePlayerInJail(state, 0);
            
            expect(result).toBeNull();
        });

        it('should return error when player is not in jail', () => {
            const state = createTestGameState();
            
            const result = validatePlayerInJail(state, 0);
            
            expect(result).toBe('Player is not in jail');
        });
    });

    describe('validateBasicBuildingRequirements', () => {
        it('should return null when all requirements are met', () => {
            const state = createTestGameState();
            const propertyId = 1;
            state.addProperty(0, propertyId);
            // Property is not mortgaged by default
            
            const result = validateBasicBuildingRequirements(state, 0, propertyId);
            
            expect(result).toBeNull();
        });

        it('should return error when player does not own property', () => {
            const state = createTestGameState();
            const propertyId = 1;
            // Property not owned
            
            const result = validateBasicBuildingRequirements(state, 0, propertyId);
            
            expect(result).toBe('You do not own this property');
        });

        it('should return error when property is mortgaged', () => {
            const state = createTestGameState();
            const propertyId = 1;
            state.addProperty(0, propertyId);
            state.mortgageProperty(propertyId);
            
            const result = validateBasicBuildingRequirements(state, 0, propertyId);
            
            expect(result).toBe('Cannot build on mortgaged property');
        });

        it('should return error for invalid property ID', () => {
            const state = createTestGameState();
            const invalidPropertyId = 99999;
            
            const result = validateBasicBuildingRequirements(state, 0, invalidPropertyId);
            
            // Ownership is checked first, so it returns ownership error
            expect(result).toBe('You do not own this property');
        });

        it('should check ownership before mortgaged status', () => {
            const state = createTestGameState();
            const propertyId = 1;
            // Not owned, but also mortgaged
            state.mortgageProperty(propertyId);
            
            const result = validateBasicBuildingRequirements(state, 0, propertyId);
            
            // Should fail on ownership first
            expect(result).toBe('You do not own this property');
        });
    });
});

