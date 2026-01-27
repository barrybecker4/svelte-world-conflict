/**
 * Fixtures and helpers for composable unit tests
 */
import type { PropertyTypeInfo } from '../types';

export function propertyTypeSpaceport(): PropertyTypeInfo {
    return { isSpaceport: true, isUtility: false, isRegularProperty: false };
}

export function propertyTypeUtility(): PropertyTypeInfo {
    return { isSpaceport: false, isUtility: true, isRegularProperty: false };
}

export function propertyTypeRegular(): PropertyTypeInfo {
    return { isSpaceport: false, isUtility: false, isRegularProperty: true };
}

export interface PropertyCostsFixture {
    mortgageValue: number;
    unmortgageCost: number;
    colonyCost: number;
    cityCost: number;
}

export function defaultPropertyCosts(overrides: Partial<PropertyCostsFixture> = {}): PropertyCostsFixture {
    return {
        mortgageValue: 60,
        unmortgageCost: 66,
        colonyCost: 50,
        cityCost: 50,
        ...overrides
    };
}
