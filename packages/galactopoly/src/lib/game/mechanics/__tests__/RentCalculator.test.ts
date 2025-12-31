import { describe, it, expect, beforeEach } from 'vitest';
import { RentCalculator } from '../RentCalculator';
import { createTestGameState, createMonopolyScenario, createPropertyOwnershipScenario } from './testHelpers';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '../../constants/boardLayout';
import { PROPERTIES } from '../../constants/properties';

describe('RentCalculator', () => {
    let state: ReturnType<typeof createTestGameState>;

    beforeEach(() => {
        state = createTestGameState();
    });

    describe('calculateRent', () => {
        describe('regular properties', () => {
            it('should return base rent for unimproved property', () => {
                const property = PROPERTIES[0];
                state.addProperty(1, property.id);
                
                const rent = RentCalculator.calculateRent(state, property.id, 1);
                
                expect(rent).toBe(property.baseRent);
            });

            it('should return double rent when owner has monopoly', () => {
                const property = PROPERTIES[0];
                createMonopolyScenario(state, 1, property.color);
                
                const rent = RentCalculator.calculateRent(state, property.id, 1);
                
                expect(rent).toBe(property.baseRent * 2);
            });

            it('should return rent with colonies', () => {
                const property = PROPERTIES[0];
                state.addProperty(1, property.id);
                state.addBuilding(1, property.id, 'colony');
                state.addBuilding(1, property.id, 'colony');
                
                const rent = RentCalculator.calculateRent(state, property.id, 1);
                
                expect(rent).toBe(property.rentWithColony[1]); // 2 colonies = index 1
            });

            it('should return rent with city', () => {
                const property = PROPERTIES[0];
                state.addProperty(1, property.id);
                // Add 4 colonies first, then city
                for (let i = 0; i < 4; i++) {
                    state.addBuilding(1, property.id, 'colony');
                }
                state.addBuilding(1, property.id, 'city');
                
                const rent = RentCalculator.calculateRent(state, property.id, 1);
                
                expect(rent).toBe(property.rentWithCity);
            });

            it('should return 0 for mortgaged property', () => {
                const property = PROPERTIES[0];
                state.addProperty(1, property.id);
                state.mortgageProperty(property.id);
                
                const rent = RentCalculator.calculateRent(state, property.id, 1);
                
                expect(rent).toBe(0);
            });

            it('should return 0 for invalid property', () => {
                const rent = RentCalculator.calculateRent(state, 99999, 1);
                
                expect(rent).toBe(0);
            });

            it('should prioritize city rent over colony rent', () => {
                const property = PROPERTIES[0];
                state.addProperty(1, property.id);
                // Add colonies and city
                for (let i = 0; i < 4; i++) {
                    state.addBuilding(1, property.id, 'colony');
                }
                state.addBuilding(1, property.id, 'city');
                
                const rent = RentCalculator.calculateRent(state, property.id, 1);
                
                // Should return city rent, not colony rent
                expect(rent).toBe(property.rentWithCity);
                expect(rent).not.toBe(property.rentWithColony[3]);
            });
        });

        describe('spaceports', () => {
            it('should calculate spaceport rent based on owned count', () => {
                const spaceport = SPACEPORT_PROPERTIES[0];
                state.addProperty(1, spaceport.id);
                
                const rent = RentCalculator.calculateRent(state, spaceport.id, 1);
                
                expect(rent).toBe(spaceport.rent[0]); // First spaceport
            });

            it('should increase rent with more owned spaceports', () => {
                const spaceport1 = SPACEPORT_PROPERTIES[0];
                const spaceport2 = SPACEPORT_PROPERTIES[1];
                state.addProperty(1, spaceport1.id);
                state.addProperty(1, spaceport2.id);
                
                const rent1 = RentCalculator.calculateRent(state, spaceport1.id, 1);
                const rent2 = RentCalculator.calculateRent(state, spaceport2.id, 1);
                
                // Both should have rent for 2 spaceports
                expect(rent1).toBe(spaceport1.rent[1]);
                expect(rent2).toBe(spaceport2.rent[1]);
            });

            it('should return 0 for mortgaged spaceport', () => {
                const spaceport = SPACEPORT_PROPERTIES[0];
                state.addProperty(1, spaceport.id);
                state.mortgageProperty(spaceport.id);
                
                const rent = RentCalculator.calculateRent(state, spaceport.id, 1);
                
                expect(rent).toBe(0);
            });
        });

        describe('utilities', () => {
            it('should calculate utility rent as 4x dice roll for one utility', () => {
                const utility = UTILITY_PROPERTIES[0];
                state.addProperty(1, utility.id);
                const diceRoll = 7;
                
                const rent = RentCalculator.calculateRent(state, utility.id, 1, diceRoll);
                
                expect(rent).toBe(diceRoll * 4);
            });

            it('should calculate utility rent as 10x dice roll for two utilities', () => {
                const utility1 = UTILITY_PROPERTIES[0];
                const utility2 = UTILITY_PROPERTIES[1];
                state.addProperty(1, utility1.id);
                state.addProperty(1, utility2.id);
                const diceRoll = 8;
                
                const rent1 = RentCalculator.calculateRent(state, utility1.id, 1, diceRoll);
                const rent2 = RentCalculator.calculateRent(state, utility2.id, 1, diceRoll);
                
                expect(rent1).toBe(diceRoll * 10);
                expect(rent2).toBe(diceRoll * 10);
            });

            it('should use default dice roll of 7 when not provided', () => {
                const utility = UTILITY_PROPERTIES[0];
                state.addProperty(1, utility.id);
                
                const rent = RentCalculator.calculateRent(state, utility.id, 1);
                
                expect(rent).toBe(7 * 4); // Default dice roll is 7
            });

            it('should return 0 for mortgaged utility', () => {
                const utility = UTILITY_PROPERTIES[0];
                state.addProperty(1, utility.id);
                state.mortgageProperty(utility.id);
                
                const rent = RentCalculator.calculateRent(state, utility.id, 1, 7);
                
                expect(rent).toBe(0);
            });
        });
    });

    describe('hasColorMonopoly', () => {
        it('should return true when player owns all properties of a color', () => {
            const property = PROPERTIES[0];
            createMonopolyScenario(state, 1, property.color);
            
            const hasMonopoly = RentCalculator.hasColorMonopoly(state, property.color, 1);
            
            expect(hasMonopoly).toBe(true);
        });

        it('should return false when player does not own all properties of a color', () => {
            const property = PROPERTIES[0];
            // Only own one property of the color group
            state.addProperty(1, property.id);
            
            const hasMonopoly = RentCalculator.hasColorMonopoly(state, property.color, 1);
            
            expect(hasMonopoly).toBe(false);
        });

        it('should return false when player owns no properties of a color', () => {
            const property = PROPERTIES[0];
            
            const hasMonopoly = RentCalculator.hasColorMonopoly(state, property.color, 1);
            
            expect(hasMonopoly).toBe(false);
        });

        it('should return true for color groups with 2 properties when both are owned', () => {
            // Brown system has 2 properties
            const brownProperties = PROPERTIES.filter(p => p.color === 'brown');
            expect(brownProperties.length).toBe(2);
            
            for (const prop of brownProperties) {
                state.addProperty(1, prop.id);
            }
            
            const hasMonopoly = RentCalculator.hasColorMonopoly(state, 'brown', 1);
            
            expect(hasMonopoly).toBe(true);
        });

        it('should return true for color groups with 3 properties when all are owned', () => {
            // Light blue system has 3 properties
            const lightBlueProperties = PROPERTIES.filter(p => p.color === 'light-blue');
            expect(lightBlueProperties.length).toBe(3);
            
            for (const prop of lightBlueProperties) {
                state.addProperty(1, prop.id);
            }
            
            const hasMonopoly = RentCalculator.hasColorMonopoly(state, 'light-blue', 1);
            
            expect(hasMonopoly).toBe(true);
        });
    });

    describe('calculateSpaceportRent', () => {
        it('should return correct rent for first spaceport', () => {
            const spaceport = SPACEPORT_PROPERTIES[0];
            state.addProperty(1, spaceport.id);
            
            const rent = RentCalculator.calculateSpaceportRent(state, spaceport.id, 1);
            
            expect(rent).toBe(spaceport.rent[0]);
        });

        it('should return correct rent for multiple spaceports', () => {
            const spaceport1 = SPACEPORT_PROPERTIES[0];
            const spaceport2 = SPACEPORT_PROPERTIES[1];
            state.addProperty(1, spaceport1.id);
            state.addProperty(1, spaceport2.id);
            
            const rent = RentCalculator.calculateSpaceportRent(state, spaceport1.id, 1);
            
            expect(rent).toBe(spaceport1.rent[1]); // Second spaceport
        });

        it('should not count mortgaged spaceports', () => {
            const spaceport1 = SPACEPORT_PROPERTIES[0];
            const spaceport2 = SPACEPORT_PROPERTIES[1];
            state.addProperty(1, spaceport1.id);
            state.addProperty(1, spaceport2.id);
            state.mortgageProperty(spaceport2.id);
            
            const rent = RentCalculator.calculateSpaceportRent(state, spaceport1.id, 1);
            
            // Should only count non-mortgaged spaceport
            expect(rent).toBe(spaceport1.rent[0]);
        });

        it('should return 0 for invalid spaceport', () => {
            const rent = RentCalculator.calculateSpaceportRent(state, 99999, 1);
            
            expect(rent).toBe(0);
        });
    });

    describe('calculateUtilityRent', () => {
        it('should calculate 4x for one utility', () => {
            const utility = UTILITY_PROPERTIES[0];
            state.addProperty(1, utility.id);
            
            const rent = RentCalculator.calculateUtilityRent(state, utility.id, 1, 6);
            
            expect(rent).toBe(24); // 6 * 4
        });

        it('should calculate 10x for two utilities', () => {
            const utility1 = UTILITY_PROPERTIES[0];
            const utility2 = UTILITY_PROPERTIES[1];
            state.addProperty(1, utility1.id);
            state.addProperty(1, utility2.id);
            
            const rent = RentCalculator.calculateUtilityRent(state, utility1.id, 1, 8);
            
            expect(rent).toBe(80); // 8 * 10
        });

        it('should not count mortgaged utilities', () => {
            const utility1 = UTILITY_PROPERTIES[0];
            const utility2 = UTILITY_PROPERTIES[1];
            state.addProperty(1, utility1.id);
            state.addProperty(1, utility2.id);
            state.mortgageProperty(utility2.id);
            
            const rent = RentCalculator.calculateUtilityRent(state, utility1.id, 1, 7);
            
            // Should only count non-mortgaged utility
            expect(rent).toBe(28); // 7 * 4
        });

        it('should return 0 for invalid utility', () => {
            const rent = RentCalculator.calculateUtilityRent(state, 99999, 1, 7);
            
            expect(rent).toBe(0);
        });
    });
});

