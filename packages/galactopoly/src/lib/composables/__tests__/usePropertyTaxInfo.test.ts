import { describe, it, expect, vi } from 'vitest';
import { usePropertyTaxInfo } from '../usePropertyTaxInfo';
import { createTestGameState, createMonopolyScenario } from '$lib/game/mechanics/__tests__/testHelpers';
import {
    propertyTypeSpaceport,
    propertyTypeUtility,
    propertyTypeRegular
} from './composableFixtures';
import { PROPERTIES } from '$lib/game/constants/properties';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';

vi.mock('multiplayer-framework/shared', async (importOriginal) => {
    const actual = await importOriginal<typeof import('multiplayer-framework/shared')>();
    return { ...actual, logger: { warn: vi.fn() } };
});

describe('usePropertyTaxInfo', () => {
    const defaultEmpty = {
        baseTax: 0,
        taxWithColonies: [],
        taxWithCity: 0,
        spaceportTaxSchedule: []
    };

    describe('guard branches', () => {
        it('returns default zeros when property is null', () => {
            const state = createTestGameState();
            const gameState = state.toJSON();

            const result = usePropertyTaxInfo(
                null,
                1,
                propertyTypeRegular(),
                gameState,
                0
            );

            expect(result).toEqual(defaultEmpty);
        });

        it('returns default zeros when gameState is null', () => {
            const property = PROPERTIES[0];

            const result = usePropertyTaxInfo(
                property,
                property.id,
                propertyTypeRegular(),
                null,
                0
            );

            expect(result).toEqual(defaultEmpty);
        });

        it('returns default zeros when propertyId is undefined', () => {
            const state = createTestGameState();
            const gameState = state.toJSON();
            const property = PROPERTIES[0];

            const result = usePropertyTaxInfo(
                property,
                undefined,
                propertyTypeRegular(),
                gameState,
                0
            );

            expect(result).toEqual(defaultEmpty);
        });

        it('returns default zeros when ownershipOwnerSlot is null', () => {
            const state = createTestGameState();
            const gameState = state.toJSON();
            const property = PROPERTIES[0];

            const result = usePropertyTaxInfo(
                property,
                property.id,
                propertyTypeRegular(),
                gameState,
                null
            );

            expect(result).toEqual(defaultEmpty);
        });
    });

    describe('spaceport', () => {
        it('returns baseTax from first rent slot for spaceport', () => {
            const state = createTestGameState();
            state.addProperty(0, SPACEPORT_PROPERTIES[0].id);
            const gameState = state.toJSON();
            const prop = SPACEPORT_PROPERTIES[0];

            const result = usePropertyTaxInfo(
                prop,
                prop.id,
                propertyTypeSpaceport(),
                gameState,
                0
            );

            expect(result.baseTax).toBe(prop.rent[0]);
            expect(result.spaceportTaxSchedule).toEqual(prop.rent);
            expect(result.taxWithColonies).toEqual([]);
            expect(result.taxWithCity).toBe(0);
        });
    });

    describe('utility', () => {
        it('returns baseline 7*4 for utility', () => {
            const state = createTestGameState();
            state.addProperty(0, UTILITY_PROPERTIES[0].id);
            const gameState = state.toJSON();
            const prop = UTILITY_PROPERTIES[0];

            const result = usePropertyTaxInfo(
                prop,
                prop.id,
                propertyTypeUtility(),
                gameState,
                0
            );

            expect(result.baseTax).toBe(28);
            expect(result.taxWithColonies).toEqual([]);
            expect(result.taxWithCity).toBe(0);
        });
    });

    describe('regular property', () => {
        it('returns baseRent when no monopoly', () => {
            const state = createTestGameState();
            state.addProperty(0, 1);
            const gameState = state.toJSON();
            const property = PROPERTIES.find(p => p.id === 1)!;

            const result = usePropertyTaxInfo(
                property,
                property.id,
                propertyTypeRegular(),
                gameState,
                0
            );

            expect(result.baseTax).toBe(property.baseRent);
            expect(result.taxWithColonies).toEqual(property.rentWithColony);
            expect(result.taxWithCity).toBe(property.rentWithCity);
        });

        it('returns double baseRent when monopoly', () => {
            const state = createTestGameState();
            const property = PROPERTIES.find(p => p.id === 1)!;
            createMonopolyScenario(state, 0, property.color);
            const gameState = state.toJSON();

            const result = usePropertyTaxInfo(
                property,
                property.id,
                propertyTypeRegular(),
                gameState,
                0
            );

            expect(result.baseTax).toBe(property.baseRent * 2);
            expect(result.taxWithColonies).toEqual(property.rentWithColony);
            expect(result.taxWithCity).toBe(property.rentWithCity);
        });
    });
});
