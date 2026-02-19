/**
 * Property Set Manager
 * Handles property set completion checking
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { getPropertyByAnyType } from './propertyUtils';
import { RentCalculator } from './RentCalculator';
import { getSetNameForColor } from '../constants/colorNames';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '../constants/boardLayout';
import type { Property } from '../entities/gameTypes';

export class PropertySetManager {
    /**
     * Check if a planet set (solar system) is completed
     */
    private static checkPlanetSetCompletion(
        state: GalactopolyGameState,
        playerSlot: number,
        property: Property
    ): { completed: boolean; color?: string; propertyIds: number[]; setName?: string } {
        const color = property.color;

        // Check if player has monopoly (owns all properties of this color)
        const hasMonopoly = RentCalculator.hasColorMonopoly(state, color, playerSlot);
        if (!hasMonopoly) {
            return { completed: false, propertyIds: [] };
        }

        // Get all properties of this color
        const allPropsOfColor = state.state.properties.filter(p => p.color === color);
        const propertyIds = allPropsOfColor.map(p => p.id);

        // Verify all properties in the set are unmortgaged
        const allUnmortgaged = propertyIds.every(propId => !state.isPropertyMortgaged(propId));
        if (!allUnmortgaged) {
            return { completed: false, propertyIds: [] };
        }

        // Generate set name based on color
        const setName = getSetNameForColor(color);

        return {
            completed: true,
            color,
            propertyIds,
            setName
        };
    }

    /**
     * Check if spaceport set is completed
     */
    private static checkSpaceportSetCompletion(
        state: GalactopolyGameState,
        playerSlot: number
    ): { completed: boolean; propertyIds: number[]; setName?: string } {
        // Check if player owns all 4 spaceports
        const allSpaceportsOwned = SPACEPORT_PROPERTIES.every(sp => {
            const owner = state.getPropertyOwner(sp.id);
            return owner === playerSlot;
        });

        if (!allSpaceportsOwned) {
            return { completed: false, propertyIds: [] };
        }

        // Verify all spaceports are unmortgaged
        const spaceportIds = SPACEPORT_PROPERTIES.map(sp => sp.id);
        const allUnmortgaged = spaceportIds.every(propId => !state.isPropertyMortgaged(propId));
        if (!allUnmortgaged) {
            return { completed: false, propertyIds: [] };
        }

        return {
            completed: true,
            propertyIds: spaceportIds,
            setName: 'Spaceport Network'
        };
    }

    /**
     * Check if utility set is completed
     */
    private static checkUtilitySetCompletion(
        state: GalactopolyGameState,
        playerSlot: number
    ): { completed: boolean; propertyIds: number[]; setName?: string } {
        // Check if player owns both utilities
        const allUtilitiesOwned = UTILITY_PROPERTIES.every(u => {
            const owner = state.getPropertyOwner(u.id);
            return owner === playerSlot;
        });

        if (!allUtilitiesOwned) {
            return { completed: false, propertyIds: [] };
        }

        // Verify both utilities are unmortgaged
        const utilityIds = UTILITY_PROPERTIES.map(u => u.id);
        const allUnmortgaged = utilityIds.every(propId => !state.isPropertyMortgaged(propId));
        if (!allUnmortgaged) {
            return { completed: false, propertyIds: [] };
        }

        return {
            completed: true,
            propertyIds: utilityIds,
            setName: 'Utility Network'
        };
    }

    /**
     * Check if a property purchase completes a set (solar system, spaceports, or utilities)
     * Returns information about the completed set if applicable
     */
    static checkSetCompletion(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number
    ): {
        completed: boolean;
        setType?: 'planet' | 'spaceport' | 'utility';
        color?: string;
        propertyIds: number[];
        setName?: string;
    } {
        const property = getPropertyByAnyType(propertyId);
        if (!property) {
            return { completed: false, propertyIds: [] };
        }

        // Check planets (solar systems)
        if (property.type === 'property') {
            const planetProperty = property as Property;
            const result = this.checkPlanetSetCompletion(state, playerSlot, planetProperty);
            if (result.completed) {
                return {
                    completed: true,
                    setType: 'planet',
                    color: result.color,
                    propertyIds: result.propertyIds,
                    setName: result.setName
                };
            }
            return { completed: false, propertyIds: [] };
        }

        // Check spaceports
        if (property.type === 'spaceport') {
            const result = this.checkSpaceportSetCompletion(state, playerSlot);
            if (result.completed) {
                return {
                    completed: true,
                    setType: 'spaceport',
                    propertyIds: result.propertyIds,
                    setName: result.setName
                };
            }
            return { completed: false, propertyIds: [] };
        }

        // Check utilities
        if (property.type === 'utility') {
            const result = this.checkUtilitySetCompletion(state, playerSlot);
            if (result.completed) {
                return {
                    completed: true,
                    setType: 'utility',
                    propertyIds: result.propertyIds,
                    setName: result.setName
                };
            }
            return { completed: false, propertyIds: [] };
        }

        return { completed: false, propertyIds: [] };
    }
}
