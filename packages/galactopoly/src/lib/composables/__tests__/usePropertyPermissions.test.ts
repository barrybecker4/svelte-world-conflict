import { describe, it, expect, vi } from 'vitest';
import { usePropertyPermissions, type PropertyCosts } from '../usePropertyPermissions';
import { createTestGameState, createMonopolyScenario } from '$lib/game/mechanics/__tests__/testHelpers';
import {
    propertyTypeSpaceport,
    propertyTypeRegular,
    defaultPropertyCosts
} from './composableFixtures';
import { PROPERTIES } from '$lib/game/constants/properties';
import { SPACEPORT_PROPERTIES } from '$lib/game/constants/boardLayout';

vi.mock('multiplayer-framework/shared', async (importOriginal) => {
    const actual = await importOriginal<typeof import('multiplayer-framework/shared')>();
    return { ...actual, logger: { warn: vi.fn() } };
});

describe('usePropertyPermissions', () => {
    const costs: PropertyCosts = defaultPropertyCosts({
        mortgageValue: 60,
        unmortgageCost: 66,
        colonyCost: 50,
        cityCost: 50
    });

    describe('guard branches', () => {
        it('returns no-action permissions when canTakeActions is false', () => {
            const state = createTestGameState();
            state.addProperty(0, 1);
            const gameState = state.toJSON();
            const property = PROPERTIES.find(p => p.id === 1)!;
            const ownership = {
                buildingCount: state.getBuildingCount(property.id),
                isMortgaged: state.isPropertyMortgaged(property.id)
            };

            const perms = usePropertyPermissions(
                false,
                property,
                propertyTypeRegular(),
                gameState,
                0,
                ownership,
                costs
            );

            expect(perms.canBuildColony).toBe(false);
            expect(perms.canBuildCity).toBe(false);
            expect(perms.canMortgage).toBe(false);
            expect(perms.canUnmortgage).toBe(false);
        });

        it('returns no-action permissions when property is null', () => {
            const state = createTestGameState();
            const gameState = state.toJSON();
            const ownership = { buildingCount: { colonies: 0, cities: 0 }, isMortgaged: false };

            const perms = usePropertyPermissions(
                true,
                null,
                propertyTypeRegular(),
                gameState,
                0,
                ownership,
                costs
            );

            expect(perms.canBuildColony).toBe(false);
            expect(perms.canBuildCity).toBe(false);
            expect(perms.canMortgage).toBe(false);
            expect(perms.canUnmortgage).toBe(false);
        });

        it('returns no-action permissions when gameState is null', () => {
            const property = PROPERTIES[0];
            const ownership = { buildingCount: { colonies: 0, cities: 0 }, isMortgaged: false };

            const perms = usePropertyPermissions(
                true,
                property,
                propertyTypeRegular(),
                null,
                0,
                ownership,
                costs
            );

            expect(perms.canBuildColony).toBe(false);
            expect(perms.canMortgage).toBe(false);
        });

        it('returns canSellBuilding when ownership has buildings and actions disabled', () => {
            const state = createTestGameState();
            state.addProperty(0, 1);
            state.addBuilding(0, 1, 'colony');
            const gameState = state.toJSON();
            const property = PROPERTIES.find(p => p.id === 1)!;
            const ownership = {
                buildingCount: state.getBuildingCount(property.id),
                isMortgaged: false
            };

            const perms = usePropertyPermissions(
                false,
                property,
                propertyTypeRegular(),
                gameState,
                0,
                ownership,
                costs
            );

            expect(perms.canSellBuilding).toBe(true);
            expect(perms.canSellProperty).toBe(false);
        });

        it('returns canSellProperty when no buildings and not mortgaged and actions disabled', () => {
            const state = createTestGameState();
            state.addProperty(0, 1);
            const gameState = state.toJSON();
            const property = PROPERTIES.find(p => p.id === 1)!;
            const ownership = {
                buildingCount: { colonies: 0, cities: 0 },
                isMortgaged: false
            };

            const perms = usePropertyPermissions(
                false,
                property,
                propertyTypeRegular(),
                gameState,
                0,
                ownership,
                costs
            );

            expect(perms.canSellProperty).toBe(true);
        });
    });

    describe('spaceport / utility', () => {
        it('allows mortgage when not mortgaged for spaceport', () => {
            const state = createTestGameState({ playerCredits: { 0: 500 } });
            state.addProperty(0, SPACEPORT_PROPERTIES[0].id);
            const gameState = state.toJSON();
            const prop = SPACEPORT_PROPERTIES[0];
            const ownership = { buildingCount: { colonies: 0, cities: 0 }, isMortgaged: false };

            const perms = usePropertyPermissions(
                true,
                prop,
                propertyTypeSpaceport(),
                gameState,
                0,
                ownership,
                { ...costs, unmortgageCost: 110 }
            );

            expect(perms.canMortgage).toBe(true);
            expect(perms.canUnmortgage).toBe(false);
            expect(perms.canSellProperty).toBe(true);
        });

        it('allows unmortgage when mortgaged and enough credits for spaceport', () => {
            const state = createTestGameState({ playerCredits: { 0: 200 } });
            state.addProperty(0, SPACEPORT_PROPERTIES[0].id);
            state.mortgageProperty(SPACEPORT_PROPERTIES[0].id);
            const gameState = state.toJSON();
            const prop = SPACEPORT_PROPERTIES[0];
            const ownership = { buildingCount: { colonies: 0, cities: 0 }, isMortgaged: true };

            const perms = usePropertyPermissions(
                true,
                prop,
                propertyTypeSpaceport(),
                gameState,
                0,
                ownership,
                { ...costs, unmortgageCost: 110 }
            );

            expect(perms.canMortgage).toBe(false);
            expect(perms.canUnmortgage).toBe(true);
        });

        it('disallows unmortgage when mortgaged but insufficient credits for spaceport', () => {
            const state = createTestGameState({ playerCredits: { 0: 50 } });
            state.addProperty(0, SPACEPORT_PROPERTIES[0].id);
            state.mortgageProperty(SPACEPORT_PROPERTIES[0].id);
            const gameState = state.toJSON();
            const prop = SPACEPORT_PROPERTIES[0];
            const ownership = { buildingCount: { colonies: 0, cities: 0 }, isMortgaged: true };

            const perms = usePropertyPermissions(
                true,
                prop,
                propertyTypeSpaceport(),
                gameState,
                0,
                ownership,
                { ...costs, unmortgageCost: 110 }
            );

            expect(perms.canUnmortgage).toBe(false);
        });
    });

    describe('regular property', () => {
        it('allows build colony when monopoly, no city, colonies < 4, and enough credits', () => {
            const state = createTestGameState({ playerCredits: { 0: 200 } });
            const property = PROPERTIES.find(p => p.id === 1)!;
            createMonopolyScenario(state, 0, property.color);
            const gameState = state.toJSON();
            const ownership = {
                buildingCount: state.getBuildingCount(property.id),
                isMortgaged: state.isPropertyMortgaged(property.id)
            };

            const perms = usePropertyPermissions(
                true,
                property,
                propertyTypeRegular(),
                gameState,
                0,
                ownership,
                costs
            );

            expect(perms.canBuildColony).toBe(true);
            expect(perms.canBuildCity).toBe(false);
        });

        it('disallows build colony without monopoly', () => {
            const state = createTestGameState({ playerCredits: { 0: 200 } });
            state.addProperty(0, 1);
            const gameState = state.toJSON();
            const property = PROPERTIES.find(p => p.id === 1)!;
            const ownership = {
                buildingCount: state.getBuildingCount(property.id),
                isMortgaged: state.isPropertyMortgaged(property.id)
            };

            const perms = usePropertyPermissions(
                true,
                property,
                propertyTypeRegular(),
                gameState,
                0,
                ownership,
                costs
            );

            expect(perms.canBuildColony).toBe(false);
        });

        it('disallows build colony when insufficient credits', () => {
            const state = createTestGameState({ playerCredits: { 0: 10 } });
            const property = PROPERTIES.find(p => p.id === 1)!;
            createMonopolyScenario(state, 0, property.color);
            const gameState = state.toJSON();
            const ownership = {
                buildingCount: state.getBuildingCount(property.id),
                isMortgaged: state.isPropertyMortgaged(property.id)
            };

            const perms = usePropertyPermissions(
                true,
                property,
                propertyTypeRegular(),
                gameState,
                0,
                ownership,
                { ...costs, colonyCost: 50 }
            );

            expect(perms.canBuildColony).toBe(false);
        });

        it('allows build city when 4 colonies and enough credits', () => {
            const state = createTestGameState({ playerCredits: { 0: 200 } });
            const property = PROPERTIES.find(p => p.id === 1)!;
            createMonopolyScenario(state, 0, property.color);
            for (let i = 0; i < 4; i++) state.addBuilding(0, property.id, 'colony');
            const gameState = state.toJSON();
            const ownership = {
                buildingCount: state.getBuildingCount(property.id),
                isMortgaged: state.isPropertyMortgaged(property.id)
            };

            const perms = usePropertyPermissions(
                true,
                property,
                propertyTypeRegular(),
                gameState,
                0,
                ownership,
                costs
            );

            expect(perms.canBuildColony).toBe(false);
            expect(perms.canBuildCity).toBe(true);
        });

        it('allows sell building when has colonies or city', () => {
            const state = createTestGameState();
            const property = PROPERTIES.find(p => p.id === 1)!;
            createMonopolyScenario(state, 0, property.color);
            state.addBuilding(0, property.id, 'colony');
            const gameState = state.toJSON();
            const ownership = {
                buildingCount: state.getBuildingCount(property.id),
                isMortgaged: state.isPropertyMortgaged(property.id)
            };

            const perms = usePropertyPermissions(
                true,
                property,
                propertyTypeRegular(),
                gameState,
                0,
                ownership,
                costs
            );

            expect(perms.canSellBuilding).toBe(true);
        });

        it('allows mortgage when no buildings on this property and no improvements in set', () => {
            const state = createTestGameState();
            const property = PROPERTIES.find(p => p.id === 1)!;
            createMonopolyScenario(state, 0, property.color);
            const gameState = state.toJSON();
            const ownership = {
                buildingCount: state.getBuildingCount(property.id),
                isMortgaged: state.isPropertyMortgaged(property.id)
            };

            const perms = usePropertyPermissions(
                true,
                property,
                propertyTypeRegular(),
                gameState,
                0,
                ownership,
                costs
            );

            expect(perms.canMortgage).toBe(true);
            expect(perms.canSellProperty).toBe(true);
        });

        it('disallows sell/mortgage when another property in same set has improvements', () => {
            const state = createTestGameState();
            const property = PROPERTIES.find(p => p.id === 1)!;
            createMonopolyScenario(state, 0, property.color);
            state.addBuilding(0, property.id + 1, 'colony');
            const gameState = state.toJSON();
            const ownership = {
                buildingCount: state.getBuildingCount(property.id),
                isMortgaged: state.isPropertyMortgaged(property.id)
            };

            const perms = usePropertyPermissions(
                true,
                property,
                propertyTypeRegular(),
                gameState,
                0,
                ownership,
                costs
            );

            expect(perms.canMortgage).toBe(false);
            expect(perms.canSellProperty).toBe(false);
        });

        it('allows unmortgage when mortgaged and enough credits', () => {
            const state = createTestGameState({ playerCredits: { 0: 100 } });
            const property = PROPERTIES.find(p => p.id === 1)!;
            createMonopolyScenario(state, 0, property.color);
            state.mortgageProperty(property.id);
            const gameState = state.toJSON();
            const ownership = {
                buildingCount: state.getBuildingCount(property.id),
                isMortgaged: true
            };

            const perms = usePropertyPermissions(
                true,
                property,
                propertyTypeRegular(),
                gameState,
                0,
                ownership,
                costs
            );

            expect(perms.canUnmortgage).toBe(true);
        });
    });
});
