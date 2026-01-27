import { describe, it, expect } from 'vitest';
import { useOwnedPropertyCounts } from '../useOwnedPropertyCounts';
import { createTestGameState } from '$lib/game/mechanics/__tests__/testHelpers';
import { propertyTypeSpaceport, propertyTypeUtility, propertyTypeRegular } from './composableFixtures';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';

describe('useOwnedPropertyCounts', () => {
    const defaultZero = { ownedSpaceportCount: 0, ownedUtilityCount: 0 };

    describe('guard branches', () => {
        it('returns zero counts when gameState is null', () => {
            const result = useOwnedPropertyCounts(
                null,
                0,
                propertyTypeSpaceport()
            );
            expect(result).toEqual(defaultZero);
        });

        it('returns zero counts when ownershipOwnerSlot is null', () => {
            const state = createTestGameState();
            const gameState = state.toJSON();

            const result = useOwnedPropertyCounts(
                gameState,
                null,
                propertyTypeSpaceport()
            );
            expect(result).toEqual(defaultZero);
        });
    });

    describe('spaceport counts', () => {
        it('returns owned unmortgaged spaceport count for owner', () => {
            const state = createTestGameState();
            state.addProperty(0, SPACEPORT_PROPERTIES[0].id);
            state.addProperty(0, SPACEPORT_PROPERTIES[1].id);
            const gameState = state.toJSON();

            const result = useOwnedPropertyCounts(
                gameState,
                0,
                propertyTypeSpaceport()
            );

            expect(result.ownedSpaceportCount).toBe(2);
            expect(result.ownedUtilityCount).toBe(0);
        });

        it('excludes mortgaged spaceports from count', () => {
            const state = createTestGameState();
            state.addProperty(0, SPACEPORT_PROPERTIES[0].id);
            state.addProperty(0, SPACEPORT_PROPERTIES[1].id);
            state.mortgageProperty(SPACEPORT_PROPERTIES[1].id);
            const gameState = state.toJSON();

            const result = useOwnedPropertyCounts(
                gameState,
                0,
                propertyTypeSpaceport()
            );

            expect(result.ownedSpaceportCount).toBe(1);
        });

        it('returns 0 when propertyType is not spaceport', () => {
            const state = createTestGameState();
            state.addProperty(0, SPACEPORT_PROPERTIES[0].id);
            const gameState = state.toJSON();

            const result = useOwnedPropertyCounts(
                gameState,
                0,
                propertyTypeRegular()
            );

            expect(result.ownedSpaceportCount).toBe(0);
        });
    });

    describe('utility counts', () => {
        it('returns owned unmortgaged utility count for owner', () => {
            const state = createTestGameState();
            state.addProperty(0, UTILITY_PROPERTIES[0].id);
            state.addProperty(0, UTILITY_PROPERTIES[1].id);
            const gameState = state.toJSON();

            const result = useOwnedPropertyCounts(
                gameState,
                0,
                propertyTypeUtility()
            );

            expect(result.ownedUtilityCount).toBe(2);
            expect(result.ownedSpaceportCount).toBe(0);
        });

        it('excludes mortgaged utilities from count', () => {
            const state = createTestGameState();
            state.addProperty(0, UTILITY_PROPERTIES[0].id);
            state.addProperty(0, UTILITY_PROPERTIES[1].id);
            state.mortgageProperty(UTILITY_PROPERTIES[0].id);
            const gameState = state.toJSON();

            const result = useOwnedPropertyCounts(
                gameState,
                0,
                propertyTypeUtility()
            );

            expect(result.ownedUtilityCount).toBe(1);
        });

        it('returns 0 when propertyType is not utility', () => {
            const state = createTestGameState();
            state.addProperty(0, UTILITY_PROPERTIES[0].id);
            const gameState = state.toJSON();

            const result = useOwnedPropertyCounts(
                gameState,
                0,
                propertyTypeSpaceport()
            );

            expect(result.ownedUtilityCount).toBe(0);
        });
    });
});
