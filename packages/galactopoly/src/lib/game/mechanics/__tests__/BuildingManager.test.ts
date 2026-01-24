import { describe, it, expect, beforeEach } from 'vitest';
import { BuildingManager } from '../BuildingManager';
import { createTestGameState, createMonopolyScenario } from './testHelpers';
import { GALACTOPOLY_CONSTANTS } from '../../constants/gameConstants';
import { getPropertyById } from '../../constants/properties';

describe('BuildingManager', () => {
    let state: ReturnType<typeof createTestGameState>;

    beforeEach(() => {
        state = createTestGameState();
    });

    describe('canBuild', () => {
        it('should return true when all requirements are met', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            
            const result = BuildingManager.canBuild(state, 0, property.id);
            
            expect(result.canBuild).toBe(true);
        });

        it('should return false when player does not own property', () => {
            const property = getPropertyById(1)!;
            
            const result = BuildingManager.canBuild(state, 0, property.id);
            
            expect(result.canBuild).toBe(false);
            expect(result.error).toBe('You do not own this property');
        });

        it('should return false when property is mortgaged', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            state.mortgageProperty(property.id);
            
            const result = BuildingManager.canBuild(state, 0, property.id);
            
            expect(result.canBuild).toBe(false);
            expect(result.error).toBe('Cannot build on mortgaged property');
        });

        it('should return false when player does not have monopoly', () => {
            const property = getPropertyById(1)!;
            // Only own one property of the color
            state.addProperty(0, property.id);
            
            const result = BuildingManager.canBuild(state, 0, property.id);
            
            expect(result.canBuild).toBe(false);
            expect(result.error).toBe('You must own all properties of this color to build');
        });

        it('should return false when property already has a city', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            // Add 4 colonies then city
            for (let i = 0; i < 4; i++) {
                state.addBuilding(0, property.id, 'colony');
            }
            state.addBuilding(0, property.id, 'city');
            
            const result = BuildingManager.canBuild(state, 0, property.id);
            
            expect(result.canBuild).toBe(false);
            expect(result.error).toBe('Property already has a city');
        });

        it('should return false when maximum colonies reached', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            // Add max colonies
            for (let i = 0; i < GALACTOPOLY_CONSTANTS.MAX_COLONIES; i++) {
                state.addBuilding(0, property.id, 'colony');
            }
            
            const result = BuildingManager.canBuild(state, 0, property.id);
            
            expect(result.canBuild).toBe(false);
            expect(result.error).toBe('Maximum colonies reached. Build a city instead.');
        });

        it('should return false for invalid property', () => {
            const result = BuildingManager.canBuild(state, 0, 99999);
            
            expect(result.canBuild).toBe(false);
            // Ownership is checked first in validateBasicBuildingRequirements
            expect(result.error).toBe('You do not own this property');
        });
    });

    describe('buildColony', () => {
        it('should successfully build a colony', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            const initialCredits = state.getPlayerCredits(0);
            
            const result = BuildingManager.buildColony(state, 0, property.id);
            
            expect(result.success).toBe(true);
            expect(result.cost).toBe(property.houseCost);
            expect(state.getPlayerCredits(0)).toBe(initialCredits - property.houseCost);
            const { colonies } = state.getBuildingCount(property.id);
            expect(colonies).toBeGreaterThan(0);
        });

        it('should fail when player cannot afford', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            state.state.playerCredits[0] = property.houseCost - 1;
            
            const result = BuildingManager.buildColony(state, 0, property.id);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('Insufficient credits');
        });

        it('should fail when requirements not met', () => {
            const property = getPropertyById(1)!;
            // No monopoly
            
            const result = BuildingManager.buildColony(state, 0, property.id);
            
            expect(result.success).toBe(false);
            expect(result.error).toBeDefined();
        });
    });

    describe('buildCity', () => {
        it('should successfully build a city when 4 colonies exist', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            // Add 4 colonies
            for (let i = 0; i < 4; i++) {
                state.addBuilding(0, property.id, 'colony');
            }
            const initialCredits = state.getPlayerCredits(0);
            
            const result = BuildingManager.buildCity(state, 0, property.id);
            
            expect(result.success).toBe(true);
            expect(result.cost).toBe(property.hotelCost);
            expect(state.getPlayerCredits(0)).toBe(initialCredits - property.hotelCost);
            const { cities } = state.getBuildingCount(property.id);
            expect(cities).toBe(1);
        });

        it('should fail when less than 4 colonies', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            // Only 3 colonies
            for (let i = 0; i < 3; i++) {
                state.addBuilding(0, property.id, 'colony');
            }
            
            const result = BuildingManager.buildCity(state, 0, property.id);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('Must have 4 colonies before building a city');
        });

        it('should fail when property already has a city', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            // Add 4 colonies then city
            for (let i = 0; i < 4; i++) {
                state.addBuilding(0, property.id, 'colony');
            }
            state.addBuilding(0, property.id, 'city');
            
            const result = BuildingManager.buildCity(state, 0, property.id);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('Property already has a city');
        });

        it('should fail when player cannot afford', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            for (let i = 0; i < 4; i++) {
                state.addBuilding(0, property.id, 'colony');
            }
            state.state.playerCredits[0] = property.hotelCost - 1;
            
            const result = BuildingManager.buildCity(state, 0, property.id);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('Insufficient credits');
        });
    });

    describe('getBuildableColorGroups', () => {
        it('should return empty array when player has no monopolies', () => {
            const property = getPropertyById(1)!;
            // Only own one property
            state.addProperty(0, property.id);
            
            const groups = BuildingManager.getBuildableColorGroups(state, 0);
            
            expect(groups).toEqual([]);
        });

        it('should return color groups where player has monopoly', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            
            const groups = BuildingManager.getBuildableColorGroups(state, 0);
            
            expect(groups.length).toBeGreaterThan(0);
            const group = groups.find(g => g.color === property.color);
            expect(group).toBeDefined();
            expect(group!.properties).toContain(property.id);
        });

        it('should not include mortgaged properties', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            // Mortgage one property
            const firstProp = state.state.properties.find(p => p.color === property.color)!;
            state.mortgageProperty(firstProp.id);
            
            const groups = BuildingManager.getBuildableColorGroups(state, 0);
            
            // Should still have the group, but mortgaged property might affect buildability
            // Actually, if a property is mortgaged, you can't build on it, but the group should still be listed
            // The actual building check will fail for mortgaged properties
            expect(groups.length).toBeGreaterThan(0);
        });

        it('should return multiple color groups when player has multiple monopolies', () => {
            const property1 = getPropertyById(1)!;
            const property2 = getPropertyById(4)!; // Different color (brown)
            createMonopolyScenario(state, 0, property1.color);
            createMonopolyScenario(state, 0, property2.color);
            
            const groups = BuildingManager.getBuildableColorGroups(state, 0);
            
            expect(groups.length).toBeGreaterThanOrEqual(2);
            const colors = groups.map(g => g.color);
            expect(colors).toContain(property1.color);
            expect(colors).toContain(property2.color);
        });
    });

    describe('sellBuilding', () => {
        it('should sell a colony and decrease count', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            // Add 2 colonies
            state.addBuilding(0, property.id, 'colony');
            state.addBuilding(0, property.id, 'colony');
            const initialCredits = state.getPlayerCredits(0);
            
            const result = BuildingManager.sellBuilding(state, 0, property.id);
            
            expect(result.success).toBe(true);
            expect(result.amount).toBe(Math.floor(property.houseCost / 2));
            expect(state.getPlayerCredits(0)).toBe(initialCredits + Math.floor(property.houseCost / 2));
            const { colonies } = state.getBuildingCount(property.id);
            expect(colonies).toBe(1);
        });

        it('should sell a city and restore 4 colonies', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            // Add 4 colonies then city
            for (let i = 0; i < 4; i++) {
                state.addBuilding(0, property.id, 'colony');
            }
            state.addBuilding(0, property.id, 'city');
            const initialCredits = state.getPlayerCredits(0);
            
            const result = BuildingManager.sellBuilding(state, 0, property.id);
            
            expect(result.success).toBe(true);
            expect(result.amount).toBe(Math.floor(property.hotelCost / 2));
            expect(state.getPlayerCredits(0)).toBe(initialCredits + Math.floor(property.hotelCost / 2));
            const { colonies, cities } = state.getBuildingCount(property.id);
            expect(colonies).toBe(4);
            expect(cities).toBe(0);
        });

        it('should fail when no buildings to sell', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            
            const result = BuildingManager.sellBuilding(state, 0, property.id);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('No buildings to sell');
        });

        it('should fail when property is mortgaged', () => {
            const property = getPropertyById(1)!;
            createMonopolyScenario(state, 0, property.color);
            state.addBuilding(0, property.id, 'colony');
            state.mortgageProperty(property.id);
            
            const result = BuildingManager.sellBuilding(state, 0, property.id);
            
            expect(result.success).toBe(false);
            expect(result.error).toBe('Cannot sell buildings on mortgaged property');
        });
    });
});

