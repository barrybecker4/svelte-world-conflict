/**
 * Composable for calculating property tax information
 */
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { RentCalculator } from '$lib/game/mechanics/RentCalculator';
import { SPACEPORT_PROPERTIES } from '$lib/game/constants/boardLayout';
import type { AnyProperty } from '$lib/game/mechanics/propertyUtils';
import type { PropertyTypeInfo } from './types';
import { logger } from 'multiplayer-framework/shared';

export interface PropertyTaxInfo {
    baseTax: number;
    taxWithColonies: number[];
    taxWithCity: number;
    spaceportTaxSchedule: number[];
}

export function usePropertyTaxInfo(
    property: AnyProperty | null,
    propertyId: number | undefined,
    propertyType: PropertyTypeInfo,
    gameState: GalactopolyGameStateData | null,
    ownershipOwnerSlot: number | null
): PropertyTaxInfo {
    if (!property || !gameState || !propertyId || ownershipOwnerSlot === null) {
        return {
            baseTax: 0,
            taxWithColonies: [],
            taxWithCity: 0,
            spaceportTaxSchedule: []
        };
    }
    const state = GalactopolyGameState.fromJSON(gameState);

    let baseTax = 0;
    if (propertyType.isSpaceport) {
        const sp = SPACEPORT_PROPERTIES.find(x => x.id === propertyId);
        baseTax = sp?.rent?.[0] ?? 0;
    } else if (propertyType.isUtility) {
        // Utilities are dice-roll based; show baseline as 4x7 for display
        baseTax = 7 * 4;
    } else {
        // regular property
        const regularProperty = property as unknown as { color: string; baseRent: number };
        if (!regularProperty.color) {
            logger.warn('Regular property missing color', { propertyId, propertyType });
        } else {
            const hasMonopoly = RentCalculator.hasColorMonopoly(state, regularProperty.color, ownershipOwnerSlot);
            baseTax = hasMonopoly ? regularProperty.baseRent * 2 : regularProperty.baseRent;
        }
    }

    const taxWithColonies = propertyType.isRegularProperty
        ? ((property as unknown as { rentWithColony: number[] })?.rentWithColony || [])
        : [];
    const taxWithCity = propertyType.isRegularProperty
        ? ((property as unknown as { rentWithCity: number })?.rentWithCity || 0)
        : 0;
    const spaceportTaxSchedule = propertyId
        ? (SPACEPORT_PROPERTIES.find(x => x.id === propertyId)?.rent || [])
        : [];

    return {
        baseTax,
        taxWithColonies,
        taxWithCity,
        spaceportTaxSchedule
    };
}
