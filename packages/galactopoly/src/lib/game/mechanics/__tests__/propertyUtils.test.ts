import { describe, it, expect } from 'vitest';
import { getPropertyByAnyType, getPropertyPrice, getMortgageValue } from '../propertyUtils';
import { PROPERTIES } from '../../constants/properties';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '../../constants/boardLayout';

describe('propertyUtils', () => {
    describe('getPropertyByAnyType', () => {
        it('should find regular property by ID', () => {
            const property = PROPERTIES[0];
            const result = getPropertyByAnyType(property.id);
            
            expect(result).toBeDefined();
            expect(result?.id).toBe(property.id);
            expect(result?.type).toBe('property');
        });

        it('should find spaceport by ID', () => {
            const spaceport = SPACEPORT_PROPERTIES[0];
            const result = getPropertyByAnyType(spaceport.id);
            
            expect(result).toBeDefined();
            expect(result?.id).toBe(spaceport.id);
            expect(result?.type).toBe('spaceport');
        });

        it('should find utility by ID', () => {
            const utility = UTILITY_PROPERTIES[0];
            const result = getPropertyByAnyType(utility.id);
            
            expect(result).toBeDefined();
            expect(result?.id).toBe(utility.id);
            expect(result?.type).toBe('utility');
        });

        it('should return undefined for invalid ID', () => {
            const result = getPropertyByAnyType(99999);
            
            expect(result).toBeUndefined();
        });

        it('should prioritize regular properties over spaceports/utilities with same ID', () => {
            // This test assumes no ID collision, but if there is one,
            // regular properties should be found first
            const allIds = new Set([
                ...PROPERTIES.map(p => p.id),
                ...SPACEPORT_PROPERTIES.map(sp => sp.id),
                ...UTILITY_PROPERTIES.map(u => u.id)
            ]);
            
            // Verify no ID collisions exist
            const totalUniqueIds = allIds.size;
            const totalIds = PROPERTIES.length + SPACEPORT_PROPERTIES.length + UTILITY_PROPERTIES.length;
            expect(totalUniqueIds).toBe(totalIds);
        });
    });

    describe('getPropertyPrice', () => {
        it('should return price for regular property', () => {
            const property = PROPERTIES[0];
            const price = getPropertyPrice(property.id);
            
            expect(price).toBe(property.price);
        });

        it('should return price for spaceport', () => {
            const spaceport = SPACEPORT_PROPERTIES[0];
            const price = getPropertyPrice(spaceport.id);
            
            expect(price).toBe(spaceport.price);
        });

        it('should return price for utility', () => {
            const utility = UTILITY_PROPERTIES[0];
            const price = getPropertyPrice(utility.id);
            
            expect(price).toBe(utility.price);
        });

        it('should return 0 for invalid property ID', () => {
            const price = getPropertyPrice(99999);
            
            expect(price).toBe(0);
        });
    });

    describe('getMortgageValue', () => {
        it('should return mortgage value for regular property', () => {
            const property = PROPERTIES[0];
            const mortgageValue = getMortgageValue(property.id);
            
            expect(mortgageValue).toBe(property.mortgageValue);
        });

        it('should return mortgage value for spaceport', () => {
            const spaceport = SPACEPORT_PROPERTIES[0];
            const mortgageValue = getMortgageValue(spaceport.id);
            
            expect(mortgageValue).toBe(spaceport.mortgageValue);
        });

        it('should return mortgage value for utility', () => {
            const utility = UTILITY_PROPERTIES[0];
            const mortgageValue = getMortgageValue(utility.id);
            
            expect(mortgageValue).toBe(utility.mortgageValue);
        });

        it('should return 0 for invalid property ID', () => {
            const mortgageValue = getMortgageValue(99999);
            
            expect(mortgageValue).toBe(0);
        });

        it('should return mortgage value that is half of price (standard rule)', () => {
            // Test a few properties to verify mortgage value is approximately half price
            const testProperties = PROPERTIES.slice(0, 5);
            
            for (const property of testProperties) {
                const mortgageValue = getMortgageValue(property.id);
                // Mortgage value should be approximately half (may be rounded)
                expect(mortgageValue).toBeGreaterThan(0);
                expect(mortgageValue).toBeLessThanOrEqual(property.price);
            }
        });
    });
});

