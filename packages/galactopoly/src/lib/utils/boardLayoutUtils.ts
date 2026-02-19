/**
 * Utility functions for board layout and space rendering
 */
import type { BoardSpace } from '$lib/game/entities/gameTypes';
import { getPropertyById } from '$lib/game/constants/properties';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';

// Corner positions (square spaces)
export const CORNER_POSITIONS = [0, 10, 20, 30];

/**
 * Check if a space is a corner
 */
export function isCorner(position: number): boolean {
    return CORNER_POSITIONS.includes(position);
}

/**
 * Get space type color
 */
export function getSpaceTypeColor(type: string): string {
    switch (type) {
        case 'hyperwarp':
            return '#4ade80';
        case 'property':
            return '#60a5fa';
        case 'spaceport':
            return '#f1f5f9'; // Use default background, we'll use a banner instead
        case 'utility':
            return '#b7abfa';
        case 'random-events':
            return '#e88171';
        case 'social-admin':
            return '#d4a574'; // Beige color
        case 'interstellar-prison':
            return '#f472b6';
        case 'lottery':
            return '#fb923c';
        case 'go-to-prison':
            return '#ef4444';
        case 'wealth-tax':
            return '#cc3656';
        case 'luxury-tax':
            return '#cc3646';
        default:
            return '#94a3b8';
    }
}

/**
 * Get spaceport banner color (faded green)
 */
export function getSpaceportBannerColor(): string {
    return '#90ee90'; // Faded green
}

/**
 * Get property color (solar system color) for banner
 */
export function getPropertyColor(space: BoardSpace): string | null {
    if (space.type !== 'property' || !space.id) return null;
    const property = getPropertyById(space.id);
    if (!property) return null;

    // Map property colors to banner colors
    const colorMap: Record<string, string> = {
        brown: '#8b4513',
        'light-blue': '#87ceeb',
        purple: '#9370db',
        orange: '#ff8c00',
        red: '#dc143c',
        yellow: '#ffd700',
        green: '#228b22',
        blue: '#4169e1'
    };
    return colorMap[property.color] || '#60a5fa';
}

/**
 * Get property price
 */
export function getPropertyPrice(space: BoardSpace): number | null {
    if (space.type === 'property' && space.id) {
        const property = getPropertyById(space.id);
        return property?.price || null;
    }
    if (space.type === 'spaceport' && space.id) {
        const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.id === space.id);
        return spaceport?.price || null;
    }
    if (space.type === 'utility' && space.id) {
        const utility = UTILITY_PROPERTIES.find(u => u.id === space.id);
        return utility?.price || null;
    }
    return null;
}
